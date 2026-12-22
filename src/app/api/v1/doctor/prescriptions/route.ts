import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireDoctor } from '@/lib/doctor-auth'
import { dateOnly, isOnlineType } from '@/lib/doctor-api'
import {
  ensurePrescriptionsTable,
  extractUploadedUrl,
  normalizeMedicines,
  saveOrUpdateDoctorPrescription,
  uploadPrescriptionFile,
} from '@/lib/doctor-prescriptions'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth

  await ensurePrescriptionsTable()

  const rows = await prisma.appointment_booking_app_appointments.findMany({
    where: {
      doctor_id: auth.doctorId,
      hospital_id: auth.hospitalId,
      prescription_by_doctor: { not: null },
    },
    include: {
      appointment_booking_app_patient: {
        select: { fullName: true, mobileNo: true, gender: true, age: true },
      },
    },
    orderBy: [{ date: 'desc' }, { id: 'desc' }],
    take: 300,
  })

  const rxRows = await prisma.$queryRawUnsafe<
    Array<{
      id: number
      appointment_id: number
      diagnosis: string | null
      consultation_notes: string | null
      follow_up_date: Date | null
      medicines: unknown
      advice: string | null
      pdf_url: string | null
      prescription_file_url: string | null
    }>
  >(
    `SELECT id, appointment_id, diagnosis, consultation_notes, follow_up_date, medicines, advice, pdf_url, prescription_file_url
       FROM doctor_prescriptions
      WHERE hospital_id = $1 AND doctor_id = $2
      ORDER BY id DESC
      LIMIT 300`,
    auth.hospitalId,
    auth.doctorId
  ).catch(() => [])
  const rxByAppt = new Map(rxRows.map((p) => [p.appointment_id, p]))

  const list = rows
    .filter((r) => (r.prescription_by_doctor ?? '').trim() !== '' || rxByAppt.has(r.id))
    .map((r) => {
      const rx = rxByAppt.get(r.id)
      const fileUrl = rx?.prescription_file_url ?? extractUploadedUrl(r.prescription_by_doctor)
      return {
        id: rx?.id ?? r.id,
        prescription_id: rx?.id ?? null,
        appointment_id: r.id,
        patient_id: r.patient_id,
        patient_name: r.appointment_booking_app_patient?.fullName ?? 'Patient',
        patient_phone: r.appointment_booking_app_patient?.mobileNo ?? null,
        date: dateOnly(r.date),
        time: r.time,
        appointment_type: r.appointment_type,
        booking_type: isOnlineType(r.appointment_type) ? 'online' : 'offline',
        status: String(r.status ?? ''),
        prescription: r.prescription_by_doctor,
        diagnosis: rx?.diagnosis ?? null,
        consultation_notes: rx?.consultation_notes ?? r.prescription_by_doctor,
        follow_up_date: rx?.follow_up_date ? rx.follow_up_date.toISOString().slice(0, 10) : null,
        medicines: rx ? normalizeMedicines(rx.medicines) : [],
        advice: rx?.advice ?? null,
        pdf_url: rx?.pdf_url ?? null,
        prescription_file_url: fileUrl,
      }
    })

  return NextResponse.json({
    success: true,
    count: list.length,
    prescriptions: list,
  })
}

/**
 * `POST /api/v1/doctor/prescriptions` - create/upsert a prescription for an appointment.
 * Accepts both JSON (`{ appointment_id, prescription, ... }`) and `multipart/form-data`
 * (`appointment_id`, `prescription_file`, `prescription`, `consultation_notes`, etc.).
 */
export async function POST(request: NextRequest) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth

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

  const appointmentId = Number(body.appointment_id ?? body.appointmentId)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Valid appointment_id is required' }, { status: 400 })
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
    return NextResponse.json(
      {
        success: true,
        message: 'Prescription saved and patient notified',
        prescription_file_url: saved.prescription_file_url ?? null,
        prescription: saved,
      },
      { status: 201 }
    )
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Could not save prescription' },
      { status: 404 }
    )
  }
}
