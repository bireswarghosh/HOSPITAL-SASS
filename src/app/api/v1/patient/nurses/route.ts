import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

type NurseRow = {
  NurseId: number
  Nurse: string | null
  phone_number: string | null
  qualification: string | null
  specialization: string | null
  experience: number | null
  shift: string | null
  status: string | null
  photo_url: string | null
  rating: number | null
}

/**
 * `GET /api/v1/patient/nurses` - nurse staff available for booking in the
 * patient portal (`/patient` "Nursing" tab). Same source as the staff
 * `/nurshing_care` "Nurse Staff" roster (`appointment_booking_app_nurses`,
 * active only), with public fields only (no home address). Hospital-scoped
 * via `?hospital_id` (defaults to the patient's home hospital): this
 * hospital's roster plus platform-shared entries. Public route
 * (portal session only, no hospital login).
 */
export async function GET(request: Request) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const requested = Number(new URL(request.url).searchParams.get('hospital_id'))
  const hospitalId = await resolveCatalogHospital(
    session,
    Number.isInteger(requested) && requested > 0 ? requested : null
  )

  const includeLegacy = await legacyCatalogBelongsTo(hospitalId)

  try {
    const rows = await prisma.$queryRawUnsafe<NurseRow[]>(
      `SELECT
         id AS "NurseId",
         nurse_name AS "Nurse",
         phone_number,
         qualification,
         specialization,
         experience_years AS experience,
         shift_preference AS shift,
         status,
         photo_url,
         COALESCE(rating, 5.0)::float8 AS rating
         FROM appointment_booking_app_nurses
        WHERE is_active = 1
        ${hospitalId === null ? '' : `AND (hospital_id = $1${includeLegacy ? ' OR hospital_id IS NULL' : ''})`}
        ORDER BY id DESC LIMIT ${hospitalId === null ? '$1' : '$2'}`,
      ...(hospitalId === null ? [200] : [hospitalId, 200])
    )
    return NextResponse.json({
      success: true,
      nurses: rows.map((n) => ({
        id: n.NurseId,
        name: n.Nurse ?? 'Unnamed Nurse',
        phone_number: n.phone_number ?? '',
        qualification: n.qualification ?? '',
        specialization: n.specialization ?? '',
        experience: n.experience ?? 0,
        shift: n.shift ?? '24 Hours',
        status: n.status ?? 'available',
        photo_url: n.photo_url ?? null,
        photo: n.photo_url ?? null,
        image: n.photo_url ?? null,
        rating: Number(n.rating ?? 5),
      })),
    })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not load nurses' }, { status: 500 })
  }
}
