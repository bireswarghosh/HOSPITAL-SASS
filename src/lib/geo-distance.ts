import { prisma } from '@/lib/prisma'

export const DEFAULT_HOSPITAL_LAT = 22.5697
export const DEFAULT_HOSPITAL_LNG = 88.318
export const DEFAULT_HOME_RADIUS_KM = 5.0

/** Haversine great-circle distance in kilometres, rounded to 2 decimals. */
export function calculateDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(R * c * 100) / 100
}

export type HospitalServiceRadius = {
  hospital_id: number
  hospital_lat: number
  hospital_lng: number
  home_collection_radius_km: number
  hospital_address: string
}

let radiusTableEnsured = false
async function ensureDiagnosticSettingsTable() {
  if (radiusTableEnsured) return
  await prisma
    .$executeRawUnsafe(
      `CREATE TABLE IF NOT EXISTS "diagnostic_settings" (
        "id" SERIAL PRIMARY KEY,
        "hospital_id" INTEGER UNIQUE,
        "hospital_lat" DOUBLE PRECISION NOT NULL DEFAULT 22.5697,
        "hospital_lng" DOUBLE PRECISION NOT NULL DEFAULT 88.318,
        "home_collection_radius_km" DOUBLE PRECISION NOT NULL DEFAULT 5.0,
        "hospital_address" TEXT,
        "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`
    )
    .catch(() => {})
  await prisma
    .$executeRawUnsafe(
      `CREATE UNIQUE INDEX IF NOT EXISTS "uq_diagnostic_settings_hospital_id" ON "diagnostic_settings" ("hospital_id")`
    )
    .catch(() => {})
  radiusTableEnsured = true
}

/**
 * Strictly hospital-scoped service radius (`hospital_id = $1`) used by
 * Diagnostic Home Sample Collection, Medico Pharmacy Home Delivery, and
 * `/api/v1/patient/check-distance`.
 */
export async function getHospitalServiceRadius(hospitalId: number): Promise<HospitalServiceRadius> {
  await ensureDiagnosticSettingsTable()
  const rows = await prisma
    .$queryRawUnsafe<
      Array<{
        hospital_lat: unknown
        hospital_lng: unknown
        home_collection_radius_km: unknown
        hospital_address: string | null
      }>
    >(
      `SELECT hospital_lat, hospital_lng, home_collection_radius_km, hospital_address
         FROM diagnostic_settings
        WHERE hospital_id = $1
        ORDER BY id DESC
        LIMIT 1`,
      hospitalId
    )
    .catch(() => [])

  const r = rows[0]
  let defaultAddr = ''
  if (!r?.hospital_address) {
    const h = await prisma.hospital
      .findUnique({ where: { hospital_id: hospitalId }, select: { address: true, hospital_name: true } })
      .catch(() => null)
    defaultAddr = h?.address || h?.hospital_name || ''
  }

  const lat = r?.hospital_lat != null && Number.isFinite(Number(r.hospital_lat)) ? Number(r.hospital_lat) : DEFAULT_HOSPITAL_LAT
  const lng = r?.hospital_lng != null && Number.isFinite(Number(r.hospital_lng)) ? Number(r.hospital_lng) : DEFAULT_HOSPITAL_LNG
  const radius =
    r?.home_collection_radius_km != null && Number(r.home_collection_radius_km) > 0
      ? Number(r.home_collection_radius_km)
      : DEFAULT_HOME_RADIUS_KM

  return {
    hospital_id: hospitalId,
    hospital_lat: lat,
    hospital_lng: lng,
    home_collection_radius_km: radius,
    hospital_address: r?.hospital_address || defaultAddr,
  }
}

export async function upsertHospitalServiceRadius(
  hospitalId: number,
  input: {
    hospital_lat: number
    hospital_lng: number
    home_collection_radius_km: number
    hospital_address?: string | null
  }
): Promise<HospitalServiceRadius> {
  await ensureDiagnosticSettingsTable()
  const addr = (input.hospital_address ?? '').trim() || null
  const updated = await prisma
    .$executeRawUnsafe(
      `UPDATE diagnostic_settings
          SET hospital_lat = $2,
              hospital_lng = $3,
              home_collection_radius_km = $4,
              hospital_address = COALESCE($5, hospital_address),
              updated_at = NOW()
        WHERE hospital_id = $1`,
      hospitalId,
      input.hospital_lat,
      input.hospital_lng,
      input.home_collection_radius_km,
      addr
    )
    .catch(() => 0)

  if (!updated) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO diagnostic_settings (hospital_id, hospital_lat, hospital_lng, home_collection_radius_km, hospital_address, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      hospitalId,
      input.hospital_lat,
      input.hospital_lng,
      input.home_collection_radius_km,
      addr
    )
  }

  return getHospitalServiceRadius(hospitalId)
}
