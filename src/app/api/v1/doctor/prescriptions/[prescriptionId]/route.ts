import { NextResponse, type NextRequest } from 'next/server'
import { requireDoctor } from '@/lib/doctor-auth'
import {
  getPrescriptionByIdForRole,
  normalizeMedicines,
  updatePrescriptionById,
} from '@/lib/doctor-prescriptions'

export const dynamic = 'force-dynamic'

/** `GET /api/v1/doctor/prescriptions/[prescriptionId]` - fetch single structured prescription owned by doctor. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ prescriptionId: string }> }) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const prescriptionId = Number((await params).prescriptionId)
  if (!Number.isInteger(prescriptionId) || prescriptionId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid prescription id' }, { status: 400 })
  }
  const rx = await getPrescriptionByIdForRole({
    prescriptionId,
    hospitalId: auth.hospitalId,
    userId: auth.doctorId,
    role: 'doctor',
  })
  if (!rx) return NextResponse.json({ success: false, message: 'Prescription not found' }, { status: 404 })
  return NextResponse.json({
    success: true,
    prescription_file_url: rx.prescription_file_url ?? null,
    prescription: rx,
  })
}

/** `PUT /api/v1/doctor/prescriptions/[prescriptionId]` - update an existing structured prescription. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ prescriptionId: string }> }) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const prescriptionId = Number((await params).prescriptionId)
  if (!Number.isInteger(prescriptionId) || prescriptionId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid prescription id' }, { status: 400 })
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON payload' }, { status: 400 })
  }

  const updated = await updatePrescriptionById({
    prescriptionId,
    hospitalId: auth.hospitalId,
    doctorId: auth.doctorId,
    diagnosis: typeof body.diagnosis === 'string' ? body.diagnosis : undefined,
    consultationNotes:
      typeof body.consultation_notes === 'string'
        ? body.consultation_notes
        : typeof body.notes === 'string'
          ? body.notes
          : undefined,
    followUpDate: typeof body.follow_up_date === 'string' ? body.follow_up_date : undefined,
    medicines: Array.isArray(body.medicines) ? normalizeMedicines(body.medicines) : undefined,
    advice: typeof body.advice === 'string' ? body.advice : undefined,
  })
  if (!updated) {
    return NextResponse.json({ success: false, message: 'Prescription not found' }, { status: 404 })
  }
  return NextResponse.json({ success: true, message: 'Prescription updated', prescription: updated })
}
