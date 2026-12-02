import { prisma } from './prisma'

/**
 * Shared helpers for the hospital staff chat (/chat).
 */

export const CHAT_BODY_MAX = 2000
export const CHAT_PAGE_SIZE = 50

export type ChatPeer = {
  id: number
  name: string
  role: string
  isAdmin: boolean
  hasAvatar: boolean
}

function prettyRole(role: string | null): string {
  const r = (role ?? '').trim()
  if (!r) return 'Staff'
  // hospital_admin -> Hospital Admin, sub_admin -> Sub Admin, ...
  return r
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

/**
 * An active member of this hospital (sender, receiver or picker entry), or
 * null. Name prefers the self-service display name, then the login name.
 */
export async function chatPeer(userId: number, hospitalId: number): Promise<ChatPeer | null> {
  const rows = await prisma.$queryRawUnsafe<
    { id: number; name: string | null; display: string | null; role: string | null; admin: number | null; avatar: string | null }[]
  >(
    `SELECT a."UserId" AS id, a."UserName" AS name, a."display_name" AS display,
            hu.role AS role, a."Admin" AS admin, a."avatar_path" AS avatar
       FROM authentication a
       JOIN hospital_user hu ON hu.user_id = a."UserId"
      WHERE hu.hospital_id = $1::integer AND hu.is_active = true
        AND (a."Active" = 'Y' OR a."Active" IS NULL)
        AND a."UserId" = $2::integer
      LIMIT 1`,
    hospitalId,
    userId
  )
  const row = rows[0]
  if (!row) return null
  return {
    id: row.id,
    name: row.display?.trim() || row.name || `User ${row.id}`,
    role: prettyRole(row.role),
    isAdmin: row.admin === 1 || row.admin === 2,
    hasAvatar: Boolean(row.avatar),
  }
}

/** All active members of this hospital except the caller, for the directory. */
export async function chatDirectory(hospitalId: number, excludeUserId: number): Promise<ChatPeer[]> {
  const rows = await prisma.$queryRawUnsafe<
    { id: number; name: string | null; display: string | null; role: string | null; admin: number | null; avatar: string | null }[]
  >(
    `SELECT a."UserId" AS id, a."UserName" AS name, a."display_name" AS display,
            hu.role AS role, a."Admin" AS admin, a."avatar_path" AS avatar
       FROM authentication a
       JOIN hospital_user hu ON hu.user_id = a."UserId"
      WHERE hu.hospital_id = $1::integer AND hu.is_active = true
        AND (a."Active" = 'Y' OR a."Active" IS NULL)
        AND a."UserId" <> $2::integer
      ORDER BY COALESCE(NULLIF(TRIM(a."display_name"), ''), a."UserName") ASC`,
    hospitalId,
    excludeUserId
  )
  return rows.map((row) => ({
    id: row.id,
    name: row.display?.trim() || row.name || `User ${row.id}`,
    role: prettyRole(row.role),
    isAdmin: row.admin === 1 || row.admin === 2,
    hasAvatar: Boolean(row.avatar),
  }))
}

export function sanitizeChatBody(body: unknown): { ok: true; text: string } | { ok: false; error: string } {
  const text = typeof body === 'string' ? body.trim() : ''
  if (!text) return { ok: false, error: 'Message is empty' }
  if (text.length > CHAT_BODY_MAX) return { ok: false, error: `Message must be under ${CHAT_BODY_MAX} characters` }
  return { ok: true, text: text.slice(0, CHAT_BODY_MAX) }
}
