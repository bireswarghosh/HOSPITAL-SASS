import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * `GET /api/v1/patient/bookings/ambulance/[id]/driver` — returns the assigned
 * ambulance driver details (name, phone, vehicle number, status) for a
 * patient's ambulance pickup booking.
 */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const { id } = await params
  const bookingId = Number(id)
  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid booking id' }, { status: 400 })
  }

  try {
    const rows = await prisma.$queryRawUnsafe<
      Array<{
        id: number
        status: string | null
        driver_id: number | null
        driver_name: string | null
        driver_phone: string | null
        vehicle_number: string | null
        assigned_at: Date | null
      }>
    >(
      `SELECT id, status, driver_id, driver_name, driver_phone, vehicle_number, assigned_at
       FROM appointment_booking_app_ambulance_pickup
       WHERE id = $1 AND patient_id = $2
       LIMIT 1`,
      bookingId,
      session.patientId
    )

    const row = rows[0]
    if (!row) {
      return NextResponse.json({ success: false, message: 'Ambulance booking not found' }, { status: 404 })
    }

    const assigned = Boolean(row.driver_id || row.driver_name || row.driver_phone || row.vehicle_number)

    return NextResponse.json({
      success: true,
      bookingId: row.id,
      status: row.status ?? 'pending',
      assigned,
      driver: assigned
        ? {
            id: row.driver_id ?? null,
            name: row.driver_name ?? null,
            phone: row.driver_phone ?? null,
            vehicleNumber: row.vehicle_number ?? null,
            assignedAt: row.assigned_at ? row.assigned_at.toISOString() : null,
          }
        : null,
    })
  } catch (err) {
    console.error('GET /api/v1/patient/bookings/ambulance/[id]/driver error:', err)
    return NextResponse.json(
      { success: false, message: 'Failed to load assigned driver details' },
      { status: 500 }
    )
  }
}
