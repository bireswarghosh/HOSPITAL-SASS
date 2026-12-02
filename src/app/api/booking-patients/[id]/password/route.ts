import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/booking-patients/{id}/password` - admin password reset for a
 * Booking App patient (the `/Patient-list` popup "change password" action).
 * Requires a hospital session. The password is stored as the app expects it
 * (matching the legacy backend) and is never echoed back.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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

  let password: unknown
  try {
    password = (await request.json()).password
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  if (typeof password !== 'string' || password.length < 4) {
    return NextResponse.json({ success: false, message: 'password must be at least 4 characters' }, { status: 400 })
  }

  try {
    await prisma.appointment_booking_app_patient.update({
      where: { id: patientId },
      data: { password },
      select: { id: true },
    })
    return NextResponse.json({ success: true, message: 'Password updated successfully' })
  } catch {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }
}
