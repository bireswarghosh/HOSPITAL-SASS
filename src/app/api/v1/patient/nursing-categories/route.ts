import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { catalogScope, legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/nursing-categories` - active nursing care categories
 * for the signed-in patient's hospital.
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

  try {
    const rows = await prisma.appointment_booking_app_nursing_category.findMany({
      where: catalogScope(hospitalId, await legacyCatalogBelongsTo(hospitalId)),
      orderBy: { id: 'asc' },
    })
    return NextResponse.json({
      success: true,
      count: rows.length,
      categories: rows.map((c) => ({
        id: c.id,
        name: c.name,
        logo: c.logo,
        hospital_id: c.hospital_id,
      })),
    })
  } catch (e) {
    console.error('patient nursing categories error:', e)
    return NextResponse.json({ success: false, message: 'Could not load nursing categories' }, { status: 500 })
  }
}
