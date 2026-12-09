import { NextResponse, type NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { encryptPatientSession } from '@/lib/patient-session'
import { issueRefreshToken } from '@/lib/patient-tokens'
import { hospitalLogoUrl } from '@/lib/hospital-logo'
import { normaliseHospitalCode } from '@/lib/hospital-code'

export const dynamic = 'force-dynamic'

type Gender = 'Male' | 'Female' | 'Others'

/**
 * Normalise a dialling code to `+<digits>` (default `+91`). Accepts both
 * `91` and `+91` from the form and older app clients.
 */
function normaliseCountryCode(value: string): string {
  const digits = value.replace(/\D/g, '')
  return digits ? `+${digits}` : '+91'
}

/**
 * Normalise a gender value to the three options used by the registration
 * form. Older clients may send lowercase or `Other`; anything else is
 * rejected rather than silently stored.
 */
function normaliseGender(value: string): Gender | null {
  const v = value.trim().toLowerCase()
  if (v === 'male' || v === 'm') return 'Male'
  if (v === 'female' || v === 'f') return 'Female'
  if (v === 'others' || v === 'other' || v === 'o') return 'Others'
  return null
}

/**
 * `POST /api/v1/patient-auth/signup` - register a Booking App patient account
 * (the login used by the mobile app behind the `/Patient-list` registry).
 * Public route, no hospital session required. `email` is identity (unique):
 * 409 when already registered. The password is bcrypt-hashed (cost 10) and
 * is never selected or returned. Response shape matches the legacy backend
 * so existing apps keep working.
 *
 * Registration fields: full name, email, country code (default +91), mobile
 * number, gender, password and confirm password. `confirmPassword` is
 * validated when supplied (the admin form always sends it); mobile clients
 * that only post `password` remain compatible.
 *
 * Optional `hospital_code` (typed Hospital ID, e.g. LORDS) links the account
 * to its home hospital: it must match an active hospital exactly, otherwise
 * 400. The admin Add-new-user popup auto-fills it from the admin's own
 * hospital. Omitted = legacy self-registered account with no home hospital.
 *
 * A successful signup also returns the same 7-day patient access token as
 * signin (`token` and `access_token`). Send it as
 * `Authorization: Bearer <token>` on patient API calls that support bearer
 * authentication. Signup itself is public and does not require a token.
 */
export async function POST(request: NextRequest) {
  let body: {
    fullName?: unknown
    email?: unknown
    countryCode?: unknown
    mobileNo?: unknown
    gender?: unknown
    password?: unknown
    confirmPassword?: unknown
    fcm_token?: unknown
    device_id?: unknown
    hospital_code?: unknown
    hospitalCode?: unknown
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ message: 'Invalid JSON body' }, { status: 400 })
  }

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim() : ''
  const countryCode =
    typeof body.countryCode === 'string' && body.countryCode.trim()
      ? normaliseCountryCode(body.countryCode)
      : '+91'
  const mobileNo = typeof body.mobileNo === 'string' ? body.mobileNo.replace(/[^\d]/g, '') : ''
  const gender = typeof body.gender === 'string' ? normaliseGender(body.gender) : null
  const password = typeof body.password === 'string' ? body.password : ''
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : ''
  const fcmToken = typeof body.fcm_token === 'string' && body.fcm_token.trim() ? body.fcm_token.trim() : null
  const hospitalCode = normaliseHospitalCode(body.hospital_code ?? body.hospitalCode)

  if (!fullName || !email || !mobileNo || !password || !gender) {
    return NextResponse.json({ message: 'All fields are required' }, { status: 400 })
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100) {
    return NextResponse.json({ message: 'Invalid email address' }, { status: 400 })
  }
  if (fullName.length > 100) {
    return NextResponse.json({ message: 'Full name must be 100 characters or fewer' }, { status: 400 })
  }
  if (mobileNo.length < 6 || mobileNo.length > 15) {
    return NextResponse.json({ message: 'Invalid mobile number' }, { status: 400 })
  }
  if (confirmPassword && confirmPassword !== password) {
    return NextResponse.json({ message: 'Passwords do not match' }, { status: 400 })
  }

  try {
    const existing = await prisma.appointment_booking_app_patient.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    })
    if (existing) {
      return NextResponse.json({ message: 'Email already registered' }, { status: 409 })
    }

    // A typed Hospital ID must resolve to an active hospital; a suspended or
    // unknown code is rejected rather than stored, so a patient can never be
    // silently linked to the wrong tenant.
    let hospitalId: number | null = null
    let hospitalPayload: {
      id: number
      code: string | null
      name: string | null
      logo: string | null
      image: string | null
      logoUrl: string | null
      city: string | null
    } | null = null
    if (hospitalCode) {
      const hospital = await prisma.hospital.findUnique({
        where: { hospital_code: hospitalCode },
        select: {
          hospital_id: true,
          hospital_code: true,
          hospital_name: true,
          hospital_logo: true,
          city: true,
          status: true,
        },
      })
      if (!hospital || hospital.status !== 'active') {
        return NextResponse.json(
          { message: `Hospital ID "${hospitalCode}" is not recognised. Check the ID and try again.` },
          { status: 400 }
        )
      }
      hospitalId = hospital.hospital_id
      const logo = await hospitalLogoUrl(hospital)
      hospitalPayload = {
        id: hospital.hospital_id,
        code: hospital.hospital_code,
        name: hospital.hospital_name,
        logo,
        image: logo,
        logoUrl: logo,
        city: hospital.city,
      }
    }

    const patient = await prisma.appointment_booking_app_patient.create({
      // Passwords are bcrypt hashes (cost 10); legacy plaintext rows are
      // upgraded to bcrypt on their next successful signin.
      data: { fullName, email, countryCode, mobileNo, gender, password: await bcrypt.hash(password, 10), fcm_token: fcmToken, hospital_id: hospitalId },
      select: {
        id: true,
        fullName: true,
        email: true,
        countryCode: true,
        mobileNo: true,
        gender: true,
        fcm_token: true,
      },
    })

    const token = await encryptPatientSession(patient.id, {
      ...(hospitalId ? { hospitalId } : {}),
      expiresIn: '7d',
    })
    const refresh = await issueRefreshToken(patient.id, {
      hospitalId,
      deviceId: typeof body.device_id === 'string' ? body.device_id : null,
    })
    return NextResponse.json(
      {
        success: true,
        message: 'Signup successful. You are signed in.',
        token,
        access_token: token,
        refresh_token: refresh.token,
        token_type: 'Bearer',
        expires_in: 7 * 24 * 60 * 60,
        refresh_expires_in: refresh.expiresIn,
        patient,
        hospital: hospitalPayload,
      },
      { status: 201 },
    )
  } catch {
    return NextResponse.json({ message: 'Server error' }, { status: 500 })
  }
}
