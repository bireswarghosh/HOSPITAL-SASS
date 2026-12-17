import { NextResponse, type NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { deleteCloudinaryImageByUrl, uploadBuffer } from '@/lib/cloudinary'
import {
  calculateAgeFromDob,
  ensurePatientProfileColumns,
  fetchFullPatientProfile,
  readPatientAuthSession,
  verifyAndConsumeContactOtp,
} from '@/lib/patient-profile'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

const GENDERS = ['male', 'female', 'others', 'other']
const BLOOD_GROUPS = ['a+', 'a-', 'b+', 'b-', 'ab+', 'ab-', 'o+', 'o-']
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])

function assertTenantAndOwnership(
  session: { patientId: number; hospitalId?: number } | null,
  patientId: number,
  patientHospitalId: number | null | undefined,
  headerHospitalId: string | null
): NextResponse | null {
  if (session && session.patientId !== patientId) {
    return NextResponse.json(
      { success: false, message: 'Token does not match this patient' },
      { status: 403 }
    )
  }
  const reqHospitalId = headerHospitalId ? Number(headerHospitalId) : null
  if (
    reqHospitalId &&
    Number.isInteger(reqHospitalId) &&
    patientHospitalId &&
    reqHospitalId !== patientHospitalId
  ) {
    return NextResponse.json(
      { success: false, message: 'Patient does not belong to this hospital' },
      { status: 403 }
    )
  }
  if (
    session?.hospitalId &&
    patientHospitalId &&
    session.hospitalId !== patientHospitalId
  ) {
    return NextResponse.json(
      { success: false, message: 'Patient does not belong to this hospital' },
      { status: 403 }
    )
  }
  return null
}

/**
 * `GET /api/v1/patient-auth/profile/{id}` - complete Booking App patient profile.
 * Returns `fullName`, `email`, `countryCode`, `mobileNo`, `gender`, `age`,
 * `dateOfBirth`, `bloodGroup`, `weight`, `height`, `image`, `profile_image`, `hospital_id`.
 */
export async function GET(request: NextRequest, { params }: Ctx) {
  const { id } = await params
  const patientId = Number(id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid patient ID' }, { status: 400 })
  }

  try {
    const [session, patient] = await Promise.all([
      readPatientAuthSession(request),
      fetchFullPatientProfile(patientId),
    ])
    if (!patient) {
      return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
    }
    const denied = assertTenantAndOwnership(
      session,
      patientId,
      patient.hospital_id,
      request.headers.get('x-hospital-id')
    )
    if (denied) return denied

    return NextResponse.json({ success: true, patient }, { status: 200 })
  } catch (e) {
    console.error('patient profile GET error:', e)
    return NextResponse.json({ success: false, message: 'Server error' }, { status: 500 })
  }
}

