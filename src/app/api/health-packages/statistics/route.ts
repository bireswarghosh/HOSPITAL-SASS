import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

function startOfToday() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

function isSameDay(value: Date | null | undefined, day: Date) {
  if (!value) return false
  return (
    value.getFullYear() === day.getFullYear() &&
    value.getMonth() === day.getMonth() &&
    value.getDate() === day.getDate()
  )
}

function isDiagnosticPackage(pkg: { packageType?: string | null; isDiagnostic?: number | null }) {
  return pkg.packageType === 'diagnostic' || pkg.isDiagnostic === 1
}

/**
 * `GET /api/health-packages/statistics` — dashboard/stat-card data.
 * Mirrors the legacy `GET /admin/packages/statistics` payload, including
 * today's Normal/Diagnostic split and per-package performance.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const [packages, purchases] = await Promise.all([
      prisma.appointment_booking_app_health_packages.findMany({
        where: { hospital_id: session.hospitalId },
        include: {
          appointment_booking_app_package_services: {
            select: { id: true, serviceName: true, serviceDescription: true },
          },
        },
      }),
      prisma.appointment_booking_app_package_purchases.findMany({
        where: { hospital_id: session.hospitalId },
        select: {
          id: true,
          packageId: true,
          purchaseAmount: true,
          paymentStatus: true,
          purchaseDate: true,
        },
      }),
    ])

    const today = startOfToday()
    const pkgById = new Map(packages.map((p) => [p.id, p]))
    const purchasePackageIsDiagnostic = (packageId: number) => {
      const pkg = pkgById.get(packageId)
      return pkg ? isDiagnosticPackage(pkg) : false
    }
    const completed = (status: string | null) =>
      (status ?? '').toLowerCase() === 'completed' || (status ?? '').toLowerCase() === 'success'

    const totalPackages = packages.length
    const activePackages = packages.filter((p) => p.isActive === 1).length
    const inactivePackages = packages.filter((p) => p.isActive !== 1).length
    const diagnosticPackages = packages.filter(isDiagnosticPackage).length
    const normalPackages = totalPackages - diagnosticPackages

    const totalPurchases = purchases.length
    const totalRevenue = purchases
      .filter((p) => completed(p.paymentStatus))
      .reduce((sum, p) => sum + Number(p.purchaseAmount ?? 0), 0)

    const diagnosticPurchasesAllTime = purchases.filter((p) =>
      purchasePackageIsDiagnostic(p.packageId)
    ).length
    const normalPurchasesAllTime = totalPurchases - diagnosticPurchasesAllTime

    const todaysPurchases = purchases.filter((p) => isSameDay(p.purchaseDate, today))
    const todayPurchases = todaysPurchases.length
    const todayRevenue = todaysPurchases
      .filter((p) => completed(p.paymentStatus))
      .reduce((sum, p) => sum + Number(p.purchaseAmount ?? 0), 0)
    const todayDiag = todaysPurchases.filter((p) => purchasePackageIsDiagnostic(p.packageId))
    const todayNormal = todaysPurchases.filter((p) => !purchasePackageIsDiagnostic(p.packageId))
    const todayDiagnosticPurchases = todayDiag.length
    const todayDiagnosticRevenue = todayDiag
      .filter((p) => completed(p.paymentStatus))
      .reduce((sum, p) => sum + Number(p.purchaseAmount ?? 0), 0)
    const todayNormalPurchases = todayNormal.length
    const todayNormalRevenue = todayNormal
      .filter((p) => completed(p.paymentStatus))
      .reduce((sum, p) => sum + Number(p.purchaseAmount ?? 0), 0)

    const packagePerformance = packages
      .map((pkg) => {
        const rows = purchases.filter((p) => p.packageId === pkg.id)
        const todayRows = rows.filter((p) => isSameDay(p.purchaseDate, today))
        const packageType = isDiagnosticPackage(pkg) ? 'diagnostic' : 'normal'
        return {
          id: pkg.id,
          packageName: pkg.packageName,
          packagePrice: pkg.packagePrice,
          packageType,
          isDiagnostic: packageType === 'diagnostic' ? 1 : 0,
          isActive: pkg.isActive,
          packageImage: pkg.packageImage,
          services: pkg.appointment_booking_app_package_services,
          allTimePurchases: rows.length,
          allTimeRevenue: rows
            .filter((p) => completed(p.paymentStatus))
            .reduce((sum, p) => sum + Number(p.purchaseAmount ?? 0), 0),
          todayPurchases: todayRows.length,
          todayRevenue: todayRows
            .filter((p) => completed(p.paymentStatus))
            .reduce((sum, p) => sum + Number(p.purchaseAmount ?? 0), 0),
        }
      })
      .sort(
        (a, b) =>
          b.todayPurchases - a.todayPurchases || b.allTimePurchases - a.allTimePurchases
      )

    return NextResponse.json({
      success: true,
      statistics: {
        totalPackages,
        activePackages,
        inactivePackages,
        diagnosticPackages,
        normalPackages,
        totalPurchases,
        totalRevenue,
        diagnosticPurchasesAllTime,
        normalPurchasesAllTime,
        todayPurchases,
        todayRevenue,
        todayDiagnosticPurchases,
        todayDiagnosticRevenue,
        todayNormalPurchases,
        todayNormalRevenue,
        packagePerformance,
      },
    })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/health-packages/statistics',
      status: 500,
      message: e instanceof Error ? e.message : 'Package statistics failed',
    })
    return NextResponse.json({ success: false, message: 'Package statistics failed' }, { status: 500 })
  }
}
