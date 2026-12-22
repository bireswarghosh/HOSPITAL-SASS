import { NextResponse, type NextRequest } from 'next/server'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { getPrescriptionByIdForRole } from '@/lib/doctor-prescriptions'

export const dynamic = 'force-dynamic'

/** `GET /api/v1/patient/prescriptions/[prescriptionId]` - fetch structured doctor prescription details for the patient. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ prescriptionId: string }> }) {
  const session = await getPatientSession()
  if (!session) return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  const prescriptionId = Number((await params).prescriptionId)
  if (!Number.isInteger(prescriptionId) || prescriptionId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid prescription id' }, { status: 400 })
  }
  const hospitalId = await resolvePatientHospital(session)
  if (!hospitalId) return NextResponse.json({ success: false, message: 'Hospital not resolved' }, { status: 400 })

  const rx = await getPrescriptionByIdForRole({
    prescriptionId,
    hospitalId,
    userId: session.patientId,
    role: 'patient',
  })
  if (!rx) return NextResponse.json({ success: false, message: 'Prescription not found' }, { status: 404 })
  return NextResponse.json({
    success: true,
    prescription_file_url: rx.prescription_file_url ?? null,
    prescription: rx,
  })
}
