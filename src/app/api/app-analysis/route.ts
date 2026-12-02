import { NextResponse, type NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

type ModuleTotal = { total: number; pending: number }

const ZERO_MODULE: ModuleTotal = { total: 0, pending: 0 }

function validDay(s: string | null): string | null {
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null
}

/**
 * `GET /api/app-analysis?fromDate=&toDate=` — one cheap aggregate for the
 * main dashboard's "App Analysis" section. Counts come from the same tables
 * (and the same date fields) as the five Booking App list screens, so the
 * cards can never disagree with the pages behind them:
 *
 * - Ambulance Booking (`/pickup-requests`) → `appointment_booking_app_ambulance_pickup.createdAt`
 * - Nursing Booking (`/nursing-bookings`) → `appointment_booking_app_nursing_bookings.createdAt`
 * - Diagnostic Bookings (`/DiagnosticBookingList`) → `booking01.BookingDate`
 *   (hospital-scoped, like `/api/bookings/search`)
 * - Package Booking List (`/PackageManagement`) → `appointment_booking_app_package_purchases.purchaseDate`
 * - Prescription Delivery (`/prescription-delivery`) → `appointment_booking_app_prescription_delivery.createdAt`
 *
 * A missing table (booking app never provisioned) reads as zeros for that
 * module, not a 500 — mirroring the list pages' P2021 fallback.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()

  const sp = request.nextUrl.searchParams
  const today = new Date().toISOString().slice(0, 10)
  const fromDate = validDay(sp.get('fromDate')) ?? today
  const toDate = validDay(sp.get('toDate')) ?? fromDate

  const dayStart = (s: string) => new Date(`${s}T00:00:00`)
  const dayEndExclusive = (s: string) => new Date(new Date(`${s}T00:00:00`).getTime() + 24 * 60 * 60 * 1000)

  const gteCreated = dayStart(fromDate)
  const ltCreated = dayEndExclusive(toDate)

  const data = {
    ambulance: { ...ZERO_MODULE },
    nursing: { ...ZERO_MODULE },
    diagnostic: { total: 0, cancelled: 0 },
    packages: { total: 0, revenue: 0 },
    prescription: { ...ZERO_MODULE },
  }

  try {
    const hid = { hospital_id: session.hospitalId }
    const [ambTotal, ambPending] = await Promise.all([
      prisma.appointment_booking_app_ambulance_pickup
        .count({ where: { createdAt: { gte: gteCreated, lt: ltCreated }, ...hid } })
        .catch(() => 0),
      prisma.appointment_booking_app_ambulance_pickup
        .count({ where: { createdAt: { gte: gteCreated, lt: ltCreated }, status: 'pending', ...hid } })
        .catch(() => 0),
    ])
    data.ambulance = { total: ambTotal, pending: ambPending }
  } catch {
    /* zeros stand */
  }

  try {
    const hid = { hospital_id: session.hospitalId }
    const [nurTotal, nurPending] = await Promise.all([
      prisma.appointment_booking_app_nursing_bookings
        .count({ where: { createdAt: { gte: gteCreated, lt: ltCreated }, ...hid } })
        .catch(() => 0),
      prisma.appointment_booking_app_nursing_bookings
        .count({ where: { createdAt: { gte: gteCreated, lt: ltCreated }, status: 'pending', ...hid } })
        .catch(() => 0),
    ])
    data.nursing = { total: nurTotal, pending: nurPending }
  } catch {
    /* zeros stand */
  }

  try {
    const hid = { hospital_id: session.hospitalId }
    const [rxTotal, rxPending] = await Promise.all([
      prisma.appointment_booking_app_prescription_delivery
        .count({ where: { createdAt: { gte: gteCreated, lt: ltCreated }, ...hid } })
        .catch(() => 0),
      prisma.appointment_booking_app_prescription_delivery
        .count({ where: { createdAt: { gte: gteCreated, lt: ltCreated }, status: 'pending', ...hid } })
        .catch(() => 0),
    ])
    data.prescription = { total: rxTotal, pending: rxPending }
  } catch {
    /* zeros stand */
  }

  try {
    const hid = { hospital_id: session.hospitalId }
    const [pkgCount, pkgSum] = await Promise.all([
      prisma.appointment_booking_app_package_purchases
        .count({ where: { purchaseDate: { gte: gteCreated, lt: ltCreated }, ...hid } })
        .catch(() => 0),
      prisma.appointment_booking_app_package_purchases
        .aggregate({
          where: { purchaseDate: { gte: gteCreated, lt: ltCreated }, ...hid },
          _sum: { purchaseAmount: true },
        })
        .catch(() => ({ _sum: { purchaseAmount: null } })),
    ])
    data.packages = { total: pkgCount, revenue: Number(pkgSum._sum.purchaseAmount ?? 0) || 0 }
  } catch {
    /* zeros stand */
  }

  try {
    if (tenant) {
      const counted = await prisma.$queryRawUnsafe<{ total: number; cancelled: number }[]>(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE "CancelBookig" = 1)::int AS cancelled
           FROM "booking01"
          WHERE "hospital_id" = $1::integer
            AND CAST("BookingDate" AS date) >= $2::date
            AND CAST("BookingDate" AS date) <= $3::date`,
        tenant.hospitalId,
        fromDate,
        toDate
      )
      data.diagnostic = {
        total: counted[0]?.total ?? 0,
        cancelled: counted[0]?.cancelled ?? 0,
      }
    }
  } catch (e) {
    if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2021')) {
      console.error('[app-analysis] diagnostic count failed', e)
    }
  }

  return NextResponse.json({ success: true, data, range: { fromDate, toDate } })
}
