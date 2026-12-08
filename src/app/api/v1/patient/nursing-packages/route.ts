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

  const url = new URL(request.url)
  const requested = Number(url.searchParams.get('hospital_id'))
  const categoryIdParam = Number(url.searchParams.get('categoryId') ?? url.searchParams.get('category_id'))
  const categoryId = Number.isInteger(categoryIdParam) && categoryIdParam > 0 ? categoryIdParam : null
  const hospitalId = await resolveCatalogHospital(
    session,
    Number.isInteger(requested) && requested > 0 ? requested : null
  )

  try {
    const rows = await prisma.appointment_booking_app_nursing_packages.findMany({
      where: {
        AND: [
          catalogScope(hospitalId, await legacyCatalogBelongsTo(hospitalId)),
          ...(categoryId !== null ? [{ nursing_category_id: categoryId }] : []),
        ],
      },
      include: { appointment_booking_app_nursing_category: { select: { name: true } } },
      orderBy: { id: 'asc' },
    })
    return NextResponse.json({
      success: true,
      count: rows.length,
      packages: rows.map((p) => ({
        id: p.id,
        category_id: p.nursing_category_id,
        nursing_category_id: p.nursing_category_id,
        package_name: p.package_name,
        category: p.appointment_booking_app_nursing_category?.name ?? '—',
        duration: p.duration,
        price: p.price,
        advance_booking_price: p.advance_booking_price,
        description: p.description,
        service_type: p.service_type,
      })),
    })
  } catch (e) {
    return NextResponse.json({ success: false, message: 'Could not load care packages' }, { status: 500 })
  }
}
