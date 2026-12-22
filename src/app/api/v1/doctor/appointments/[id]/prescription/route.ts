import { NextResponse, type NextRequest } from 'next/server'
import { requireDoctor } from '@/lib/doctor-auth'
import {
  getPrescriptionByAppointmentForRole,
  normalizeMedicines,
  saveOrUpdateDoctorPrescription,
  uploadPrescriptionFile,
} from '@/lib/doctor-prescriptions'

export const dynamic = 'force-dynamic'

/** `GET /api/v1/doctor/appointments/[id]/prescription` - fetch structured prescription for this appointment. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }
  const rx = await getPrescriptionByAppointmentForRole({
    appointmentId,
    hospitalId: auth.hospitalId,
    userId: auth.doctorId,
    role: 'doctor',
  })
  if (!rx) {
    return NextResponse.json({ success: false, message: 'Prescription not found' }, { status: 404 })
  }
  return NextResponse.json({
    success: true,
    prescription_file_url: rx.prescription_file_url ?? null,
    prescription: rx,
  })
}

/**
 * `POST /api/v1/doctor/appointments/[id]/prescription` - create/upsert structured prescription
 * (application/json) OR upload handwritten prescription image/PDF (multipart/form-data) & notify patient.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }

  const contentType = (request.headers.get('content-type') ?? '').toLowerCase()
  let body: Record<string, unknown> = {}
  let uploadedFile: File | null = null

  if (contentType.includes('multipart/form-data')) {
    let fd: FormData
    try {
      fd = await request.formData()
    } catch {
      return NextResponse.json({ success: false, message: 'Invalid multipart form data' }, { status: 400 })
    }
    for (const [key, value] of fd.entries()) {
      if (value instanceof File) {
        if (
          key === 'prescription_file' ||
          key === 'file' ||
          key === 'prescriptionFile' ||
          key === 'prescription_image'
        ) {
          uploadedFile = value
        }
      } else {
        body[key] = value
      }
    }
    if (typeof body.medicines === 'string' && body.medicines.trim()) {
      try {
        body.medicines = JSON.parse(body.medicines)
      } catch {
        body.medicines = []
      }
    }
  } else {
    const parsed = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!parsed) {
      return NextResponse.json({ success: false, message: 'Invalid JSON payload' }, { status: 400 })
    }
    body = parsed
  }

  const medicines = normalizeMedicines(body.medicines)
  const diagnosis = typeof body.diagnosis === 'string' ? body.diagnosis : null
  const consultationNotes =
    typeof body.consultation_notes === 'string'
      ? body.consultation_notes
      : typeof body.notes === 'string'
        ? body.notes
        : null
  const advice = typeof body.advice === 'string' ? body.advice : null
  const followUpDate = typeof body.follow_up_date === 'string' ? body.follow_up_date : null
  const prescriptionText =
    typeof body.prescription === 'string'
      ? body.prescription
      : typeof body.prescription_by_doctor === 'string'
        ? body.prescription_by_doctor
        : null
  const directFileUrl =
    typeof body.prescription_file_url === 'string' && body.prescription_file_url.trim()
      ? body.prescription_file_url.trim()
      : null

  if (
    !uploadedFile &&
    !directFileUrl &&
    !diagnosis &&
    !consultationNotes &&
    !advice &&
    !prescriptionText &&
    medicines.length === 0
  ) {
    return NextResponse.json(
      {
        success: false,
        message: 'Provide prescription_file, diagnosis, medicines, consultation_notes, advice, or prescription text',
      },
      { status: 400 }
    )
  }

  let prescriptionFileUrl: string | null = directFileUrl
  if (uploadedFile && uploadedFile.size > 0) {
    try {
      prescriptionFileUrl = await uploadPrescriptionFile(uploadedFile, auth.hospitalId, appointmentId)
    } catch (e) {
      return NextResponse.json(
        { success: false, message: e instanceof Error ? e.message : 'Failed to upload prescription file' },
        { status: 400 }
      )
    }
  }

  try {
    const saved = await saveOrUpdateDoctorPrescription({
      appointmentId,
      hospitalId: auth.hospitalId,
      doctorId: auth.doctorId,
      diagnosis,
      consultationNotes,
      followUpDate,
      medicines,
      advice,
      prescriptionText,
      prescriptionFileUrl,
    })
    return NextResponse.json({
      success: true,
      message: 'Prescription saved and patient notified',
      prescription_file_url: saved.prescription_file_url ?? null,
      prescription: saved,
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Could not save prescription' },
      { status: 404 }
    )
  }
}

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return POST(request, context)
}
