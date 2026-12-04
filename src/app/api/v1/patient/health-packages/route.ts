import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { catalogScope, legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/health-packages` - health packages available for booking
 * in the patient portal (`/patient` "Packages" tab). Same master rows as the
 * staff `/PackageManagement` screen, active packages only, newest first with
 * their services. Hospital-scoped via `?hospital_id` (defaults to the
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
  const typeParam = (url.searchParams.get('type') || url.searchParams.get('packageType') || '').trim().toLowerCase()
  const isDiagParam = url.searchParams.get('isDiagnostic')
  const filterDiagnostic = typeParam === 'diagnostic' || isDiagParam === '1' || isDiagParam === 'true'
  const filterNormal = typeParam === 'normal' || isDiagParam === '0' || isDiagParam === 'false'

  const hospitalId = await resolveCatalogHospital(
    session,
    Number.isInteger(requested) && requested > 0 ? requested : null
  )

  try {
    const typeFilter = filterDiagnostic
      ? [{ OR: [{ packageType: 'diagnostic' }, { isDiagnostic: 1 }] }]
      : filterNormal
        ? [{ AND: [{ OR: [{ packageType: 'normal' }, { packageType: null }, { packageType: '' }] }, { OR: [{ isDiagnostic: 0 }, { isDiagnostic: null }] }] }]
        : []

    const rows = await prisma.appointment_booking_app_health_packages.findMany({
      where: {
        AND: [
          { OR: [{ isActive: 1 }, { isActive: null }] },
          catalogScope(hospitalId, await legacyCatalogBelongsTo(hospitalId)),
          ...typeFilter,
        ],
      },
      include: {
        appointment_booking_app_package_services: {
          select: { id: true, serviceName: true, serviceDescription: true },
        },
      },
      orderBy: { id: 'desc' },
    })
    return NextResponse.json({
      success: true,
      packages: rows.map((p) => ({
        id: p.id,
        packageName: p.packageName,
        packagePrice: p.packagePrice,
        packageDescription: p.packageDescription,
        packageType: p.packageType ?? 'normal',
        packageImage: p.packageImage,
        services: p.appointment_booking_app_package_services,
      })),
    })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not load packages' }, { status: 500 })
  }
}
