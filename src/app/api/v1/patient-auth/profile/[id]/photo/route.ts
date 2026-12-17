import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { deleteCloudinaryImageByUrl, uploadBuffer } from '@/lib/cloudinary'
import { fetchFullPatientProfile, readPatientAuthSession } from '@/lib/patient-profile'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])

async function handlePhotoUpload(request: NextRequest, { params }: Ctx) {
  const { id } = await params
  const patientId = Number(id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid patient ID' }, { status: 400 })
  }

  const session = await readPatientAuthSession(request)
  if (session && session.patientId !== patientId) {
    return NextResponse.json({ success: false, message: 'Forbidden' }, { status: 403 })
  }

  const existing = await fetchFullPatientProfile(patientId)
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }

  try {
    const fd = await request.formData()
    const file = (fd.get('photo') ?? fd.get('file') ?? fd.get('profile_image') ?? fd.get('image')) as File | null
    if (!file || !(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { success: false, message: 'Image file (JPG, PNG, or WebP) is required' },
        { status: 400 }
      )
    }
    if (!ALLOWED_IMAGE_MIMES.has(file.type.toLowerCase())) {
      return NextResponse.json(
        { success: false, message: 'Only JPG, PNG, and WebP images are supported' },
        { status: 400 }
      )
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, message: 'Image must be smaller than 5 MB before compression' },
        { status: 400 }
      )
    }

    const buf = Buffer.from(await file.arrayBuffer())
    const uploaded = await uploadBuffer(
      buf,
      'patient_profiles',
      `patient_${patientId}`,
      existing.hospital_id,
      [
        {
          width: 720,
          height: 720,
          crop: 'limit',
          quality: 'auto:low',
          fetch_format: 'auto',
        },
      ]
    )
    if (!uploaded?.secure_url) {
      return NextResponse.json(
        { success: false, message: 'Failed to upload image to Cloudinary' },
        { status: 500 }
      )
    }

    if (existing.image && existing.image !== uploaded.secure_url) {
      await deleteCloudinaryImageByUrl(existing.image, existing.hospital_id)
    }

    await prisma.appointment_booking_app_patient.update({
      where: { id: patientId },
      data: { image: String(uploaded.secure_url) },
      select: { id: true },
    })

    const patient = await fetchFullPatientProfile(patientId)
    return NextResponse.json({
      success: true,
      message: 'Profile photo updated successfully',
      profile_image: uploaded.secure_url,
      bytes: uploaded.bytes ?? null,
      patient,
    })
  } catch (e) {
    console.error('patient photo upload error:', e)
    return NextResponse.json({ success: false, message: 'Failed to upload profile photo' }, { status: 500 })
  }
}

export async function POST(request: NextRequest, ctx: Ctx) {
  return handlePhotoUpload(request, ctx)
}

export async function PUT(request: NextRequest, ctx: Ctx) {
  return handlePhotoUpload(request, ctx)
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const { id } = await params
  const patientId = Number(id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid patient ID' }, { status: 400 })
  }

  const session = await readPatientAuthSession(request)
  if (session && session.patientId !== patientId) {
    return NextResponse.json({ success: false, message: 'Forbidden' }, { status: 403 })
  }

  const existing = await fetchFullPatientProfile(patientId)
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }

  if (existing.image) {
    await deleteCloudinaryImageByUrl(existing.image, existing.hospital_id)
  }

  await prisma.appointment_booking_app_patient.update({
    where: { id: patientId },
    data: { image: null },
    select: { id: true },
  })

  const patient = await fetchFullPatientProfile(patientId)
  return NextResponse.json({
    success: true,
    message: 'Profile photo deleted successfully',
    patient,
  })
}
