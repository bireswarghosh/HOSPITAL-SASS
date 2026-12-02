import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { catalogScope, legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/nursing-packages` - nursing care packages available for
 * booking in the patient portal (`/patient` "Care Packages" tab), with their
 * category names. Hospital-scoped via `?hospital_id` (defaults to the
 * patient's home hospital): this hospital's packages plus platform-shared
 * entries. Public route (portal session only, no hospital login).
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
    const rows = await prisma.appointment_booking_app_nursing_packages.findMany({
      where: catalogScope(hospitalId, await legacyCatalogBelongsTo(hospitalId)),
      include: { appointment_booking_app_nursing_category: { select: { name: true } } },
      orderBy: { id: 'asc' },
    })
    return NextResponse.json({
      success: true,
      packages: rows.map((p) => ({
        id: p.id,
        package_name: p.package_name,
        category: p.appointment_booking_app_nursing_category?.name ?? '—',
        duration: p.duration,
        price: p.price,
        description: p.description,
        service_type: p.service_type,
      })),
    })
  } catch (e) {
    return NextResponse.json({ success: false, message: 'Could not load care packages' }, { status: 500 })
  }
}
