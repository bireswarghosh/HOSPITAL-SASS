import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { COOKIE_NAME } from '@/lib/dal'
import { encryptSession } from '@/lib/session'
import { PLATFORM_HOSPITAL_ID, SESSION_SCOPE_SUPERADMIN, platformUserId } from '@/lib/session-scope'

/**
 * `POST /api/saas/impersonate/stop`
 *
 * Return a browser that entered a hospital via platform "Auto-login" back to
 * the platform console — without asking for the operator password again.
 *
 * The only credential accepted is the signed hospital session itself: it must
 * carry `impersonatedBy` (a platform admin id), and that admin row must still
 * exist and be `active`. Anything else gets 401, so a normal hospital user can
 * never mint themselves a platform session through here.
 */

export async function POST(request: NextRequest) {
  const session = await getSession()
  const adminId = session?.impersonatedBy
  if (!session || typeof adminId !== 'number' || adminId <= 0) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const admin = await prisma.saas_superadmin.findUnique({
    where: { id: adminId },
    select: { id: true, username: true, status: true },
  })
  if (!admin || admin.status !== 'active') {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const sessionToken = await encryptSession({
    userId: platformUserId(admin.id),
    userName: admin.username,
    hospitalId: PLATFORM_HOSPITAL_ID,
    adminLevel: null,
    scope: SESSION_SCOPE_SUPERADMIN,
  })

  try {
    await prisma.saas_activity_log.create({
      data: {
        userId: admin.id,
        username: admin.username,
        action: 'hospital.impersonate_stop',
        page: '/saas-admin',
        details: `Returned to console from hospital session (user #${session.userId})`,
        ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()?.slice(0, 50) ?? null,
        userAgent: request.headers.get('user-agent'),
      },
    })
  } catch {
    // Auditing must not block the return trip.
  }

  const response = NextResponse.json({ success: true, message: 'Back to console' })
  response.cookies.set(COOKIE_NAME, sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  })
  return response
}
