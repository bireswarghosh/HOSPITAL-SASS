import { NextResponse, type NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { decryptPatientSession } from '@/lib/patient-session'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

const GENDERS = ['male', 'female', 'others', 'other']
const BLOOD_GROUPS = ['a+', 'a-', 'b+', 'b-', 'ab+', 'ab-', 'o+', 'o-']

/** Optional `Authorization: Bearer <patient token>` from signup/signin. */
async function bearerPatientId(request: NextRequest): Promise<number | null> {
  const header = request.headers.get('authorization') ?? ''
  if (!header.toLowerCase().startsWith('bearer ')) return null
  const session = await decryptPatientSession(header.slice(7).trim())
  return session?.patientId ?? null
}

/**
 * `GET /api/v1/patient-auth/profile/{id}` - one Booking App patient's public
 * profile for the mobile app (and the `/Patient-list` drawer source data).
 * Public route, no hospital session required. Password hashes and FCM tokens
 * are never selected. Response shape matches the legacy backend so existing
 * apps keep working.
 */
export async function GET(request: NextRequest, { params }: Ctx) {
  const { id } = await params
  const patientId = Number(id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ message: 'Invalid patient ID' }, { status: 400 })
  }
  const tokenPatientId = await bearerPatientId(request)
  if (tokenPatientId !== null && tokenPatientId !== patientId) {
    return NextResponse.json({ message: 'Token does not match this patient' }, { status: 403 })
  }

  try {
    const patient = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: patientId },
      select: {
        id: true,
        fullName: true,
        email: true,
        countryCode: true,
        mobileNo: true,
        gender: true,
        bloodGroup: true,
        age: true,
        weight: true,
        image: true,
      },
    })
    if (!patient) {
      return NextResponse.json({ message: 'Patient not found' }, { status: 404 })
    }
    return NextResponse.json({ patient }, { status: 200 })
  } catch (e) {
    return NextResponse.json({ message: 'Server error' }, { status: 500 })
  }
}

/**
 * `PUT /api/v1/patient-auth/profile/{id}` - partial profile update for a
 * Booking App patient (the account behind `/Patient-list`).
 *
 * The mobile app identifies the account by its numeric id. Only supplied keys
 * are written, so the app can save one field without resending the whole
 * profile. Editable: `fullName`, `email`, `countryCode`, `mobileNo`, `gender`,
 * `bloodGroup`, `age`, `weight`, `image` and `fcm_token`. `password` is never
 * writable here (use forgot-password/reset-password or the admin
 * `/api/booking-patients/{id}/password`), and `status` stays admin-managed.
 * Email must remain unique; 409 when another patient already uses it. Public
 * route, no hospital session required. Password hashes and FCM tokens are never
 * returned.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const { id } = await params
  const patientId = Number(id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ message: 'Invalid patient ID' }, { status: 400 })
  }
  const tokenPatientId = await bearerPatientId(request)
  if (tokenPatientId !== null && tokenPatientId !== patientId) {
    return NextResponse.json({ message: 'Token does not match this patient' }, { status: 403 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ message: 'Invalid JSON body' }, { status: 400 })
  }

  const data: Prisma.appointment_booking_app_patientUncheckedUpdateInput = {}

  if (body.fullName !== undefined) {
    const value = typeof body.fullName === 'string' ? body.fullName.trim() : ''
    if (!value || value.length > 100) {
      return NextResponse.json(
        { message: 'Full name must be 1-100 characters' },
        { status: 400 }
      )
    }
    data.fullName = value
  }

  if (body.email !== undefined) {
    const value = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 100) {
      return NextResponse.json({ message: 'Invalid email address' }, { status: 400 })
    }
    data.email = value
  }

  if (body.countryCode !== undefined) {
    const digits =
      typeof body.countryCode === 'string' ? body.countryCode.replace(/\D/g, '') : ''
    if (!digits || digits.length > 5) {
      return NextResponse.json({ message: 'Invalid country code' }, { status: 400 })
    }
    data.countryCode = `+${digits}`
  }

  if (body.mobileNo !== undefined) {
    const raw = typeof body.mobileNo === 'string' ? body.mobileNo.trim() : ''
    const digits = raw.replace(/[^\d]/g, '')
    if (digits.length < 6 || digits.length > 15) {
      return NextResponse.json({ message: 'Invalid mobile number' }, { status: 400 })
    }
    data.mobileNo = raw
  }

  if (body.gender !== undefined) {
    if (body.gender === null || body.gender === '') {
      data.gender = null
    } else {
      const value = typeof body.gender === 'string' ? body.gender.trim().toLowerCase() : ''
      if (!GENDERS.includes(value)) {
        return NextResponse.json(
          { message: 'Gender must be Male, Female or Others' },
          { status: 400 }
        )
      }
      data.gender = value === 'other' ? 'Others' : value.charAt(0).toUpperCase() + value.slice(1)
    }
  }

  if (body.bloodGroup !== undefined) {
    if (body.bloodGroup === null || body.bloodGroup === '') {
      data.bloodGroup = null
    } else {
      const value = typeof body.bloodGroup === 'string' ? body.bloodGroup.trim().toLowerCase() : ''
      if (!BLOOD_GROUPS.includes(value)) {
        return NextResponse.json({ message: 'Blood group looks invalid' }, { status: 400 })
      }
      data.bloodGroup = value.toUpperCase()
    }
  }

  if (body.age !== undefined) {
    if (body.age === null || body.age === '') {
      data.age = null
    } else {
      const value = Number(body.age)
      if (!Number.isInteger(value) || value < 0 || value > 150) {
        return NextResponse.json({ message: 'Age must be 0-150' }, { status: 400 })
      }
      data.age = value
    }
  }

  if (body.weight !== undefined) {
    if (body.weight === null || body.weight === '') {
      data.weight = null
    } else {
      const value = Number(body.weight)
      if (!Number.isFinite(value) || value < 0 || value > 500) {
        return NextResponse.json({ message: 'Weight must be 0-500 kg' }, { status: 400 })
      }
      data.weight = value
    }
  }

  if (body.image !== undefined) {
    if (body.image === null || body.image === '') {
      data.image = null
    } else {
      const value = typeof body.image === 'string' ? body.image.trim() : ''
      if (!value || value.length > 500) {
        return NextResponse.json({ message: 'Invalid image URL' }, { status: 400 })
      }
      data.image = value
    }
  }

  if (body.fcm_token !== undefined) {
    if (body.fcm_token === null || body.fcm_token === '') {
      data.fcm_token = null
    } else {
      const value = typeof body.fcm_token === 'string' ? body.fcm_token.trim() : ''
      if (value.length > 255) {
        return NextResponse.json({ message: 'Invalid device token' }, { status: 400 })
      }
      data.fcm_token = value
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ message: 'Nothing to update' }, { status: 400 })
  }

  try {
    const patient = await prisma.appointment_booking_app_patient.update({
      where: { id: patientId },
      data,
      select: {
        id: true,
        fullName: true,
        email: true,
        countryCode: true,
        mobileNo: true,
        gender: true,
        bloodGroup: true,
        age: true,
        weight: true,
        image: true,
      },
    })
    return NextResponse.json({ message: 'Profile updated successfully', patient }, { status: 200 })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') {
        return NextResponse.json({ message: 'Email already registered' }, { status: 409 })
      }
      if (e.code === 'P2025') {
        return NextResponse.json({ message: 'Patient not found' }, { status: 404 })
      }
    }
    return NextResponse.json({ message: 'Server error' }, { status: 500 })
  }
}
