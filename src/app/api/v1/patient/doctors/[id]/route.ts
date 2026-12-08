import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/doctors/[id]` - returns full public details & schedule
 * for a single active doctor, scoped to the patient's hospital.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const { id } = await context.params
  const doctorId = Number(id)
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid doctor id' }, { status: 400 })
  }

  const requested = Number(new URL(request.url).searchParams.get('hospital_id'))
  const hospitalId = await resolveCatalogHospital(
    session,
    Number.isInteger(requested) && requested > 0 ? requested : null
  )
  const includeLegacy = await legacyCatalogBelongsTo(hospitalId)

  try {
    const rows = await prisma.$queryRawUnsafe<
      Array<{
        id: number
        doctor_name: string
        qualification: string | null
        department_name: string | null
        online_rate: number
        offline_rate: number
        on_call: string | null
        experience: string | null
        area_of_expertise: string | null
        legacy_doctor_id: number | null
        photo: string | null
        photo_url: string | null
        telemedicine_schedule: string | null
        hospital_id: number | null
      }>
    >(
      `SELECT id, doctor_name, qualification, department_name,
              COALESCE(online_rate, 0)::float8 AS online_rate,
              COALESCE(offline_rate, 0)::float8 AS offline_rate,
              on_call, experience, area_of_expertise, legacy_doctor_id,
              photo, photo_url, telemedicine_schedule, hospital_id
         FROM telemedicine_doctors
        WHERE (id = $1 OR legacy_doctor_id = $1)
          AND status = 'on'
          ${hospitalId === null ? '' : `AND (hospital_id = $2${includeLegacy ? ' OR hospital_id IS NULL' : ''})`}
        LIMIT 1`,
      ...(hospitalId === null ? [doctorId] : [doctorId, hospitalId])
    )
    if (rows.length === 0) {
      return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
    }
    const d = rows[0]
    return NextResponse.json({
      success: true,
      doctor: {
        ...d,
        online_available: Number(d.online_rate ?? 0) > 0,
        offline_available: Number(d.offline_rate ?? 0) > 0,
      },
    })
  } catch (e) {
    console.error('patient single doctor error:', e)
    return NextResponse.json({ success: false, message: 'Could not load doctor' }, { status: 500 })
  }
}
