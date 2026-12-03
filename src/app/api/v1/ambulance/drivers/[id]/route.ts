import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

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

function parseId(raw: string): number | null {
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

/**
 * `GET /api/v1/ambulance/drivers/{id}` — single active ambulance driver
 * scoped to the authenticated hospital.
 */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = parseId((await params).id)
  if (!id) {
    return NextResponse.json({ success: false, message: 'Invalid driver ID' }, { status: 400 })
  }
  try {
    const rows = await prisma.$queryRaw<DriverRow[]>`
      SELECT id, driver_name, phone_number, alternate_phone, vehicle_number,
             vehicle_model, ambulance_type, ambulance_id, license_no, status,
             COALESCE(rating, 0)::float8 AS rating, photo_url, current_location,
             address, "createdAt", "updatedAt"
        FROM appointment_booking_app_ambulance_drivers
       WHERE id = ${id} AND is_active = 1 AND hospital_id = ${session.hospitalId}
       LIMIT 1
    `
    if (rows.length === 0) {
      return NextResponse.json({ success: false, message: 'Driver not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, driver: rows[0] })
  } catch (err) {
    console.error('Get ambulance driver error:', err)
    return NextResponse.json({ success: false, message: 'Failed to load driver' }, { status: 500 })
  }
}

/**
 * `PUT /api/v1/ambulance/drivers/{id}` — update an ambulance driver
 * (legacy parity with `updateDriver`, multi-tenant scoped by `hospital_id`).
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = parseId((await params).id)
  if (!id) {
    return NextResponse.json({ success: false, message: 'Invalid driver ID' }, { status: 400 })
  }
  try {
    const body = (await request.json()) as Record<string, unknown>
    const existing = await prisma.$queryRaw<DriverRow[]>`
      SELECT id, driver_name, phone_number, alternate_phone, vehicle_number,
             vehicle_model, ambulance_type, ambulance_id, license_no, status,
             COALESCE(rating, 0)::float8 AS rating, photo_url, current_location,
             address, "createdAt", "updatedAt"
        FROM appointment_booking_app_ambulance_drivers
       WHERE id = ${id} AND is_active = 1 AND hospital_id = ${session.hospitalId}
       LIMIT 1
    `
    if (existing.length === 0) {
      return NextResponse.json({ success: false, message: 'Driver not found' }, { status: 404 })
    }
    const cur = existing[0]
    const driverName =
      body.driver_name !== undefined ? String(body.driver_name ?? '').trim() || cur.driver_name : cur.driver_name
    const phoneNumber =
      body.phone_number !== undefined ? String(body.phone_number ?? '').trim() || cur.phone_number : cur.phone_number
    const alternatePhone =
      body.alternate_phone !== undefined ? String(body.alternate_phone ?? '').trim() || null : cur.alternate_phone
    const vehicleNumber =
      body.vehicle_number !== undefined ? String(body.vehicle_number ?? '').trim() || null : cur.vehicle_number
    const vehicleModel =
      body.vehicle_model !== undefined ? String(body.vehicle_model ?? '').trim() || null : cur.vehicle_model
    const ambulanceType =
      body.ambulance_type !== undefined ? String(body.ambulance_type ?? '').trim() || null : cur.ambulance_type
    const ambulanceId =
      body.ambulance_id !== undefined
        ? body.ambulance_id
          ? Number(body.ambulance_id)
          : null
        : cur.ambulance_id
    const licenseNo =
      body.license_no !== undefined ? String(body.license_no ?? '').trim() || null : cur.license_no
    const status =
      body.status !== undefined ? String(body.status ?? '').trim() || cur.status : cur.status
    const address =
      body.address !== undefined ? String(body.address ?? '').trim() || null : cur.address
    const rating =
      body.rating !== undefined && body.rating !== '' && body.rating !== null
        ? Number(body.rating)
        : cur.rating
    const photoUrl =
      body.photo_url !== undefined ? String(body.photo_url ?? '').trim() || null : cur.photo_url

    const updated = await prisma.$queryRaw<DriverRow[]>`
      UPDATE appointment_booking_app_ambulance_drivers
         SET driver_name = ${driverName},
             phone_number = ${phoneNumber},
             alternate_phone = ${alternatePhone},
             vehicle_number = ${vehicleNumber},
             vehicle_model = ${vehicleModel},
             ambulance_type = ${ambulanceType},
             ambulance_id = ${ambulanceId},
             license_no = ${licenseNo},
             status = ${status},
             address = ${address},
             rating = ${rating ?? 0},
             photo_url = ${photoUrl},
             "updatedAt" = NOW()
       WHERE id = ${id} AND hospital_id = ${session.hospitalId}
      RETURNING id, driver_name, phone_number, alternate_phone, vehicle_number,
                vehicle_model, ambulance_type, ambulance_id, license_no, status,
                COALESCE(rating, 0)::float8 AS rating, photo_url, current_location,
                address, "createdAt", "updatedAt"
    `
    return NextResponse.json({
      success: true,
      message: 'Driver updated successfully',
      driver: updated[0],
      data: updated[0],
    })
  } catch (err) {
    console.error('Update ambulance driver error:', err)
    return NextResponse.json({ success: false, message: 'Failed to update driver' }, { status: 500 })
  }
}

/**
 * `DELETE /api/v1/ambulance/drivers/{id}` — soft-delete an ambulance driver
 * (`is_active = 0`), scoped to the authenticated hospital.
 */
export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = parseId((await params).id)
  if (!id) {
    return NextResponse.json({ success: false, message: 'Invalid driver ID' }, { status: 400 })
  }
  try {
    const affected = await prisma.$executeRaw`
      UPDATE appointment_booking_app_ambulance_drivers
         SET is_active = 0, "updatedAt" = NOW()
       WHERE id = ${id} AND is_active = 1 AND hospital_id = ${session.hospitalId}
    `
    if (affected === 0) {
      return NextResponse.json({ success: false, message: 'Driver not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, message: 'Driver deleted successfully' })
  } catch (err) {
    console.error('Delete ambulance driver error:', err)
    return NextResponse.json({ success: false, message: 'Failed to delete driver' }, { status: 500 })
  }
}
