import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

type DriverRow = {
  id: number
  driver_name: string
  phone_number: string
  alternate_phone: string | null
  vehicle_number: string | null
  vehicle_model: string | null
  ambulance_type: string | null
  ambulance_id: number | null
  license_no: string | null
  status: string | null
  rating: number | null
  photo_url: string | null
  current_location: string | null
  address: string | null
  createdAt: Date | null
  updatedAt: Date | null
}

/**
 * GET /api/v1/ambulance/drivers — active driver fleet.
 *
 * The table exists in PostgreSQL but is not part of schema.prisma (legacy
 * ownership), so it is queried with raw SQL like the telemedicine mirror.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const drivers = await prisma.$queryRaw<DriverRow[]>`
      SELECT id, driver_name, phone_number, alternate_phone, vehicle_number,
             vehicle_model, ambulance_type, ambulance_id, license_no, status,
             COALESCE(rating, 0)::float8 AS rating, photo_url, current_location,
             address, "createdAt", "updatedAt"
        FROM appointment_booking_app_ambulance_drivers
       WHERE is_active = 1 AND hospital_id = ${session.hospitalId}
       ORDER BY id DESC
    `
    return NextResponse.json({ success: true, data: drivers })
  } catch (err) {
    console.error('Ambulance drivers error:', err)
    return NextResponse.json({ success: false, message: 'Failed to load drivers' }, { status: 500 })
  }
}

/** POST /api/v1/ambulance/drivers — add a driver (raw SQL, same legacy table). */
export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json()) as Record<string, unknown>
    const name = String(body.driver_name ?? '').trim()
    const phone = String(body.phone_number ?? '').trim()
    if (!name || !phone) {
      return NextResponse.json(
        { success: false, message: 'Driver name and phone are required' },
        { status: 400 }
      )
    }
    const rows = await prisma.$queryRaw<DriverRow[]>`
      INSERT INTO appointment_booking_app_ambulance_drivers
        (driver_name, phone_number, alternate_phone, vehicle_number, vehicle_model,
         ambulance_type, ambulance_id, license_no, status, rating, address, is_active, hospital_id)
      VALUES
        (${name}, ${phone}, ${String(body.alternate_phone ?? '') || null},
         ${String(body.vehicle_number ?? '') || null}, ${String(body.vehicle_model ?? '') || null},
         ${String(body.ambulance_type ?? '') || null},
         ${body.ambulance_id ? Number(body.ambulance_id) : null},
         ${String(body.license_no ?? '') || null},
         ${String(body.status ?? 'available')}, ${body.rating ? Number(body.rating) : 0},
         ${String(body.address ?? '') || null}, 1, ${session.hospitalId})
      RETURNING id, driver_name, phone_number, alternate_phone, vehicle_number,
                vehicle_model, ambulance_type, ambulance_id, license_no, status,
                COALESCE(rating, 0)::float8 AS rating, photo_url, current_location,
                address, "createdAt", "updatedAt"
    `
    return NextResponse.json({ success: true, data: rows[0] })
  } catch (err) {
    console.error('Ambulance driver create error:', err)
    return NextResponse.json({ success: false, message: 'Failed to add driver' }, { status: 500 })
  }
}

