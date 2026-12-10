import { NextResponse, type NextRequest } from 'next/server'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { buildPrescriptionPdfBuffer, getPrescriptionByIdForRole } from '@/lib/doctor-prescriptions'

export const dynamic = 'force-dynamic'

/** `GET /api/v1/patient/prescriptions/[prescriptionId]/download` - download prescription as an official A4 PDF. */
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

  const pdfBytes = await buildPrescriptionPdfBuffer(rx)
  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="prescription-${rx.id}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
