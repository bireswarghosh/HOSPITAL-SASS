import 'server-only'

import bcrypt from 'bcryptjs'
import { SignJWT, jwtVerify } from 'jose'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { env } from '@/lib/env'
import { normaliseHospitalCode } from '@/lib/hospital-code'

/**
 * Booking App doctor authentication.
 *
 * Doctors are rows in `doctormaster`, not `authentication`/`hospital_user`
 * (those are web-console staff). A hospital admin sets the doctor's Email and
 * Password from `/doctor`, and the doctor signs in to the Medigo doctor app.
 *
 * Tokens are bearer tokens (no cookie): the Flutter app stores one and sends
 * `Authorization: Bearer <token>`. `hospitalId` is baked into the token so
 * every read is tenant-scoped and a doctor who works at two hospitals signs in
 * with the hospital code to pick the right one.
 */

export type DoctorTokenPayload = {
  kind: 'doctor'
  doctorId: number
  hospitalId: number
}

const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60
const encodedKey = new TextEncoder().encode(env.jwtSecret)

export async function signDoctorToken(doctorId: number, hospitalId: number): Promise<string> {
  return new SignJWT({ kind: 'doctor', doctorId, hospitalId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${TOKEN_TTL_SECONDS}s`)
    .sign(encodedKey)
}

async function readDoctorToken(token: string): Promise<DoctorTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, encodedKey, { algorithms: ['HS256'] })
    if (payload.kind !== 'doctor') return null
    const doctorId = Number(payload.doctorId)
    const hospitalId = Number(payload.hospitalId)
    if (!Number.isInteger(doctorId) || !Number.isInteger(hospitalId)) return null
    return { kind: 'doctor', doctorId, hospitalId }
  } catch {
    return null
  }
}

export async function requireDoctor(request: Request): Promise<DoctorTokenPayload | NextResponse> {
  const header = request.headers.get('authorization') ?? ''
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
  if (!token) {
    return NextResponse.json({ success: false, message: 'Doctor sign-in required' }, { status: 401 })
  }
  const payload = await readDoctorToken(token)
  if (!payload) {
    return NextResponse.json({ success: false, message: 'Session expired, please sign in again' }, { status: 401 })
  }

  const doctor = await prisma.doctormaster.findFirst({
    where: {
      DoctorId: payload.doctorId,
      hospital_id: payload.hospitalId,
      NOT: { Status: 'off' },
    },
    select: { DoctorId: true },
  })
  if (!doctor) {
    return NextResponse.json(
      { success: false, message: 'Doctor account is inactive or not found' },
      { status: 401 }
    )
  }
  return payload
}

export type DoctorCandidate = {
  DoctorId: number
  Doctor: string | null
  Email: string | null
  Password: string | null
  Status: string | null
  hospital_id: number | null
}

export type HospitalChoice = {
  hospitalId: number
  hospitalCode: string | null
  hospitalName: string
}

export type DoctorSigninResult =
  | {
      ok: true
      doctor: DoctorCandidate
      hospital: HospitalChoice
      token: string
    }
  | { ok: false; status: number; message: string; hospitals?: HospitalChoice[] }

async function verifyDoctorPassword(candidate: DoctorCandidate, password: string): Promise<boolean> {
  const stored = candidate.Password ?? ''
  if (!stored) return false
  if (stored.startsWith('$2a$') || stored.startsWith('$2b$') || stored.startsWith('$2y$')) {
    try {
      return await bcrypt.compare(password, stored)
    } catch {
      return false
    }
  }
  if (stored !== password) return false
  // Legacy plaintext rows are upgraded on first successful use.
  await prisma.doctormaster
    .update({ where: { DoctorId: candidate.DoctorId }, data: { Password: await bcrypt.hash(password, 10) } })
    .catch(() => undefined)
  return true
}

export async function signinDoctor(input: {
  email: string
  password: string
  hospitalCode?: string | null
}): Promise<DoctorSigninResult> {
  const rawIdentifier = input.email.trim()
  const email = rawIdentifier.toLowerCase()
  const digits = rawIdentifier.replace(/\D/g, '')
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits
  const isEmailInput = rawIdentifier.includes('@')
  const password = input.password
  if (!rawIdentifier || !password) {
    return { ok: false, status: 400, message: 'Email or mobile number and password are required' }
  }

  let requestedHospitalId: number | null = null
  const code = normaliseHospitalCode(input.hospitalCode)
  if (code) {
    const hospital = await prisma.hospital.findUnique({
      where: { hospital_code: code },
      select: { hospital_id: true, hospital_code: true, hospital_name: true, status: true },
    })
    if (!hospital || hospital.status !== 'active') {
      return { ok: false, status: 400, message: `Hospital ID "${code}" is not recognised` }
    }
    requestedHospitalId = hospital.hospital_id
  }

  let rows: DoctorCandidate[] = []
  if (isEmailInput || digits.length < 6) {
    rows = await prisma.$queryRawUnsafe<DoctorCandidate[]>(
      `SELECT "DoctorId", "Doctor", "Email", "Password", "Status", hospital_id
       FROM doctormaster
       WHERE lower("Email") = $1
         AND COALESCE("Status", 'off') <> 'off'
         ${requestedHospitalId ? 'AND hospital_id = $2' : ''}
       ORDER BY "DoctorId" DESC
       LIMIT 25`,
      ...(requestedHospitalId ? [email, requestedHospitalId] : [email])
    )
  } else {
    rows = await prisma.$queryRawUnsafe<DoctorCandidate[]>(
      `SELECT "DoctorId", "Doctor", "Email", "Password", "Status", hospital_id
       FROM doctormaster
       WHERE (
           lower("Email") = $1
           OR regexp_replace(COALESCE("Phone", ''), '[^0-9]', '', 'g') = $2
           OR right(regexp_replace(COALESCE("Phone", ''), '[^0-9]', '', 'g'), 10) = $3
         )
         AND COALESCE("Status", 'off') <> 'off'
         ${requestedHospitalId ? 'AND hospital_id = $4' : ''}
       ORDER BY "DoctorId" DESC
       LIMIT 25`,
      ...(requestedHospitalId ? [email, digits, last10, requestedHospitalId] : [email, digits, last10])
    )
  }

  const matched: DoctorCandidate[] = []
  for (const row of rows) {
    if (await verifyDoctorPassword(row, password)) matched.push(row)
  }

  if (matched.length === 0) {
    return { ok: false, status: 401, message: 'Invalid email or password, or the doctor account is inactive.' }
  }

  if (matched.length > 1) {
    // Same email/password at more than one hospital. Return the choices so the
    // app can ask for the hospital code instead of guessing a tenant.
    const ids = [...new Set(matched.map((m) => m.hospital_id).filter((v): v is number => v != null))]
    const hospitals = await prisma.hospital.findMany({
      where: { hospital_id: { in: ids }, status: 'active' },
      select: { hospital_id: true, hospital_code: true, hospital_name: true },
      orderBy: { hospital_name: 'asc' },
    })
    return {
      ok: false,
      status: 409,
      message: 'This email is registered at more than one hospital. Enter the Hospital ID to continue.',
      hospitals: hospitals.map((h) => ({
        hospitalId: h.hospital_id,
        hospitalCode: h.hospital_code,
        hospitalName: h.hospital_name,
      })),
    }
  }

  const doctor = matched[0]
  if (!doctor.hospital_id) {
    return { ok: false, status: 400, message: 'This doctor is not linked to a hospital. Contact the administrator.' }
  }
  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: doctor.hospital_id },
    select: { hospital_id: true, hospital_code: true, hospital_name: true, status: true },
  })
  if (!hospital || hospital.status !== 'active') {
    return { ok: false, status: 403, message: 'The hospital is not active.' }
  }

  return {
    ok: true,
    doctor,
    hospital: {
      hospitalId: hospital.hospital_id,
      hospitalCode: hospital.hospital_code,
      hospitalName: hospital.hospital_name,
    },
    token: await signDoctorToken(doctor.DoctorId, doctor.hospital_id),
  }
}

export const DOCTOR_TOKEN_TTL_SECONDS = TOKEN_TTL_SECONDS
