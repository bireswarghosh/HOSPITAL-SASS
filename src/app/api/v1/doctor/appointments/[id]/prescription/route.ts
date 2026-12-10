import { NextResponse, type NextRequest } from 'next/server'
import { requireDoctor } from '@/lib/doctor-auth'
import {
  getPrescriptionByAppointmentForRole,
  normalizeMedicines,
  saveOrUpdateDoctorPrescription,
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
  return NextResponse.json({ success: true, prescription: rx })
}

/** `POST /api/v1/doctor/appointments/[id]/prescription` - create/upsert structured prescription + consultation notes & notify patient. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON payload' }, { status: 400 })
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

  if (!diagnosis && !consultationNotes && !advice && !prescriptionText && medicines.length === 0) {
    return NextResponse.json(
      { success: false, message: 'Provide diagnosis, medicines, consultation_notes, advice, or prescription text' },
      { status: 400 }
    )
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
    })
    return NextResponse.json({
      success: true,
      message: 'Prescription saved and patient notified',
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
