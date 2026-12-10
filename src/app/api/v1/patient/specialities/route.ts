import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/specialities` - active telemedicine departments /
 * specialities with active doctor counts, scoped to the signed-in patient's
 * hospital. Matches legacy `/api/v1/telemedicine/departments`.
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
    const rows = await prisma.$queryRawUnsafe<
      Array<{
        id: number
        department_name: string
        description: string | null
        icon: string | null
        hospital_id: number | null
        doctor_count: number
      }>
    >(
      `SELECT d.id,
              d.department_name,
              d.description,
              d.icon,
              d.hospital_id,
              COUNT(doc.id)::int AS doctor_count
         FROM telemedicine_departments d
         LEFT JOIN telemedicine_doctors doc
           ON (d.id = doc.department_id OR d.department_name = doc.department_name)
          AND doc.status = 'on'
          ${hospitalId === null ? '' : `AND (doc.hospital_id = $1${includeLegacy ? ' OR doc.hospital_id IS NULL' : ''})`}
        WHERE COALESCE(d.is_active, 1) = 1
          ${hospitalId === null ? '' : `AND (d.hospital_id = $1${includeLegacy ? ' OR d.hospital_id IS NULL' : ''})`}
        GROUP BY d.id, d.department_name, d.description, d.icon, d.hospital_id
        ORDER BY d.department_name ASC`,
      ...(hospitalId === null ? [] : [hospitalId])
    )

    return NextResponse.json({
      success: true,
      count: rows.length,
      data: rows,
      specialities: rows,
    })
  } catch (e) {
    console.error('patient specialities error:', e)
    return NextResponse.json({ success: false, message: 'Could not load specialities' }, { status: 500 })
  }
}
