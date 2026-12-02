import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `GET /api/v1/booking-dashboard/patient-overview/[id]` - Booking App staff view of one patient.
 *
 * Returns that patient's ambulance pickups, nursing bookings and diagnostic bookings,
 * newest first. Staff session required (hospital login).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { id } = await params
    const pid = Number(id)
    if (!Number.isInteger(pid) || pid <= 0) {
      return NextResponse.json({ success: false, message: 'Invalid patient id' }, { status: 400 })
    }

    // Tenant guard before loading any history.
    const patient = await prisma.appointment_booking_app_patient.findFirst({
      where: { id: pid, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!patient) {
      return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
    }

    const [ambulance, nursing, diagnostic] = await Promise.all([
      prisma.appointment_booking_app_ambulance_pickup.findMany({ where: { patient_id: pid, hospital_id: session.hospitalId }, orderBy: { createdAt: 'desc' } }),
      prisma.appointment_booking_app_nursing_bookings.findMany({ where: { patient_id: pid, hospital_id: session.hospitalId }, orderBy: { createdAt: 'desc' } }),
      prisma.diagnostic_bookings.findMany({ where: { patient_id: pid, hospital_id: session.hospitalId }, orderBy: { created_at: 'desc' } }),
    ])

    return NextResponse.json({ success: true, data: { ambulance, nursing, diagnostic } })
  } catch (err) {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
