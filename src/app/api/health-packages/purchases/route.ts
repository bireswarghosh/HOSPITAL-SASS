import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function isDiagnosticPackage(pkg: { packageType?: string | null; isDiagnostic?: number | null } | null) {
  return Boolean(pkg && (pkg.packageType === 'diagnostic' || pkg.isDiagnostic === 1))
}

/**
 * `GET /api/health-packages/purchases?fromDate=&toDate=&packageType=` —
 * package purchases newest-first with patient and package details joined.
 * (Legacy: `GET /admin/packages/purchases`.)
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const params = request.nextUrl.searchParams
    const fromDate = params.get('fromDate') ?? ''
    const toDate = params.get('toDate') ?? ''
    const packageType = params.get('packageType') ?? 'all'
    if ((fromDate && !DATE_RE.test(fromDate)) || (toDate && !DATE_RE.test(toDate))) {
      return NextResponse.json(
        { success: false, message: 'Dates must be YYYY-MM-DD' },
        { status: 400 }
      )
    }
    const dateWhere =
      fromDate && toDate
        ? { purchaseDate: { gte: new Date(`${fromDate}T00:00:00`), lte: new Date(`${toDate}T23:59:59`) } }
        : fromDate
          ? { purchaseDate: { gte: new Date(`${fromDate}T00:00:00`) } }
          : toDate
            ? { purchaseDate: { lte: new Date(`${toDate}T23:59:59`) } }
            : {}
    const rows = await prisma.appointment_booking_app_package_purchases.findMany({
      where: { ...dateWhere, hospital_id: session.hospitalId },
      include: {
        appointment_booking_app_patient: {
          select: { id: true, fullName: true, email: true, mobileNo: true },
        },
        appointment_booking_app_health_packages: {
          include: {
            appointment_booking_app_package_services: {
              select: { id: true, serviceName: true, serviceDescription: true },
            },
          },
        },
      },
      orderBy: { purchaseDate: 'desc' },
    })

    const purchases = rows
      .map((p) => {
        const pkg = p.appointment_booking_app_health_packages
        const patient = p.appointment_booking_app_patient
        const diag = isDiagnosticPackage(pkg)
        return {
          id: p.id,
          patientId: p.patientId,
          packageId: p.packageId,
          purchaseAmount: p.purchaseAmount,
          paymentStatus: p.paymentStatus,
          paymentMethod: p.paymentMethod,
          purchaseDate: p.purchaseDate,
          transactionId: p.transactionId,
          notes: p.notes,
          patient: {
            id: patient?.id ?? p.patientId,
            fullName: patient?.fullName ?? `Patient #${p.patientId}`,
            email: patient?.email ?? '',
            mobileNo: patient?.mobileNo ?? '',
          },
          package: {
            id: pkg?.id ?? p.packageId,
            packageName: pkg?.packageName ?? `Package #${p.packageId}`,
            packagePrice: pkg?.packagePrice ?? null,
            packageDescription: pkg?.packageDescription ?? null,
            packageImage: pkg?.packageImage ?? null,
            packageType: diag ? 'diagnostic' : 'normal',
            isDiagnostic: diag ? 1 : 0,
            services: pkg?.appointment_booking_app_package_services ?? [],
          },
        }
      })
      .filter((p) =>
        packageType === 'diagnostic'
          ? p.package.packageType === 'diagnostic'
          : packageType === 'normal'
            ? p.package.packageType === 'normal'
            : true
      )

    return NextResponse.json({ success: true, purchases })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/health-packages/purchases',
      status: 500,
      message: e instanceof Error ? e.message : 'Package purchases list failed',
    })
    return NextResponse.json({ success: false, message: 'Package purchases list failed' }, { status: 500 })
  }
}
