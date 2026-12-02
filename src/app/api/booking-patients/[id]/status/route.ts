import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * `PATCH /api/booking-patients/{id}/status` - activate or deactivate a Booking
 * App patient account (the `/Patient-list` popup toggle). Deactivated patients
 * are blocked at `POST /api/v1/patient-auth/signin`. Requires a hospital
 * session; `email` identity and all other fields are untouched.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  const patientId = Number(id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid patient id' }, { status: 400 })
  }

  // Tenant guard: only the patient's own hospital may change this account.
  const ownPatient = await prisma.appointment_booking_app_patient.findFirst({
    where: { id: patientId, hospital_id: session.hospitalId },
    select: { id: true },
  })
  if (!ownPatient) {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }

  let status: unknown
  try {
    status = (await request.json()).status
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  const next = typeof status === 'string' ? status.trim().toUpperCase() : ''
  if (next !== 'ACTIVE' && next !== 'INACTIVE') {
    return NextResponse.json({ success: false, message: 'status must be ACTIVE or INACTIVE' }, { status: 400 })
  }

  try {
    const updated = await prisma.appointment_booking_app_patient.update({
      where: { id: patientId },
      data: { status: next },
      select: { id: true, fullName: true, status: true },
    })
    return NextResponse.json({ success: true, data: updated, message: `Patient ${next === 'ACTIVE' ? 'activated' : 'deactivated'} successfully` })
  } catch {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }
}
