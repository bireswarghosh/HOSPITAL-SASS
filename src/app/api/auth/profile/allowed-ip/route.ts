import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { ipAllowed, verifyPassword } from '@/lib/auth'
import { isIpBlocked, normalizeListIp, parseIpList } from '@/lib/ip-lists'
import { clientIp } from '@/lib/rate-limit'

function requestIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? ''
}

/**
 * `GET /api/auth/profile/allowed-ip` - the caller's own allow- and block-
 * lists plus the address they are calling from, so the /profile editor can
 * offer one-tap "add my current IP" and warn before a lockout.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session?.userId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  let row = null
  try {
    row = await prisma.authentication.findUnique({
      where: { UserId: session.userId },
      select: { AllowedIP: true, BlockedIP: true },
    })
  } catch {
    // Migration 0017 (BlockedIP) not applied yet: fall back to the allowlist
    // alone rather than breaking the editor.
    row = await prisma.authentication.findUnique({
      where: { UserId: session.userId },
      select: { AllowedIP: true },
    })
  }
  return NextResponse.json({
    success: true,
    allowedIP: (row?.AllowedIP ?? '').trim() || null,
    blockedIP: ((row as { BlockedIP?: string | null } | null)?.BlockedIP ?? '').trim() || null,
    currentIp: normalizeListIp(clientIp(request)) || null,
  })
}

/**
 * `PUT /api/auth/profile/allowed-ip` - self-service allow/block list edit,
 * gated on the current password (mirrors the 2FA-disable gate: proving the
 * password proves it is really the account owner narrowing their own door).
 *
 * Lockout guard: when the new lists would refuse the caller's current
 * address - a restrictive allowlist missing it, or a blocklist containing
 * it - the save is refused with 409 unless `acknowledgeLockout` is true.
 * The next request from this address would otherwise bounce the session
 * straight to /login.
 */
export async function PUT(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session?.userId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : ''
  if (!currentPassword) {
    return NextResponse.json({ success: false, message: 'Enter your current password' }, { status: 400 })
  }

  const allowed = parseIpList(body?.allowedIP, 'allow')
  if (!allowed.ok) {
    return NextResponse.json({ success: false, error: allowed.error }, { status: 400 })
  }
  const blocked = parseIpList(body?.blockedIP, 'block')
  if (!blocked.ok) {
    return NextResponse.json({ success: false, error: blocked.error }, { status: 400 })
  }

  const row = await prisma.authentication.findUnique({
    where: { UserId: session.userId },
    select: { UserId: true, UserName: true, Password: true },
  })
  if (!row) {
    return NextResponse.json({ success: false, message: 'Account not found' }, { status: 404 })
  }
  if (!(await verifyPassword({ UserId: row.UserId, Password: row.Password }, currentPassword))) {
    return NextResponse.json({ success: false, message: 'Incorrect password' }, { status: 400 })
  }

  const currentIp = normalizeListIp(clientIp(request)) || null
  const locksSelfOut =
    currentIp !== null &&
    currentIp !== '' &&
    currentIp !== 'unknown' &&
    (isIpBlocked(currentIp, blocked.value) ||
      (allowed.value !== null && !ipAllowed(currentIp, allowed.value)))
  if (locksSelfOut && body?.acknowledgeLockout !== true) {
    return NextResponse.json(
      {
        success: false,
        needsAcknowledge: true,
        currentIp,
        error: `Your current address (${currentIp}) would be refused by these lists. Saving will sign you out here immediately.`,
      },
      { status: 409 }
    )
  }

  const data: { AllowedIP: string | null; BlockedIP?: string | null } = { AllowedIP: allowed.value }
  try {
    await prisma.authentication.update({
      where: { UserId: session.userId },
      data: { ...data, BlockedIP: blocked.value },
    })
  } catch {
    // Migration 0017 not applied yet: persist the allowlist alone so the
    // restriction still takes effect.
    await prisma.authentication.update({
      where: { UserId: session.userId },
      data,
    })
  }

  try {
    const describe = (label: string, v: string | null) => (v === null ? `${label}: any` : `${label}: ${v}`)
    await prisma.activity_log.create({
      data: {
        hospital_id: session.hospitalId,
        userId: session.userId,
        username: row.UserName ?? session.userName ?? '',
        action: 'update_allowed_ip',
        page: '/profile',
        details: `Updated login IP lists (${describe('allow', allowed.value)}, ${describe('block', blocked.value)})`,
        ipAddress: requestIp(request),
        userAgent: request.headers.get('user-agent') ?? '',
      },
    })
  } catch {
    /* audit failure must not undo the save */
  }

  const openMsg =
    allowed.value === null && blocked.value === null
      ? 'IP lists cleared - any non-blocked address can sign in'
      : 'IP lists updated';
  return NextResponse.json({
    success: true,
    message: openMsg,
    allowedIP: allowed.value,
    blockedIP: blocked.value,
    currentIp,
  })
}
