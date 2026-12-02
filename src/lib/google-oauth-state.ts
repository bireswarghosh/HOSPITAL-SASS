import 'server-only'

import { createHmac, timingSafeEqual } from 'node:crypto'
import { headers } from 'next/headers'
import { getSession } from '@/lib/dal'
import { platformAdminId } from '@/lib/session-scope'

const STATE_TTL_MS = 10 * 60 * 1000

function secret(): string {
  return process.env.SESSION_SECRET || process.env.JWT_SECRET || 'dev-only-insecure-secret'
}

const b64u = (s: string) => Buffer.from(s, 'utf8').toString('base64url')

/** Only same-site absolute paths are accepted, so state can never bounce off-site. */
function safeReturnTo(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null
  return value
}

/**
 * OAuth `state` is signed and carries the user id, so the callback can reject a
 * replayed or foreign redirect without storing anything server side. It also
 * carries the page to return to, so connecting from Settings does not dump the
 * user on the Test Master list.
 */
export function signOAuthState(userId: number, returnTo?: string): string {
  const payload = b64u(
    JSON.stringify({ uid: userId, exp: Date.now() + STATE_TTL_MS, ret: safeReturnTo(returnTo) })
  )
  const sig = createHmac('sha256', secret()).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

/** Everything a verified state authorises: the user and the safe return path. */
export function readOAuthState(state: string | null): { userId: number; returnTo: string | null } | null {
  if (!state) return null
  const dot = state.lastIndexOf('.')
  if (dot <= 0) return null

  const payload = state.slice(0, dot)
  const sig = state.slice(dot + 1)
  const expected = createHmac('sha256', secret()).update(payload).digest('base64url')

  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: number
      exp?: number
      ret?: unknown
    }
    if (typeof parsed.uid !== 'number') return null
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null
    return { userId: parsed.uid, returnTo: safeReturnTo(parsed.ret) }
  } catch {
    return null
  }
}

export function verifyOAuthState(state: string | null): number | null {
  return readOAuthState(state)?.userId ?? null
}

/** Best-effort absolute origin of the incoming request, for building redirect URIs. */
export async function requestOrigin(): Promise<string> {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host')
  if (!host) return process.env.APP_URL ?? 'http://localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https')
  return `${proto}://${host}`
}

/** Ensures the stored redirect URI points at this app, not the legacy Express server. */
export async function effectiveRedirectUri(fallback: string): Promise<string> {
  const origin = await requestOrigin()
  return origin ? `${origin}/api/auth/google/callback` : fallback
}

/**
 * The signed-in hospital user, or null.
 *
 * Returns null for a platform (super-admin) session on purpose. A platform
 * session has a namespaced negative `userId` that matches no
 * `authentication` row, but callers here use the id to key Google Docs tokens -
 * and an operator connecting their own Google account must not be stored under,
 * or read as, a hospital user's identity. Returning null makes every caller
 * answer 401.
 */
export async function currentUserId(): Promise<number | null> {
  const session = await getSession()
  if (!session) return null
  if (platformAdminId(session.userId) !== null) return null
  return session.userId
}