/**
 * `PUT /api/v1/patient-auth/profile/{id}` - partial profile update for a Booking App patient.
 * Supports JSON or `multipart/form-data` (optional `photo`/`file` field uploaded to Cloudinary).
 * Automatically calculates `age` from `dateOfBirth` when provided, and supports `otp`
 * verification when changing `email` or `mobileNo`.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const { id } = await params
  const patientId = Number(id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid patient ID' }, { status: 400 })
  }

  const session = await readPatientAuthSession(request)
  const existing = await fetchFullPatientProfile(patientId)
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }
  const denied = assertTenantAndOwnership(
    session,
    patientId,
    existing.hospital_id,
    request.headers.get('x-hospital-id')
  )
  if (denied) return denied

  const contentType = request.headers.get('content-type') ?? ''
  let body: Record<string, unknown> = {}
  let uploadedFile: File | null = null

  if (contentType.includes('multipart/form-data')) {
    const fd = await request.formData()
    for (const [k, v] of fd.entries()) {
      if (v instanceof File) {
        if (k === 'photo' || k === 'file' || k === 'profile_image' || k === 'image') {
          uploadedFile = v
        }
      } else {
        body[k] = v
      }
    }
  } else {
    try {
      body = (await request.json()) as Record<string, unknown>
    } catch {
      return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
    }
  }

  const data: Prisma.appointment_booking_app_patientUncheckedUpdateInput = {}
  let nextDob: Date | null | undefined = undefined
  let nextHeight: number | null | undefined = undefined

  if (body.fullName !== undefined) {
    const value = typeof body.fullName === 'string' ? body.fullName.trim() : ''
    if (!value || value.length > 100) {
      return NextResponse.json(
        { success: false, message: 'Full name must be 1-100 characters' },
        { status: 400 }
      )
    }
    data.fullName = value
  }

  if (body.countryCode !== undefined) {
    const digits =
      typeof body.countryCode === 'string' ? body.countryCode.replace(/\D/g, '') : ''
    if (!digits || digits.length > 5) {
      return NextResponse.json({ success: false, message: 'Invalid country code' }, { status: 400 })
    }
    data.countryCode = `+${digits}`
  }

  const rawEmail = body.email !== undefined ? String(body.email ?? '').trim().toLowerCase() : undefined
  const rawMobile = body.mobileNo !== undefined ? String(body.mobileNo ?? '').trim() : undefined
  const emailChanged = rawEmail !== undefined && rawEmail !== existing.email.toLowerCase()
  const mobileChanged = rawMobile !== undefined && rawMobile !== existing.mobileNo

  if (emailChanged || mobileChanged) {
    if (body.otp !== undefined) {
      const ok = await verifyAndConsumeContactOtp(patientId, String(body.otp))
      if (!ok) {
        return NextResponse.json(
          { success: false, message: 'Invalid or expired OTP for contact change' },
          { status: 400 }
        )
      }
    } else if (body.requireOtp === true) {
      return NextResponse.json(
        { success: false, message: 'OTP verification is required to change mobile or email' },
        { status: 400 }
      )
    }
  }

  if (rawEmail !== undefined) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) || rawEmail.length > 100) {
      return NextResponse.json({ success: false, message: 'Invalid email address' }, { status: 400 })
    }
    data.email = rawEmail
  }

  if (rawMobile !== undefined) {
    const digits = rawMobile.replace(/[^\d]/g, '')
    if (digits.length < 6 || digits.length > 15) {
      return NextResponse.json({ success: false, message: 'Invalid mobile number' }, { status: 400 })
    }
    data.mobileNo = rawMobile
  }

  if (body.gender !== undefined) {
    if (body.gender === null || body.gender === '') {
      data.gender = null
    } else {
      const value = typeof body.gender === 'string' ? body.gender.trim().toLowerCase() : ''
      if (!GENDERS.includes(value)) {
        return NextResponse.json(
          { success: false, message: 'Gender must be Male, Female or Others' },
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
        return NextResponse.json({ success: false, message: 'Blood group looks invalid' }, { status: 400 })
      }
      data.bloodGroup = value.toUpperCase()
    }
  }

  if (body.dateOfBirth !== undefined) {
    if (body.dateOfBirth === null || body.dateOfBirth === '') {
      nextDob = null
    } else {
      const parsed = new Date(String(body.dateOfBirth))
      if (Number.isNaN(parsed.getTime()) || parsed > new Date()) {
        return NextResponse.json(
          { success: false, message: 'Invalid dateOfBirth (expected YYYY-MM-DD in the past)' },
          { status: 400 }
        )
      }
      nextDob = parsed
      data.age = calculateAgeFromDob(parsed)
    }
  }

  if (body.age !== undefined && body.dateOfBirth === undefined) {
    if (body.age === null || body.age === '') {
      data.age = null
    } else {
      const value = Number(body.age)
      if (!Number.isInteger(value) || value < 0 || value > 150) {
        return NextResponse.json({ success: false, message: 'Age must be 0-150' }, { status: 400 })
      }
      data.age = value
    }
  }

  if (body.weight !== undefined) {
    if (body.weight === null || body.weight === '') {
      data.weight = null
    } else {
      const value = Number(body.weight)
      if (!Number.isFinite(value) || value <= 0 || value > 500) {
        return NextResponse.json({ success: false, message: 'Weight must be 1-500 kg' }, { status: 400 })
      }
      data.weight = value
    }
  }

  if (body.height !== undefined) {
    if (body.height === null || body.height === '') {
      nextHeight = null
    } else {
      const value = Number(body.height)
      if (!Number.isFinite(value) || value <= 0 || value > 300) {
        return NextResponse.json({ success: false, message: 'Height must be 1-300 cm' }, { status: 400 })
      }
      nextHeight = value
    }
  }

  if (uploadedFile && uploadedFile.size > 0) {
    if (!ALLOWED_IMAGE_MIMES.has(uploadedFile.type.toLowerCase())) {
      return NextResponse.json(
        { success: false, message: 'Only JPG, PNG, and WebP images are supported' },
        { status: 400 }
      )
    }
    if (uploadedFile.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, message: 'Image must be smaller than 5 MB before compression' },
        { status: 400 }
      )
    }
    const buf = Buffer.from(await uploadedFile.arrayBuffer())
    const uploaded = await uploadBuffer(
      buf,
      'patient_profiles',
      `patient_${patientId}`,
      existing.hospital_id,
      [{ width: 800, height: 800, crop: 'limit', quality: 'auto:low', fetch_format: 'auto' }]
    )
    if (!uploaded?.secure_url) {
      return NextResponse.json(
        { success: false, message: 'Failed to upload profile photo' },
        { status: 500 }
      )
    }
    if (existing.image && existing.image !== uploaded.secure_url) {
      await deleteCloudinaryImageByUrl(existing.image, existing.hospital_id)
    }
    data.image = String(uploaded.secure_url)
  } else {
    const incomingImage = body.profile_image !== undefined ? body.profile_image : body.image
    if (incomingImage !== undefined) {
      if (incomingImage === null || incomingImage === '') {
        if (existing.image) {
          await deleteCloudinaryImageByUrl(existing.image, existing.hospital_id)
        }
        data.image = null
      } else {
        const value = typeof incomingImage === 'string' ? incomingImage.trim() : ''
        if (!value || value.length > 500) {
          return NextResponse.json({ success: false, message: 'Invalid image URL' }, { status: 400 })
        }
        data.image = value
      }
    }
  }

  if (body.fcm_token !== undefined) {
    if (body.fcm_token === null || body.fcm_token === '') {
      data.fcm_token = null
    } else {
      const value = typeof body.fcm_token === 'string' ? body.fcm_token.trim() : ''
      if (value.length > 255) {
        return NextResponse.json({ success: false, message: 'Invalid device token' }, { status: 400 })
      }
      data.fcm_token = value
    }
  }

  if (Object.keys(data).length === 0 && nextDob === undefined && nextHeight === undefined) {
    return NextResponse.json({ success: false, message: 'Nothing to update' }, { status: 400 })
  }

  try {
    await ensurePatientProfileColumns()
    if (Object.keys(data).length > 0) {
      await prisma.appointment_booking_app_patient.update({
        where: { id: patientId },
        data,
        select: { id: true },
      })
    }

    if (nextDob !== undefined || nextHeight !== undefined) {
      await prisma.$executeRawUnsafe(
        `UPDATE "appointment_booking_app_patient"
            SET "dateOfBirth" = COALESCE($1::date, CASE WHEN $2::boolean THEN NULL ELSE "dateOfBirth" END),
                "height" = COALESCE($3::real, CASE WHEN $4::boolean THEN NULL ELSE "height" END),
                "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = $5::integer`,
        nextDob ? nextDob.toISOString().slice(0, 10) : null,
        nextDob === null,
        nextHeight ?? null,
        nextHeight === null,
        patientId
      )
    }

    const updated = await fetchFullPatientProfile(patientId)
    return NextResponse.json(
      { success: true, message: 'Profile updated successfully', patient: updated },
      { status: 200 }
    )
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') {
        return NextResponse.json({ success: false, message: 'Email already registered' }, { status: 409 })
      }
      if (e.code === 'P2025') {
        return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
      }
    }
    console.error('patient profile PUT error:', e)
    return NextResponse.json({ success: false, message: 'Server error' }, { status: 500 })
  }
}
