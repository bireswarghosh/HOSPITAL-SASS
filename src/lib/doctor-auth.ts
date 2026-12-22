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

const DOCTOR_CACHE_TTL_MS = 20_000
const doctorActiveCache = new Map<string, { ok: boolean; expiresAt: number }>()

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

  const key = `${payload.hospitalId}:${payload.doctorId}`
  const now = Date.now()
  const hit = doctorActiveCache.get(key)
  let isActive: boolean
  if (hit && hit.expiresAt > now) {
    isActive = hit.ok
  } else {
    const doctor = await prisma.doctormaster.findFirst({
      where: {
        DoctorId: payload.doctorId,
        hospital_id: payload.hospitalId,
        NOT: { Status: 'off' },
      },
      select: { DoctorId: true },
    })
    isActive = Boolean(doctor)
    doctorActiveCache.set(key, { ok: isActive, expiresAt: now + DOCTOR_CACHE_TTL_MS })
  }
  if (!isActive) {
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
    // Also authenticate against telemedicine_doctors (the /doctor-wise-appointments portal)
    type TeleDocCandidate = {
      id: number
      doctor_name: string
      qualification: string | null
      email: string | null
      phone: string | null
      password: string | null
      online_rate: number | null
      offline_rate: number | null
      status: string | null
      legacy_doctor_id: number | null
      hospital_id: number | null
    }
    const teleRows =
      isEmailInput || digits.length < 6
        ? await prisma.$queryRawUnsafe<TeleDocCandidate[]>(
            `SELECT id, doctor_name, qualification, email, phone, password, online_rate, offline_rate, status, legacy_doctor_id, hospital_id
               FROM telemedicine_doctors
              WHERE lower(email) = $1
                AND COALESCE(status, 'on') <> 'off'
                ${requestedHospitalId ? 'AND hospital_id = $2' : ''}
              ORDER BY id DESC
              LIMIT 25`,
            ...(requestedHospitalId ? [email, requestedHospitalId] : [email])
          )
        : await prisma.$queryRawUnsafe<TeleDocCandidate[]>(
            `SELECT id, doctor_name, qualification, email, phone, password, online_rate, offline_rate, status, legacy_doctor_id, hospital_id
               FROM telemedicine_doctors
              WHERE (
                  lower(email) = $1
                  OR regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g') = $2
                  OR right(regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g'), 10) = $3
                )
                AND COALESCE(status, 'on') <> 'off'
                ${requestedHospitalId ? 'AND hospital_id = $4' : ''}
              ORDER BY id DESC
              LIMIT 25`,
            ...(requestedHospitalId ? [email, digits, last10, requestedHospitalId] : [email, digits, last10])
          )

    for (const td of teleRows) {
      const stored = td.password ?? ''
      if (!stored) continue
      let passOk = false
      if (stored.startsWith('$2a$') || stored.startsWith('$2b$') || stored.startsWith('$2y$')) {
        passOk = await bcrypt.compare(password, stored).catch(() => false)
      } else if (stored === password) {
        passOk = true
        const upgraded = await bcrypt.hash(password, 10)
        await prisma.$executeRawUnsafe(
          `UPDATE telemedicine_doctors SET password = $1 WHERE id = $2`,
          upgraded,
          td.id
        ).catch(() => {})
      }
      if (!passOk || !td.hospital_id) continue

      let effectiveDoctorId = td.legacy_doctor_id
      if (effectiveDoctorId) {
        const exists = await prisma.doctormaster.findFirst({
          where: { DoctorId: effectiveDoctorId, hospital_id: td.hospital_id },
          select: { DoctorId: true },
        })
        if (!exists) effectiveDoctorId = null
      }
      if (!effectiveDoctorId) {
        const created = await prisma.doctormaster.create({
          data: {
            Doctor: td.doctor_name,
            Qualification: td.qualification,
            Phone: td.phone,
            Email: td.email?.trim().toLowerCase() || null,
            Password: stored.startsWith('$2') ? stored : await bcrypt.hash(password, 10),
            OnlineTeleRate: td.online_rate ?? 0,
            OfflineTeleRate: td.offline_rate ?? 0,
            TelemedicineYN: 'Y',
            Status: td.status === 'off' ? 'off' : 'on',
            hospital_id: td.hospital_id,
          },
          select: { DoctorId: true },
        })
        effectiveDoctorId = created.DoctorId
        await prisma.$executeRawUnsafe(
          `UPDATE telemedicine_doctors SET legacy_doctor_id = $1 WHERE id = $2`,
          effectiveDoctorId,
          td.id
        ).catch(() => {})
      }
      matched.push({
        DoctorId: effectiveDoctorId,
        Doctor: td.doctor_name,
        Email: td.email,
        Password: td.password,
        Status: td.status,
        hospital_id: td.hospital_id,
      })
    }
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
