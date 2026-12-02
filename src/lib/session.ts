import 'server-only'

import { SignJWT, jwtVerify } from 'jose'
import { env } from '@/lib/env'
import {
  SESSION_SCOPE_HOSPITAL,
  SESSION_SCOPE_SUPERADMIN,
  type SessionScope,
} from '@/lib/session-scope'

export type SessionPayload = {
  userId: number
  userName: string
  hospitalId: number
  adminLevel: number | string | null
  mfa?: boolean
  /**
   * Which application this session may enter.
   *
   * Optional because sessions minted before multi-tenancy have no such claim;
   * those are hospital sessions. A `superadmin` session carries
   * `hospitalId: PLATFORM_HOSPITAL_ID` and belongs to no tenant.
   */
  scope?: SessionScope
  /**
   * Platform operator behind a hospital session started via "Auto-login" from
   * the console (`POST /api/saas-admin/hospitals/[id]/impersonate`).
   *
   * The session itself is a genuine hospital session (real `userId` +
   * `hospitalId`), so tenant scoping needs no special case. This claim only
   * records provenance: the dashboard shows a banner, and
   * `POST /api/saas/impersonate/stop` uses it to hand the browser back to the
   * platform session without asking for the operator password again. Absent on
   * normal sign-ins.
   */
  impersonatedBy?: number
}

const encodedSessionKey = new TextEncoder().encode(env.sessionSecret)
const encodedJwtKey = new TextEncoder().encode(env.jwtSecret)

const SESSION_TTL = 7 * 24 * 60 * 60 * 1000 // 7 days
const MFA_TTL = 5 * 60 * 1000 // 5 min

export async function encryptSession(payload: SessionPayload): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(encodedSessionKey)
}

export async function decryptSession(
  token: string | undefined | null
): Promise<SessionPayload | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, encodedSessionKey, {
      algorithms: ['HS256'],
    })
    return payload as unknown as SessionPayload
  } catch {
    return null
  }
}

/**
 * The short-lived token handed out when an account has 2FA enabled, before the
 * code has been supplied.
 *
 * `scope` is carried through so a platform sign-in that needs a second factor
 * cannot be completed into a hospital session (or the reverse) by replaying a
 * token minted at the other door. It is verified again in the 2FA route, which
 * re-checks the account itself, so this is a routing hint rather than the only
 * control.
 */
export async function signTempMfaToken(
  userId: number,
  scope: SessionScope = SESSION_SCOPE_HOSPITAL
): Promise<string> {
  return new SignJWT({ tempUserId: userId, mfa: true, scope })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(encodedJwtKey)
}

export async function verifyTempMfaToken(
  token: string
): Promise<{ tempUserId: number; scope: SessionScope } | null> {
  try {
    const { payload } = await jwtVerify(token, encodedJwtKey, {
      algorithms: ['HS256'],
    })
    return {
      tempUserId: payload.tempUserId as number,
      scope: payload.scope === SESSION_SCOPE_SUPERADMIN
        ? SESSION_SCOPE_SUPERADMIN
        : SESSION_SCOPE_HOSPITAL,
    }
  } catch {
    return null
  }
}

export async function signLegacyJwt(payload: {
  id: number
  username: string
  admin: number | null
}) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('1d')
    .sign(encodedJwtKey)
}

export { SESSION_TTL, MFA_TTL }