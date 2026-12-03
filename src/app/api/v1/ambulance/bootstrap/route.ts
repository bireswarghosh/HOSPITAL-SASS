import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type DriverRow = Record<string, unknown>

/**
 * One-shot bootstrap for `/ambulance-list`: categories + pickup requests +
 * driver fleet in a single authenticated request. The page previously fired
 * three separate routes, each repeating session/tenant lookups, which made the
 * first paint noticeably slow on local dev.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const sp = request.nextUrl.searchParams
  const fromDate = sp.get('fromDate')
  const toDate = sp.get('toDate')

  const range =
    fromDate && toDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate) && /^\d{4}-\d{2}-\d{2}$/.test(toDate)
      ? { gte: new Date(`${fromDate}T00:00:00`), lte: new Date(`${toDate}T23:59:59.999`) }
      : null

  try {
    const [ambulances, pickupRows, drivers] = await Promise.all([
      prisma.appointment_booking_app_ambulance.findMany({
        where: { hospital_id: session.hospitalId },
        orderBy: { id: 'desc' },
      }),
      prisma.appointment_booking_app_ambulance_pickup.findMany({
        where: { hospital_id: session.hospitalId, ...(range ? { createdAt: range } : {}) },
        orderBy: { id: 'desc' },
        select: {
          id: true,
          ambulance_id: true,
          pickup_area: true,
          pickup_address: true,
          destination_area: true,
          destination_address: true,
          name: true,
          phone_number: true,
          status: true,
          patient_id: true,
          createdAt: true,
          updatedAt: true,
          driver_id: true,
          driver_name: true,
          driver_phone: true,
          vehicle_number: true,
          fare_amount: true,
          payment_status: true,
          payment_method: true,
          transaction_id: true,
          assigned_at: true,
          completed_at: true,
          notes: true,
          appointment_booking_app_ambulance: { select: { name: true } },
          appointment_booking_app_patient: { select: { fullName: true } },
        },
      }),
      prisma.$queryRaw<DriverRow[]>`
        SELECT id, driver_name, phone_number, alternate_phone, vehicle_number,
               vehicle_model, ambulance_type, ambulance_id, license_no, status,
               COALESCE(rating, 0)::float8 AS rating, photo_url, current_location,
               address, "createdAt", "updatedAt"
          FROM appointment_booking_app_ambulance_drivers
         WHERE is_active = 1
           AND hospital_id = ${session.hospitalId}
         ORDER BY id DESC
      `.catch(() => []),
    ])

    const pickupRequests = pickupRows.map((r) => ({
      id: r.id,
      ambulance_id: r.ambulance_id,
      pickup_area: r.pickup_area,
      pickup_address: r.pickup_address,
      destination_area: r.destination_area,
      destination_address: r.destination_address,
      name: r.name,
      phone_number: r.phone_number,
      status: r.status,
      patient_id: r.patient_id,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      driver_id: r.driver_id,
      driver_name: r.driver_name,
      driver_phone: r.driver_phone,
      vehicle_number: r.vehicle_number,
      fare_amount: r.fare_amount == null ? 0 : Number(r.fare_amount),
      payment_status: r.payment_status ?? 'unpaid',
      payment_method: r.payment_method,
      transaction_id: r.transaction_id,
      notes: r.notes,
      ambulance_name: r.appointment_booking_app_ambulance?.name ?? null,
      patient_name: r.appointment_booking_app_patient?.fullName ?? null,
      pickupArea: r.pickup_area,
      pickupLandmark: r.pickup_address,
      destinationArea: r.destination_area,
      destinationLandmark: r.destination_address,
      phone: r.phone_number,
    }))

    return NextResponse.json({
      success: true,
      ambulances,
      pickupRequests,
      drivers,
    })
  } catch (err) {
    console.error('Ambulance bootstrap error:', err)
    return NextResponse.json({ success: false, message: 'Failed to load ambulance data' }, { status: 500 })
  }
}
