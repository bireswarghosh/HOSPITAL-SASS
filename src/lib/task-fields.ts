import { prisma } from './prisma'
import { isValidPriority, isValidStatus } from './task-constants'
import type { TaskPriority, TaskStatus } from './task-constants'

export type { TaskPriority, TaskStatus } from './task-constants'
export { TASK_PRIORITIES, TASK_STATUSES, isOpenStatus } from './task-constants'

/**
 * Shared validation for the hospital Taskboard (/task).
 *
 * Status/priority values mirror the legacy Vite Taskboard's dropdowns so the
 * ported screen speaks the same language: not-started, pending, on-hold,
 * in-progress, completed × low, medium, high, urgent.
 */

export type SanitizedTask = {
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  startDate: string | null
  dueDate: string | null
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function cleanDate(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null
  const s = String(v).trim().slice(0, 10)
  if (!DATE_RE.test(s)) return null
  const d = new Date(`${s}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? null : s
}

/**
 * Validates the writable fields. Returns the error message to show (400) or
 * the cleaned values. `partial` allows PATCH to send a subset; unspecified
 * keys come back as undefined so Prisma leaves them untouched.
 */
export function sanitizeTask(
  body: unknown,
  partial = false
): { ok: true; fields: Partial<SanitizedTask> & { title?: string } } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>
  const has = (k: string) => Object.prototype.hasOwnProperty.call(b, k)

  if (!partial || has('title')) {
    const title = typeof b.title === 'string' ? b.title.trim().slice(0, 200) : ''
    if (!title) return { ok: false, error: 'Task title is required' }
    if (!partial) {
      return sanitizeRest(b, has, { title })
    }
    const rest = sanitizeRest(b, has, {})
    if (!rest.ok) return rest
    return { ok: true, fields: { title, ...rest.fields } }
  }
  return sanitizeRest(b, has, {})
}

function sanitizeRest(
  b: Record<string, unknown>,
  has: (k: string) => boolean,
  base: Record<string, unknown>
): { ok: true; fields: Partial<SanitizedTask> } | { ok: false; error: string } {
  const fields: Partial<SanitizedTask> = { ...(base as Partial<SanitizedTask>) }

  if (has('description')) {
    const d = b.description
    fields.description = d === null || d === undefined || String(d).trim() === '' ? null : String(d).trim().slice(0, 2000)
  }
  if (has('status')) {
    if (!isValidStatus(b.status)) return { ok: false, error: 'Invalid status' }
    fields.status = b.status
  }
  if (has('priority')) {
    if (!isValidPriority(b.priority)) return { ok: false, error: 'Invalid priority' }
    fields.priority = b.priority
  }
  if (has('startDate')) {
    const d = cleanDate(b.startDate)
    if (b.startDate !== null && b.startDate !== '' && b.startDate !== undefined && !d) {
      return { ok: false, error: 'Start date must be YYYY-MM-DD' }
    }
    fields.startDate = d
  }
  if (has('dueDate')) {
    const d = cleanDate(b.dueDate)
    if (b.dueDate !== null && b.dueDate !== '' && b.dueDate !== undefined && !d) {
      return { ok: false, error: 'Due date must be YYYY-MM-DD' }
    }
    fields.dueDate = d
  }
  return { ok: true, fields }
}

/** Active team member of this hospital, or null. Used to validate assignees. */
export async function teamMember(
  userId: number,
  hospitalId: number
): Promise<{ id: number; name: string } | null> {
  const rows = await prisma.$queryRawUnsafe<{ id: number; name: string | null; display: string | null }[]>(
    `SELECT a."UserId" AS id, a."UserName" AS name, a."display_name" AS display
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
  return { id: row.id, name: row.display?.trim() || row.name || `User ${row.id}` }
}
