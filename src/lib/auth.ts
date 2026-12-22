import 'server-only'

import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { ipBlockRejectionReason } from '@/lib/ip-lists'

/**
 * Hospital sign-in.
 *
 * The important change from the legacy port, and the reason this file knows
 * about tenancy at all: a sign-in must resolve the caller's hospital, not
 * assume one.
 *
 * The legacy code looked the user up by `UserName` alone and then stamped every
 * session with a hardcoded default tenant. With one hospital that was harmless.
 * With N hospitals it means any hospital's receptionist can sign in and be
 * handed a fully working session on some *other* hospital's data - the failure
 * mode is total and silent. So the tenant is derived from the user's
 * `hospital_user` membership here, once, and the result travels with the
 * session. Nothing downstream is allowed to re-derive it from a request header
 * or a default.
 *
 * Platform operators are a different thing entirely and are NOT handled here -
 * they have no hospital and sign in at /saas-admin/login. See
 * `src/lib/superadmin.ts`.
 */

export type LoginResult =
  | {
      ok: true
      userId: number
      userName: string
      adminLevel: number | null
      hospitalId: number
    }
  | { ok: false; status: number; message: string }

/** The columns `verifyPassword` needs. Structural so both doors can pass a row. */
type PasswordRow = { UserId: number; Password: string | null }

export function normalizeIp(ip: string | undefined | null): string {
  let clean = (ip ?? '').trim()
  if (clean.startsWith('::ffff:')) clean = clean.substring(7)
  if (clean === '::1') clean = '127.0.0.1'
  return clean
}

/**
 * Legacy `AllowedIP` semantics: a comma-separated allowlist, or `*`/blank for
 * "any address". Kept deliberately dumb because the source data is
 * hand-entered free text - being strict about it would lock real staff out.
 */
export function ipAllowed(
  reqIp: string,
  allowedIpStr: string | null | undefined
): boolean {
  const allow = (allowedIpStr ?? '').trim()
  if (allow === '' || allow === '*') return true
  const cleanReq = normalizeIp(reqIp)
  return allow
    .split(',')
    .map((ip) => ip.trim())
    .filter(Boolean)
    .some((entry) => normalizeIp(entry) === cleanReq)
}

/** Human-readable reason an allowlist rejected an address, or null if it passed. */
export function ipRejectionReason(
  reqIp: string,
  allowedIpStr: string | null | undefined
): string | null {
  if (ipAllowed(reqIp, allowedIpStr)) return null
  return `Login denied: Your IP address (${reqIp}) is not whitelisted. Please contact the administrator.`
}

/**
 * Compare a submitted password against the stored one.
 *
 * Legacy rows are a mix of bcrypt and plaintext. A plaintext row that matches
 * is silently upgraded to bcrypt on the spot, which is why this needs the row's
 * `UserId` and not just the hash. A row with a malformed bcrypt hash is treated
 * as a non-match rather than being allowed to fall through to the plaintext
 * branch - otherwise a corrupted `$2a$` prefix would downgrade to a plain
 * string comparison.
 */
export async function verifyPassword(
  row: PasswordRow,
  password: string
): Promise<boolean> {
  const stored = row.Password ?? ''

  if (stored.startsWith('$2a$') || stored.startsWith('$2b$')) {
    try {
      return await bcrypt.compare(password, stored)
    } catch {
      return false
    }
  }

  if (password !== stored) return false

  const hashed = await bcrypt.hash(password, 10)
  await prisma.authentication.update({
    where: { UserId: row.UserId },
    data: { Password: hashed },
  })
  return true
}

/**
 * The hospital a user belongs to, resolved from their `hospital_user` row.
 *
 * Fails closed: no membership row, a disabled membership, or a hospital that is
 * not `active` all return null, and the caller refuses the sign-in. That covers
 * the doc 04 section 5 lifecycle (pending -> active -> suspended -> expired)
 * without needing a second mechanism.
 *
 * A user in more than one hospital is not representable today - `hospital_user`
 * is unique per (hospital_id, user_id), and the first active membership wins.
 * Cross-hospital staff should be modelled as separate accounts rather than
 * loosening this to "pick whichever".
 */
export async function resolveUserHospitalId(userId: number): Promise<number | null> {
  const membership = await prisma.hospital_user.findFirst({
    where: {
      user_id: userId,
      is_active: true,
      hospital: { status: 'active' },
    },
    select: { hospital_id: true },
    orderBy: { hospital_id: 'asc' },
  })
  return membership?.hospital_id ?? null
}

export async function authenticateUser(
  username: string,
  password: string,
  ipAddress: string
): Promise<LoginResult> {
  const user = await prisma.authentication.findFirst({
    where: { UserName: { equals: username, mode: 'insensitive' }, Active: 'Y' },
  })
  if (!user) {
    return { ok: false, status: 401, message: 'Invalid credentials' }
  }

  if (!(await verifyPassword(user, password))) {
    return { ok: false, status: 401, message: 'Invalid credentials' }
  }

  if (!user.Admin || user.Admin === 0) {
    return { ok: false, status: 403, message: 'Not authorized as admin' }
  }

  // Block wins over allow: a blocked address is refused even when the
  // allowlist is open or lists it.
  const blockReason = ipBlockRejectionReason(ipAddress, user.BlockedIP)
  if (blockReason) {
    return { ok: false, status: 403, message: blockReason }
  }

  const ipReason = ipRejectionReason(ipAddress, user.AllowedIP)
  if (ipReason) {
    return { ok: false, status: 403, message: ipReason }
  }

  const hospitalId = await resolveUserHospitalId(user.UserId)
  if (hospitalId === null) {
    // Deliberately explicit. "Invalid credentials" would send an admin hunting
    // for a password problem when the actual cause is a missing tenant
    // assignment, which is a super-admin fix, not a user fix.
    return {
      ok: false,
      status: 403,
      message:
        'This account is not assigned to any active hospital. Please contact your administrator.',
    }
  }

  void prisma.activity_log
    .create({
      data: {
        hospital_id: hospitalId,
        userId: user.UserId,
        username: user.UserName ?? username,
        action: 'login',
        page: '/login',
        details: `User logged in (hospital ${hospitalId})`,
        ipAddress,
        userAgent: '',
      },
    })
    .catch(() => {})

  return {
    ok: true,
    userId: user.UserId,
    userName: user.UserName ?? username,
    adminLevel: user.Admin,
    hospitalId,
  }
}
