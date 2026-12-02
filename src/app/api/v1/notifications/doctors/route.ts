import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/** Doctors for individual push targeting (includes FCM token presence). */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  const sp = request.nextUrl.searchParams
  const search = (sp.get('search') ?? '').trim()
  const limit = Math.min(300, Math.max(1, Number(sp.get('limit')) || 100))

  const and: Record<string, unknown>[] = []
  if (tenant) and.push({ hospital_id: tenant.hospitalId })
  if (search) {
    and.push({
      OR: [
        { Doctor: { contains: search, mode: 'insensitive' } },
        { Phone: { contains: search } },
        { Email: { contains: search, mode: 'insensitive' } },
        { Qualification: { contains: search, mode: 'insensitive' } },
      ],
    })
  }

  const [rows, total] = await Promise.all([
    prisma.doctormaster.findMany({
      where: and.length ? { AND: and } : {},
      select: {
        DoctorId: true,
        Doctor: true,
        Phone: true,
        Email: true,
        Qualification: true,
        Status: true,
        fcm_token: true,
      },
      orderBy: { Doctor: 'asc' },
      take: limit,
    }),
    prisma.doctormaster.count({ where: and.length ? { AND: and } : {} }),
  ])

  return NextResponse.json({
    success: true,
    data: rows.map((d) => ({
      id: d.DoctorId,
      name: d.Doctor,
      phone: d.Phone,
      email: d.Email,
      qualification: d.Qualification,
      status: d.Status,
      has_fcm: Boolean(d.fcm_token && d.fcm_token.length > 10),
    })),
    pagination: { total },
  })
}
