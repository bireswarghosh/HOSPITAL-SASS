import { NextResponse, type NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { getHospitalServiceRadius, upsertHospitalServiceRadius } from '@/lib/geo-distance'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/admin/service-radius` - returns this hospital's dynamic home
 * collection & pharmacy delivery radius (`home_collection_radius_km`), hospital
 * coordinates, and address.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const data = await getHospitalServiceRadius(session.hospitalId)
  return NextResponse.json({ success: true, data })
}

/**
 * `PUT /api/v1/admin/service-radius` - updates this hospital's dynamic home
 * service radius (`home_collection_radius_km`, default 5 km) and coordinates.
 */
export async function PUT(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const lat = Number(body.hospital_lat)
  const lng = Number(body.hospital_lng)
  const radius = Number(body.home_collection_radius_km ?? body.max_radius_km ?? 5)

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return NextResponse.json({ success: false, message: 'Valid hospital latitude (-90 to 90) is required' }, { status: 400 })
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return NextResponse.json({ success: false, message: 'Valid hospital longitude (-180 to 180) is required' }, { status: 400 })
  }
  if (!Number.isFinite(radius) || radius < 0.5 || radius > 500) {
    return NextResponse.json({ success: false, message: 'Service radius must be between 0.5 km and 500 km' }, { status: 400 })
  }

  const saved = await upsertHospitalServiceRadius(session.hospitalId, {
    hospital_lat: lat,
    hospital_lng: lng,
    home_collection_radius_km: Math.round(radius * 100) / 100,
    hospital_address: typeof body.hospital_address === 'string' ? body.hospital_address : null,
  })
  return NextResponse.json({
    success: true,
    message: `Service radius updated to ${saved.home_collection_radius_km} km for this hospital`,
    data: saved,
  })
}
