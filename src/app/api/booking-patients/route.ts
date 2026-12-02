import { NextResponse, type NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

const DEFAULT_LIMIT = 10
const MAX_LIMIT = 100

/**
 * Columns the Patient List may expose. The legacy endpoint returned whole
 * patient rows including the password hash and FCM device token - neither
 * is selected here, so they can never leak through this route.
 */
const SAFE_COLUMNS = {
  id: true,
  fullName: true,
  email: true,
  countryCode: true,
  mobileNo: true,
  gender: true,
  bloodGroup: true,
  age: true,
  weight: true,
  image: true,
  createdAt: true,
  status: true,
  hospital_id: true,
} as const

/**
 * `GET /api/booking-patients` - paginated Booking App patient directory
 * (the `/Patient-list` table).
 *
 * Strictly tenant-scoped: only accounts whose home hospital is the signed-in
 * hospital are listed. Accounts created before hospital linking (NULL) belong
 * to the default tenant, so another tenant does not see them. `q` searches
 * name, email and mobile.
 *
 * `from` / `to` (`YYYY-MM-DD`) filter `createdAt` to that day range
 * (inclusive). The response also carries `summary` counts (`all`, `today`,
 * `inRange`) that feed the `/Patient-list` report cards.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const sp = request.nextUrl.searchParams
  const page = Math.max(1, Number(sp.get('page')) || 1)
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(sp.get('limit')) || DEFAULT_LIMIT))
  const q = (sp.get('q') ?? sp.get('search') ?? '').toString().trim()

  const filters: Prisma.appointment_booking_app_patientWhereInput[] = [
    // Multitenancy: a hospital only sees its own Booking App patients.
    { hospital_id: session.hospitalId },
  ]
  if (q) {
    filters.push({
      OR: [
        { fullName: { contains: q, mode: 'insensitive' as const } },
        { email: { contains: q, mode: 'insensitive' as const } },
        { mobileNo: { contains: q } },
      ],
    })
  }

  const dayRange = (s: string | null): { gte: Date; lt: Date } | null => {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
    const start = new Date(`${s}T00:00:00.000Z`)
    if (Number.isNaN(start.getTime())) return null
    return { gte: start, lt: new Date(start.getTime() + 24 * 60 * 60 * 1000) }
  }
  const from = dayRange(sp.get('from'))
  const to = dayRange(sp.get('to'))
  if (from || to) {
    filters.push({
      createdAt: {
        ...(from ? { gte: from.gte } : {}),
        ...(to ? { lt: to.lt } : {}),
      },
    })
  }

  const where: Prisma.appointment_booking_app_patientWhereInput =
    filters.length === 0 ? {} : filters.length === 1 ? filters[0] : { AND: filters }

  const now = new Date()
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))

  try {
    const [total, rows, allCount, todayCount] = await Promise.all([
      prisma.appointment_booking_app_patient.count({ where }),
      prisma.appointment_booking_app_patient.findMany({
        where,
        select: SAFE_COLUMNS,
        orderBy: { id: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.appointment_booking_app_patient.count({ where: { hospital_id: session.hospitalId } }),
      prisma.appointment_booking_app_patient.count({
        where: { hospital_id: session.hospitalId, createdAt: { gte: todayStart } },
      }),
    ])
    // Home-hospital codes for the rows on this page (super-admin assigned
    // short ids like LORDS). One lookup for the page, not per row.
    const hospitalIds = [...new Set(rows.map((r) => r.hospital_id).filter((v): v is number => v !== null))]
    const codeByHospital = new Map<number, string>()
    if (hospitalIds.length > 0) {
      const hospitals = await prisma.hospital.findMany({
        where: { hospital_id: { in: hospitalIds } },
        select: { hospital_id: true, hospital_code: true },
      })
      for (const h of hospitals) {
        if (h.hospital_code) codeByHospital.set(h.hospital_id, h.hospital_code)
      }
    }
    return NextResponse.json({
      success: true,
      data: rows.map(({ hospital_id, ...rest }) => ({
        ...rest,
        hospitalCode: hospital_id !== null ? (codeByHospital.get(hospital_id) ?? null) : null,
      })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      summary: { all: allCount, today: todayCount, inRange: total },
    })
  } catch (e) {
    // A missing table (booking app never provisioned) reads as empty, not 500.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2021') {
      return NextResponse.json({
        success: true,
        data: [],
        pagination: { page, limit, total: 0, totalPages: 1 },
        summary: { all: 0, today: 0, inRange: 0 },
      })
    }
    console.error('booking-patients list error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
