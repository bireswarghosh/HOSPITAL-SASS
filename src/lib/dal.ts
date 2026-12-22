import 'server-only'

import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { decryptSession } from '@/lib/session'
import type { SessionPayload } from '@/lib/session'
import { ipAllowed } from '@/lib/auth'
import { isIpBlocked } from '@/lib/ip-lists'
import { prisma } from '@/lib/prisma'

export const COOKIE_NAME = 'session'
export const HOSPITAL_HEADER = 'x-hospital-id'
export const MFA_HEADER = 'x-mfa-token'

type AuthUser = {
  UserId: number
  UserName: string | null
  Admin: number | null
  UserRoleId: number | null
  Active: string | null
  ActiveYN: number | null
  Permissions: string | null
}

export const getSession = cache(
  async (): Promise<SessionPayload | null> => {
    const cookieStore = await cookies()
    const token = cookieStore.get(COOKIE_NAME)?.value
    if (!token) return null
    return decryptSession(token)
  }
)

/**
 * The session, only if it belongs to a hospital user.
 *
 * A platform (super-admin) session is a real, validly-signed session - it just
 * is not a hospital identity. Every hospital-facing read should go through this
 * rather than `getSession()` so a portal cookie can never be mistaken for
 * permission to read tenant data. The `hospitalId` check is belt-and-braces on
 * top of the id namespace: a platform session carries `hospitalId: 0`, which is
 * not a real `hospital.hospital_id`.
 */
export const getHospitalSession = cache(
  async (): Promise<SessionPayload | null> => {
    const session = await getSession()
    if (!session?.userId) return null
    if (session.userId < 0) return null
    if (!session.hospitalId || session.hospitalId <= 0) return null
    return session
  }
)

export const verifySession = cache(
  async (): Promise<SessionPayload | null> => {
    const session = await getHospitalSession()
    if (!session?.userId) {
      redirect('/login')
    }
    return session
  }
)

/**
 * The signed-in hospital user.
 *
 * Re-read from the database on every request rather than trusted from the
 * cookie, so deactivating an account or stripping its permissions takes effect
 * immediately instead of at the end of the session's seven days.
 *
 * The `AllowedIP` allowlist is enforced here too, not just at sign-in: a
 * seven-day session created before an admin added a restriction must not keep
 * working from a now-blocked address. Blank/`*` still means "any address",
 * and multiple addresses are comma-separated. A rejected caller gets null,
 * which sends pages to /login and APIs to 401 - the same answer as no
 * session, so no caller needs its own IP branch.
 */
type CachedAuthUser = AuthUser & { AllowedIP: string | null; BlockedIP: string | null }
const USER_CACHE_TTL_MS = 20_000
const userCache = new Map<number, { row: CachedAuthUser | null; expiresAt: number }>()

export function clearUserCache(userId?: number): void {
  if (userId === undefined) userCache.clear()
  else userCache.delete(userId)
}

export const getCurrentUser = cache(
  async (): Promise<AuthUser | null> => {
    const session = await getHospitalSession()
    if (!session) return null
    try {
      const now = Date.now()
      const cached = userCache.get(session.userId)
      let user: CachedAuthUser | null
      if (cached && cached.expiresAt > now) {
        user = cached.row
      } else {
        const dbUser = await prisma.authentication.findUnique({
          where: { UserId: session.userId },
          select: {
            UserId: true,
            UserName: true,
            Admin: true,
            UserRoleId: true,
            Active: true,
            ActiveYN: true,
            Permissions: true,
            AllowedIP: true,
            BlockedIP: true,
          },
        })
        user = dbUser ?? null
        userCache.set(session.userId, { row: user, expiresAt: now + USER_CACHE_TTL_MS })
      }
      if (!user) return null
      // Deactivation takes effect immediately (was already the case); the IP
      // gate below extends the same "immediate" rule to the allowlist.
      if (user.Active !== null && user.Active !== undefined && user.Active !== 'Y') return null
      let reqIp = ''
      try {
        const h = await headers()
        reqIp = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip')?.trim() || ''
      } catch {
        reqIp = ''
      }
      if (reqIp && !ipAllowed(reqIp, user.AllowedIP)) return null
      // Block wins over allow, same as at sign-in: a session from a newly
      // blocked address dies on its next server request.
      if (reqIp && isIpBlocked(reqIp, user.BlockedIP)) return null
      return {
        UserId: user.UserId,
        UserName: user.UserName,
        Admin: user.Admin,
        UserRoleId: user.UserRoleId,
        Active: user.Active,
        ActiveYN: user.ActiveYN,
        Permissions: user.Permissions,
      }
    } catch {
      return null
    }
  }
)