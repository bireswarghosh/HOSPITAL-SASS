import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'
import { savePackageImage } from '@/lib/package-upload'
import { parsePrice, parseServices } from '@/lib/health-packages'

function normalizePackageType(value: unknown, isDiagnostic: unknown): 'normal' | 'diagnostic' {
  return value === 'diagnostic' || isDiagnostic === 1 || isDiagnostic === '1' || isDiagnostic === true
    ? 'diagnostic'
    : 'normal'
}

/**
 * `GET /api/health-packages` — health packages newest-first with their
 * services and purchase counts.
 * (Legacy: `GET /admin/packages` → `{ success, packages }`.)
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const rows = await prisma.appointment_booking_app_health_packages.findMany({
      where: { hospital_id: session.hospitalId },
      include: {
        appointment_booking_app_package_services: {
          select: { id: true, serviceName: true, serviceDescription: true },
        },
        _count: { select: { appointment_booking_app_package_purchases: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({
      success: true,
      packages: rows.map((p) => {
        const packageType = normalizePackageType(p.packageType, p.isDiagnostic)
        return {
          ...p,
          packageType,
          isDiagnostic: packageType === 'diagnostic' ? 1 : 0,
          services: p.appointment_booking_app_package_services,
          _count: { purchases: p._count.appointment_booking_app_package_purchases },
        }
      }),
    })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/health-packages',
      status: 500,
      message: e instanceof Error ? e.message : 'Health package list failed',
    })
    return NextResponse.json({ success: false, message: 'Health package list failed' }, { status: 500 })
  }
}

/**
 * `POST /api/health-packages` — multipart `packageName` (required),
 * `packagePrice`, `packageDescription`, `packageType`, `isDiagnostic`,
 * `isActive`, `packageImage` (optional) and services in either payload shape.
 * (Legacy: `POST /admin/packages`.)
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const form = await request.formData()
    const packageName = String(form.get('packageName') ?? '').trim()
    if (!packageName) {
      return NextResponse.json({ success: false, message: 'Package name is required' }, { status: 400 })
    }
    const price = parsePrice(form.get('packagePrice'))
    if (price !== null && typeof price === 'object') {
      return NextResponse.json({ success: false, message: price.error }, { status: 400 })
    }
    let packageImage: string | null = null
    const file = form.get('packageImage')
    if (file instanceof File && file.size > 0) {
      try {
        packageImage = await savePackageImage(file)
      } catch (err) {
        return NextResponse.json(
          { success: false, message: err instanceof Error ? err.message : 'Invalid image file' },
          { status: 400 }
        )
      }
    }
    const packageType = normalizePackageType(form.get('packageType'), form.get('isDiagnostic'))
    const rawActive = form.get('isActive')
    const isActive = rawActive === null ? 1 : rawActive === '0' || rawActive === 'false' ? 0 : 1
    const pkg = await prisma.appointment_booking_app_health_packages.create({
      data: {
        hospital_id: session.hospitalId,
        packageName: packageName.slice(0, 255),
        packagePrice: price ?? 0,
        packageDescription:
          String(form.get('packageDescription') ?? '').trim() === ''
            ? null
            : String(form.get('packageDescription')).trim(),
        packageType,
        isDiagnostic: packageType === 'diagnostic' ? 1 : 0,
        isActive,
        packageImage,
        appointment_booking_app_package_services: {
          create: parseServices(form).map((s) => ({
            serviceName: s.serviceName,
            serviceDescription: s.serviceDescription,
          })),
        },
      },
      select: { id: true },
    })
    return NextResponse.json(
      { success: true, message: 'Package created successfully', packageId: pkg.id },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Health package create failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to create package' }, { status: 500 })
  }
}
