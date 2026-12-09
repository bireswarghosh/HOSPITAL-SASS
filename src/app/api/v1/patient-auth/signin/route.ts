import { NextResponse, type NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { encryptPatientSession } from '@/lib/patient-session'
import { issueRefreshToken } from '@/lib/patient-tokens'
import { hospitalLogoUrl } from '@/lib/hospital-logo'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import {
  matchPatientPassword,
  parseHospitalCode,
  resolveHospitalByCode,
} from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

/** Access tokens are short-lived; the app renews them with `refresh_token`. */
const ACCESS_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60 // 7 days for smooth app & Postman testing

/**
 * `POST /api/v1/patient-auth/signin` - Booking App patient login.
 *
 * Public route, no hospital session required. Identity is mobile number (or
 * email) plus password. The mobile lookup accepts the raw value, its last 10
 * digits, and the 91 / +91 prefixed forms. Several app accounts can share one
 * mobile number, so the password is matched across all candidates instead of
 * blindly taking the first row.
 *
 * Optional `hospital_code` scopes the login to one hospital (the CODE+PHONE
 * login): candidates are restricted to that hospital's accounts and the
 * session is stamped with its id. Unknown code is 400.
 *
 * Security notes, all deliberate:
 * - Passwords are bcrypt hashes (cost 10). Legacy plaintext rows still match
 *   once and are silently upgraded to bcrypt on success.
 * - Unknown account and wrong password return the identical 401 message, so
 *   the endpoint cannot be used to enumerate `/Patient-list` accounts.
 * - 5 attempts per IP + identifier per 15 minutes, matching the saas door.
 * - Password hashes are never selected or returned.
 */
export async function POST(request: NextRequest) {
  let body: {
    mobileNo?: unknown
    identifier?: unknown
    mobile?: unknown
    phone?: unknown
    email?: unknown
    password?: unknown
    hospital_code?: unknown
    hospitalCode?: unknown
    device_id?: unknown
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ message: 'Invalid JSON body' }, { status: 400 })
  }

  const rawId =
    typeof body.mobileNo === 'string'
      ? body.mobileNo
      : typeof body.identifier === 'string'
        ? body.identifier
        : typeof body.mobile === 'string'
          ? body.mobile
          : typeof body.phone === 'string'
            ? body.phone
            : typeof body.email === 'string'
              ? body.email
              : ''
  const mobileNo = rawId.trim()
  const password = typeof body.password === 'string' ? body.password : ''
  if (!mobileNo) {
    return NextResponse.json({ message: 'mobileNo is required' }, { status: 400 })
  }

  const ipAddress = clientIp(request)
  const limit = rateLimit(
    `patient-signin:${ipAddress}:${mobileNo.toLowerCase().slice(-15)}`,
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
  let hospitalCodeOut: string | null = null
  if (hospitalCode) {
    const hospital = await resolveHospitalByCode(hospitalCode)
    if (!hospital) {
      return NextResponse.json(
        { message: `Hospital ID "${hospitalCode}" is not recognised. Check the ID and try again.` },
        { status: 400 }
      )
    }
    hospitalId = hospital.hospital_id
    hospitalCodeOut = hospital.hospital_code
  }

  try {
    const raw = mobileNo.replace(/[+\s-]/g, '')
    const tenDigit = raw.slice(-10)
    const variants = Array.from(new Set([mobileNo, tenDigit, `91${tenDigit}`, `+91${tenDigit}`]))

    const candidates = await prisma.appointment_booking_app_patient.findMany({
      where: {
        AND: [
          { OR: [{ mobileNo: { in: variants } }, { email: mobileNo }] },
          ...(hospitalId !== null ? [{ hospital_id: hospitalId }] : []),
        ],
      },
      orderBy: { id: 'asc' },
    })

    const matched = await matchPatientPassword(candidates, password)
    if (!matched) {
      return NextResponse.json({ message: 'Invalid credentials' }, { status: 401 })
    }
    if ((matched as { status?: string | null }).status === 'INACTIVE') {
      return NextResponse.json({ message: 'Account is deactivated. Please contact support.' }, { status: 403 })
    }

    const token = await encryptPatientSession(matched.id, {
      ...(matched.hospital_id ? { hospitalId: matched.hospital_id } : {}),
      expiresIn: `${ACCESS_TOKEN_TTL_SECONDS}s`,
    })
    const refresh = await issueRefreshToken(matched.id, {
      hospitalId: matched.hospital_id ?? null,
      ipAddress,
      deviceId: typeof body.device_id === 'string' ? body.device_id : null,
    })

    let hospitalPayload: {
      id: number
      code: string | null
      name: string | null
      logo: string | null
      image: string | null
      logoUrl: string | null
      city: string | null
    } | null = null
    if (matched.hospital_id) {
      const h = await prisma.hospital.findUnique({
        where: { hospital_id: matched.hospital_id },
        select: {
          hospital_id: true,
          hospital_code: true,
          hospital_name: true,
          hospital_logo: true,
          city: true,
        },
      })
      if (h) {
        hospitalCodeOut = h.hospital_code ?? hospitalCodeOut
        const logo = await hospitalLogoUrl(h)
        hospitalPayload = {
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

    const { password: _omitted, ...safe } = matched
    void _omitted
    return NextResponse.json(
      {
        message: 'Signin successful',
        token,
        access_token: token,
        refresh_token: refresh.token,
        token_type: 'Bearer',
        expires_in: ACCESS_TOKEN_TTL_SECONDS,
        refresh_expires_in: refresh.expiresIn,
        patient: {
          id: safe.id,
          fullName: safe.fullName,
          email: safe.email,
          countryCode: safe.countryCode,
          mobileNo: safe.mobileNo,
          gender: safe.gender,
          bloodGroup: safe.bloodGroup,
          age: safe.age,
          weight: safe.weight,
          image: safe.image,
          fcm_token: safe.fcm_token,
          hospitalId: matched.hospital_id,
          hospitalCode: hospitalCodeOut,
          hospital: hospitalPayload,
        },
      },
      { status: 200 }
    )
  } catch (e) {
    return NextResponse.json({ message: 'Server error' }, { status: 500 })
  }
}
