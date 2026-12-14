import { NextResponse } from 'next/server'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { getHospitalServiceRadius } from '@/lib/geo-distance'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/service-radius` - returns the patient's hospital's
 * configured dynamic home collection & pharmacy delivery radius (default 5 km)
 * and hospital coordinates.
 */
export async function GET() {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }
  const hospitalId = await resolvePatientHospital(session)
  if (!hospitalId) {
    return NextResponse.json({ success: false, message: 'Hospital not resolved' }, { status: 400 })
  }
  const cfg = await getHospitalServiceRadius(hospitalId)
  return NextResponse.json({
    success: true,
    data: {
      hospital_id: cfg.hospital_id,
      max_radius_km: cfg.home_collection_radius_km,
      home_collection_radius_km: cfg.home_collection_radius_km,
      hospital_lat: cfg.hospital_lat,
      hospital_lng: cfg.hospital_lng,
      hospital_address: cfg.hospital_address,
    },
  })
}
