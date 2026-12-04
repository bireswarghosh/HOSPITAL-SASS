import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import {
  calculateDistanceKm,
  DEFAULT_HOME_RADIUS_KM,
  DEFAULT_HOSPITAL_LAT,
  DEFAULT_HOSPITAL_LNG,
} from '@/lib/geo-distance'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/v1/patient/check-distance` - verifies whether a patient's
 * coordinates (`lat`, `lng`) fall within the hospital's 5 km home-collection /
 * home-delivery radius. Matches the legacy `/check-distance` contract.
 */
export async function POST(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  let body: { lat?: unknown; lng?: unknown; hospital_id?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const lat = Number(body.lat)
  const lng = Number(body.lng)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json(
      { success: false, message: 'Latitude and longitude coordinates are required to verify collection radius' },
      { status: 400 }
    )
  }

  try {
    const me = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: session.patientId },
      select: { hospital_id: true },
    })
    const hospitalId = await resolvePatientHospital(session, me?.hospital_id ?? null)

    let hLat = DEFAULT_HOSPITAL_LAT
    let hLng = DEFAULT_HOSPITAL_LNG
    let maxRadius = DEFAULT_HOME_RADIUS_KM
    let hAddress = '13/3, Circular 2nd Bye Lane, Kona Expressway, Shibpur, Howrah-711102'

    if (hospitalId) {
      const settings = await prisma
        .$queryRawUnsafe<{ hospital_lat: unknown; hospital_lng: unknown; home_collection_radius_km: unknown; hospital_address: string | null }[]>(
          `SELECT hospital_lat, hospital_lng, home_collection_radius_km, hospital_address
             FROM diagnostic_settings
            WHERE hospital_id = $1 OR hospital_id IS NULL
            ORDER BY (hospital_id IS NULL) ASC, id DESC
            LIMIT 1`,
          hospitalId
        )
        .catch(() => [])
      if (settings[0]) {
        if (Number(settings[0].hospital_lat)) hLat = Number(settings[0].hospital_lat)
        if (Number(settings[0].hospital_lng)) hLng = Number(settings[0].hospital_lng)
        if (Number(settings[0].home_collection_radius_km)) maxRadius = Number(settings[0].home_collection_radius_km)
        if (settings[0].hospital_address) hAddress = settings[0].hospital_address
      }
    }

    const distanceKm = calculateDistanceKm(hLat, hLng, lat, lng)
    const isAllowed = distanceKm <= maxRadius

    return NextResponse.json({
      success: true,
      data: {
        distance_km: distanceKm,
        max_radius_km: maxRadius,
        is_allowed: isAllowed,
        hospital_location: {
          lat: hLat,
          lng: hLng,
          address: hAddress,
        },
        message: isAllowed
          ? `Address is within ${distanceKm} km (Service radius limit: ${maxRadius} km). Home service is available!`
          : `Address is ${distanceKm} km away, which exceeds our ${maxRadius} km doorstep radius. Please choose Hospital / Center Visit.`,
      },
    })
  } catch (e) {
    console.error('patient check-distance error:', e)
    return NextResponse.json({ success: false, message: 'Could not verify distance' }, { status: 500 })
  }
}
