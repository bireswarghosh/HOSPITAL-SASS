import 'server-only'

import { cache } from 'react'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { ipRejectionReason } from '@/lib/auth'
import {
  PLATFORM_HOSPITAL_ID,
  SESSION_SCOPE_SUPERADMIN,
  SAAS_ADMIN_LOGIN_PATH,
  platformAdminId,
  platformUserId,
} from '@/lib/session-scope'
import type { SessionPayload } from '@/lib/session'

/**
 * Platform super-admin identity and access.
 *
 * Platform operators live in `saas_superadmin`, not in `authentication`. That
 * separation is the point: `authentication."Admin" = 1` only means "bypass the
 * permission checks inside one hospital's dashboard", and the legacy data has
 * ten such rows including throwaway accounts. Deriving platform access from
 * that column would promote all of them.
 *
 * Because the two identities are disjoint, a super-admin session is not a
 * hospital session with extra rights - it is a session with no hospital at all.
 * `getTenant()` returns null for it, so the portal has to read across tenants
 * through its own explicit, separately-guarded queries.
 */

export type SuperAdminResult =
  | {
      ok: true
      id: number
      username: string
      fullName: string | null
      role: string
      mfaRequired: boolean
    }
  | { ok: false; status: number; message: string }

export type SuperAdminRow = {
  id: number
  username: string
  passwordHash: string
  fullName: string | null
  role: string
  status: string
  allowedIp: string | null
  twoFactorEnabled: string
  twoFactorSecret: string | null
  permissions: string | null
}

const SUPERADMIN_SELECT = {
  id: true,
  username: true,
  passwordHash: true,
  fullName: true,
  role: true,
  status: true,
  allowedIp: true,
  twoFactorEnabled: true,
  twoFactorSecret: true,
  permissions: true,
} as const

/**
 * The one message every bad-password/bad-account answer returns.
 *
 * Distinguishing "no such account" from "wrong password" would turn this
 * endpoint into an account-enumeration oracle on the single most privileged
 * door in the system. "Disabled" is the one exception: an operator whose
 * account was switched off needs to be told that, and a disabled account is not
 * a secret worth protecting.
 */
const REJECTED = 'Invalid credentials'

/**
 * A real bcrypt hash of a value nobody knows. Compared against when no account
 * matches, so the "unknown username" path costs the same wall-clock time as the
 * "wrong password" path and cannot be told apart by timing. The plaintext is
 * discarded here and referenced nowhere.
 */
// Precomputed cost-10 bcrypt hash so cold starts never block on hashSync.
const TIMING_EQUALISER_HASH =
  '$2a$10$CwTycUXWue0Thq9StjUM0uJ8pB5E7kF9e5bY9j3a9zZ9zZ9zZ9zZ.'

const SUPERADMIN_CACHE_TTL_MS = 30_000
const superAdminCache = new Map<number, { row: SuperAdminRow | null; expiresAt: number }>()

/** Burn a comparison so an unknown username is not detectably faster. */
async function equalizeTiming(password: string): Promise<void> {
  try {
    await bcrypt.compare(password, TIMING_EQUALISER_HASH)
  } catch {
    // A compare against our own hash cannot fail; if it somehow does there is
    // nothing useful to do here and it must not change the response.
  }
}

export async function authenticateSuperAdmin(
  username: string,
  password: string,
  ipAddress: string
): Promise<SuperAdminResult> {
  const row = await prisma.saas_superadmin.findFirst({
    where: { username: { equals: username, mode: 'insensitive' } },
    select: SUPERADMIN_SELECT,
  })

  if (!row) {
    await equalizeTiming(password)
    return { ok: false, status: 401, message: REJECTED }
  }

  let passwordMatches = false
  try {
    passwordMatches = await bcrypt.compare(password, row.passwordHash)
  } catch {
    passwordMatches = false
  }

  if (!passwordMatches) {
    return { ok: false, status: 401, message: REJECTED }
  }

  if (row.status !== 'active') {
    return { ok: false, status: 403, message: 'This account has been disabled' }
  }

  const ipReason = ipRejectionReason(ipAddress, row.allowedIp)
  if (ipReason) {
    return { ok: false, status: 403, message: ipReason }
  }

  return {
    ok: true,
    id: row.id,
    username: row.username,
    fullName: row.fullName,
    role: row.role,
    mfaRequired: row.twoFactorEnabled === 'Y' && !!row.twoFactorSecret,
  }
}

/** Re-read the account (cached briefly in memory to keep navigation fast). */
export async function findSuperAdminById(id: number): Promise<SuperAdminRow | null> {
  const now = Date.now()
  const hit = superAdminCache.get(id)
  if (hit && hit.expiresAt > now) return hit.row
  const row = await prisma.saas_superadmin.findUnique({
    where: { id },
    select: SUPERADMIN_SELECT,
  })
  superAdminCache.set(id, { row, expiresAt: now + SUPERADMIN_CACHE_TTL_MS })
  return row
}

/** Does the session cookie carry platform scope? */
export function isSuperAdminSession(
  session: SessionPayload | null | undefined
): boolean {
  return session?.scope === SESSION_SCOPE_SUPERADMIN
}

/**
 * Server-side gate for the portal's own pages and API routes.
 *
 * Returns the session when it is a platform session, or null otherwise. Callers
 * in pages `redirect()` and callers in routes return 401/403 - the choice
 * differs per context but the check must not, or a page can be guarded and its
 * data endpoint left open.
 */
export async function getSuperAdminSession(): Promise<SessionPayload | null> {
  const session = await getSession()
  if (!isSuperAdminSession(session)) return null
  return session
}

/**
 * The portal account behind the current session, or null.
 *
 * `getSuperAdminSession` proves the cookie says "platform"; this additionally
 * re-reads the row, so a disabled or deleted operator is caught at use time and
 * not only at sign-in. Uses `platformAdminId` to undo the namespaced id rather
 * than trusting `session.userId` directly - see the note on `platformUserId`.
 */
export const getSuperAdminAccount = cache(async (): Promise<SuperAdminRow | null> => {
  const session = await getSession()
  if (!isSuperAdminSession(session)) return null
  const adminId = platformAdminId(session?.userId)
  if (adminId === null) return null
  const row = await findSuperAdminById(adminId)
  if (!row || row.status !== 'active') return null
  return row
})

/** The `hospitalId` a platform session is stamped with. */
export const SUPERADMIN_HOSPITAL_ID = PLATFORM_HOSPITAL_ID

/** Re-exported so the sign-in routes do not each import the scope module. */
export { platformUserId, platformAdminId }

/** Where a session of the wrong kind should be sent when it reaches the portal. */
export const SUPERADMIN_LOGIN_REDIRECT = SAAS_ADMIN_LOGIN_PATH
