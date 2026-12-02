import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/** App patients for individual push targeting. */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const sp = request.nextUrl.searchParams
  const search = (sp.get('search') ?? '').trim()
  const limit = Math.min(200, Math.max(1, Number(sp.get('limit')) || 100))

  // Tenant-scoped: staff can only target their own hospital's app patients.
  const tenant = session.hospitalId ? { hospital_id: session.hospitalId } : { hospital_id: -1 }
  const where = search
    ? {
        AND: [
          tenant,
          {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' as const } },
              { mobileNo: { contains: search } },
              { email: { contains: search, mode: 'insensitive' as const } },
            ],
          },
        ],
      }
    : tenant

  const [rows, total] = await Promise.all([
    prisma.appointment_booking_app_patient.findMany({
      where,
      select: {
        id: true,
        fullName: true,
        mobileNo: true,
        email: true,
        fcm_token: true,
        createdAt: true,
      },
      orderBy: { id: 'desc' },
      take: limit,
    }),
    prisma.appointment_booking_app_patient.count({ where }),
  ])

  return NextResponse.json({
    success: true,
    data: rows.map((p) => ({
      id: p.id,
      name: p.fullName,
      phone: p.mobileNo,
      email: p.email,
      has_fcm: Boolean(p.fcm_token && p.fcm_token.length > 10),
      createdAt: p.createdAt,
    })),
    pagination: { total },
  })
}
