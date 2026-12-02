import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

const COOKIE = 'mrd_portal'

/** GET /api/mrd/portal/me — current patient portal session and document requests. */
export async function GET() {
  const token = (await cookies()).get(COOKIE)?.value
  if (!token) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const session = await prisma.mrd_portal_session.findUnique({ where: { token } })
  if (!session || session.expires_at.getTime() < Date.now()) {
    return NextResponse.json({ success: false, message: 'Portal session expired' }, { status: 401 })
  }
  await prisma.mrd_portal_session.update({ where: { id: session.id }, data: { last_used_at: new Date() } })

  const [hospital, requests] = await Promise.all([
    prisma.hospital.findUnique({ where: { hospital_id: session.hospital_id }, select: { hospital_name: true, slug: true, hospital_email: true, phone: true } }),
    prisma.mrd_document_request.findMany({
      where: { hospital_id: session.hospital_id, email: { equals: session.email, mode: 'insensitive' } },
      orderBy: { created_at: 'desc' },
      take: 100,
      include: { uploads: { orderBy: { id: 'desc' }, select: { id: true, item: true, original_name: true, status: true, reason: true, created_at: true } } },
    }),
  ])
  return NextResponse.json({
    success: true,
    data: {
      email: session.email,
      expiresAt: session.expires_at,
      hospital,
      requests: requests.map((request) => ({
        id: request.id,
        token: request.token,
        patient_name: request.patient_name,
        patient_id: request.patient_id,
        status: request.status,
        due_date: request.due_date,
        created_at: request.created_at,
        items: request.items,
        uploads: request.uploads,
      })),
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}
