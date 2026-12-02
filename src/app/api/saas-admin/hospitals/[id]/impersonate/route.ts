import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { encryptSession } from '@/lib/session'
import { SESSION_SCOPE_HOSPITAL } from '@/lib/session-scope'
import { getTenantById } from '@/lib/tenant'
import { rateLimit } from '@/lib/rate-limit'
import { COOKIE_NAME } from '@/lib/dal'

/**
 * `POST /api/saas-admin/hospitals/[id]/impersonate`
 *
 * Platform "Auto-login": mint a hospital session for one of the hospital's own
 * superadmins and hand the operator's browser to the hospital dashboard.
 *
 * Guardrails, all intentional:
 * - write-role operators only (`requireSaasAccess({ write: true })`), so
 *   `readonly` auditors cannot become hospital users;
 * - target must hold an active `superadmin` membership in THIS hospital and its
 *   `authentication` row must be sign-in enabled (`Active = 'Y'`);
 * - hospital itself must be `active` — a suspended tenant stays locked even
 *   for support;
 * - every use is written to `saas_activity_log` (`hospital.impersonate`);
 * - the session carries `impersonatedBy` (the platform admin id) so the
 *   dashboard shows a banner and `/api/saas/impersonate/stop` can return the
 *   browser to the console.
 *
 * One cookie, one identity: setting the hospital session replaces the platform
 * cookie in this browser. Use "Back to console" in the banner (or sign in
 * again) to return.
 */

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const limit = rateLimit(`saas-impersonate:${access.admin.id}`, 10, 15 * 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  const { id } = await params
  const hospitalId = Number(id)
  if (!Number.isInteger(hospitalId)) {
    return NextResponse.json({ success: false, message: 'Invalid hospital id' }, { status: 400 })
  }

  let body: { userId?: number }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const targetUserId = Number(body.userId)
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return NextResponse.json({ success: false, message: 'A hospital superadmin must be chosen' }, { status: 400 })
  }

  const tenant = await getTenantById(hospitalId)
  if (!tenant) {
    return NextResponse.json(
      { success: false, message: 'This hospital is not currently active' },
      { status: 403 }
    )
  }

  const membership = await prisma.hospital_user.findFirst({
    where: { hospital_id: hospitalId, user_id: targetUserId, role: 'superadmin', is_active: true },
    select: { id: true },
  })
  if (!membership) {
    return NextResponse.json(
      { success: false, message: 'That account is not an active superadmin of this hospital' },
      { status: 403 }
    )
  }

  const auth = await prisma.authentication.findUnique({
    where: { UserId: targetUserId },
    select: { UserId: true, UserName: true, Admin: true, Active: true },
  })
  if (!auth || auth.Active !== 'Y') {
    return NextResponse.json(
      { success: false, message: 'That account cannot sign in right now' },
      { status: 403 }
    )
  }

  const sessionToken = await encryptSession({
    userId: auth.UserId,
    userName: auth.UserName ?? `user #${auth.UserId}`,
    hospitalId: tenant.hospitalId,
    adminLevel: auth.Admin ?? null,
    scope: SESSION_SCOPE_HOSPITAL,
    impersonatedBy: access.admin.id,
  })

  await logSaasAction({
    admin: access.admin,
    action: 'hospital.impersonate',
    page: `/saas-admin/hospitals/${hospitalId}`,
    details: `Platform auto-login as "${auth.UserName ?? auth.UserId}" (user #${auth.UserId}) of "${tenant.name}"`,
    request,
  })

  const response = NextResponse.json({
    success: true,
    message: `Signed in as ${auth.UserName ?? 'hospital superadmin'}`,
    data: { hospitalId: tenant.hospitalId, slug: tenant.slug, userId: auth.UserId },
  })
  response.cookies.set(COOKIE_NAME, sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  })
  // Remember-me is deliberately NOT set: a support session should die with
  // the tab rather than linger for 7 days on a shared machine.
  return response
}
