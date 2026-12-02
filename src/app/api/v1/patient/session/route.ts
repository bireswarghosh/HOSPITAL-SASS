import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import {
  PATIENT_COOKIE_NAME,
  encryptPatientSession,
  getPatientSession,
} from '@/lib/patient-session'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { hospitalLogoUrl } from '@/lib/hospital-logo'
import {
  matchPatientPassword,
  parseHospitalCode,
  resolveHospitalByCode,
} from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

const SAFE_PATIENT_SELECT = {
  id: true,
  fullName: true,
  email: true,
  mobileNo: true,
  gender: true,
  bloodGroup: true,
  age: true,
  weight: true,
  image: true,
  createdAt: true,
  hospital_id: true,
} as const

/**
 * `POST /api/v1/patient/session` - browser login for the public patient portal
 * (`/patient-login`). Same credential rules as the app signin (bcrypt with
 * transparent legacy upgrade, uniform 401, rate-limited, optional
 * `hospital_code` scoping), then mints the `patient_session` cookie the
 * `/patient` panel runs on. Deactivated accounts are rejected. Public route.
 */
export async function POST(request: NextRequest) {
  let body: { mobileNo?: unknown; password?: unknown; hospital_code?: unknown; hospitalCode?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ message: 'Invalid JSON body' }, { status: 400 })
  }

  const mobileNo = typeof body.mobileNo === 'string' ? body.mobileNo.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!mobileNo || !password) {
    return NextResponse.json({ message: 'Mobile number and password are required' }, { status: 400 })
  }

  const ipAddress = clientIp(request)
  const limit = rateLimit(
    `patient-session:${ipAddress}:${mobileNo.toLowerCase().slice(-15)}`,
    5,
    15 * 60_000
  )
  if (!limit.allowed) {
    return NextResponse.json(
      { message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  const hospitalCode = parseHospitalCode(body)
  let hospitalId: number | null = null
  if (hospitalCode) {
    const hospital = await resolveHospitalByCode(hospitalCode)
    if (!hospital) {
      return NextResponse.json(
        { message: `Hospital ID "${hospitalCode}" is not recognised. Check the ID and try again.` },
        { status: 400 }
      )
    }
    hospitalId = hospital.hospital_id
  }

  const raw = mobileNo.replace(/[+\s-]/g, '')
  const tenDigit = raw.slice(-10)
  const variants = Array.from(new Set([mobileNo, tenDigit, `91${tenDigit}`, `+91${tenDigit}`]))

  // Several app accounts can share one mobile number, so match the password
  // across all of them instead of blindly taking the first row.
  const candidates = await prisma.appointment_booking_app_patient.findMany({
    where: {
      AND: [
        { OR: [{ mobileNo: { in: variants } }, { email: mobileNo }] },
        ...(hospitalId !== null ? [{ hospital_id: hospitalId }] : []),
      ],
    },
    orderBy: { id: 'asc' },
  })
  const patient = await matchPatientPassword(candidates, password)
  if (!patient) {
    return NextResponse.json({ message: 'Invalid credentials' }, { status: 401 })
  }
  if ((patient.status ?? 'ACTIVE').toUpperCase() === 'INACTIVE') {
    return NextResponse.json({ message: 'Account is deactivated. Please contact support.' }, { status: 403 })
  }

  const token = await encryptPatientSession(patient.id, {
    ...(patient.hospital_id ? { hospitalId: patient.hospital_id } : {}),
  })
  const response = NextResponse.json({
    success: true,
    message: 'Login successful',
    patient: {
      id: patient.id,
      fullName: patient.fullName,
      email: patient.email,
      mobileNo: patient.mobileNo,
    },
  })
  response.cookies.set(PATIENT_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  })
  return response
}

/**
 * `GET /api/v1/patient/session` - the currently signed-in portal patient
 * (safe profile fields only), or 401 when nobody is signed in. Public route.
 */
export async function GET() {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }
  const patient = await prisma.appointment_booking_app_patient.findUnique({
    where: { id: session.patientId },
    select: SAFE_PATIENT_SELECT,
  })
  if (!patient) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }
  let hospital: {
    id: number
    code: string | null
    name: string | null
    logo: string | null
    image: string | null
    logoUrl: string | null
    city: string | null
  } | null = null
  if (patient.hospital_id) {
    const h = await prisma.hospital
      .findUnique({
        where: { hospital_id: patient.hospital_id },
        select: {
          hospital_id: true,
          hospital_code: true,
          hospital_name: true,
          hospital_logo: true,
          city: true,
        },
      })
      .catch(() => null)
    if (h) {
      const logo = await hospitalLogoUrl(h)
      hospital = {
        id: h.hospital_id,
        code: h.hospital_code,
        name: h.hospital_name,
        logo,
        image: logo,
        logoUrl: logo,
        city: h.city,
      }
    }
  }
  return NextResponse.json({
    success: true,
    patient: { ...patient, hospitalCode: hospital?.code ?? null, hospital },
  })
}

/**
 * `DELETE /api/v1/patient/session` - sign the browser out of the patient
 * portal by clearing the `patient_session` cookie. Public route.
 */
export async function DELETE() {
  const response = NextResponse.json({ success: true, message: 'Signed out' })
  response.cookies.set(PATIENT_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
  return response
}
