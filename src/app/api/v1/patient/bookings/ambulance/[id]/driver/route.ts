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
        ambulance_id: number
        pickup_area: string | null
        pickup_address: string | null
        destination_area: string | null
        destination_address: string | null
        name: string | null
        phone_number: string | null
        status: string | null
        patient_id: number | null
        hospital_id: number | null
        driver_id: number | null
        driver_name: string | null
        driver_phone: string | null
        vehicle_number: string | null
        fare_amount: unknown
        payment_status: string | null
        payment_method: string | null
        transaction_id: string | null
        notes: string | null
        assigned_at: Date | null
        createdAt: Date | null
        updatedAt: Date | null
      }>
    >(
      `SELECT id, ambulance_id, pickup_area, pickup_address, destination_area, destination_address,
              name, phone_number, status, patient_id, hospital_id,
              driver_id, driver_name, driver_phone, vehicle_number,
              fare_amount, payment_status, payment_method, transaction_id, notes,
              assigned_at, "createdAt", "updatedAt"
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
    const fareAmount = row.fare_amount !== null && row.fare_amount !== undefined ? Number(row.fare_amount) : 0

    return NextResponse.json({
      success: true,
      bookingId: row.id,
      status: row.status ?? 'pending',
      assigned,
      fare_amount: fareAmount,
      payment_status: row.payment_status ?? 'unpaid',
      payment_method: row.payment_method ?? 'Cash',
      transaction_id: row.transaction_id ?? null,
      driver: assigned
        ? {
            id: row.driver_id ?? null,
            name: row.driver_name ?? null,
            phone: row.driver_phone ?? null,
            vehicleNumber: row.vehicle_number ?? null,
            assignedAt: row.assigned_at ? row.assigned_at.toISOString() : null,
          }
        : null,
      booking: {
        ...row,
        fare_amount: fareAmount,
        payment_status: row.payment_status ?? 'unpaid',
        payment_method: row.payment_method ?? 'Cash',
      },
    })
  } catch (err) {
    console.error('GET /api/v1/patient/bookings/ambulance/[id]/driver error:', err)
    return NextResponse.json(
      { success: false, message: 'Failed to load assigned driver details' },
      { status: 500 }
    )
  }
}
