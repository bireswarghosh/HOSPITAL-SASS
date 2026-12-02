/**
 * Taskboard status/priority vocab, shared by the /task page (client) and the
 * task APIs (server). Kept in an import-free module so the client bundle
 * never pulls in Prisma through `@/lib/task-fields`.
 */

export const TASK_STATUSES = ['not-started', 'pending', 'on-hold', 'in-progress', 'completed'] as const
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const

export type TaskStatus = (typeof TASK_STATUSES)[number]
export type TaskPriority = (typeof TASK_PRIORITIES)[number]

/** Open work: everything that is not completed. Powers the Pending tab. */
export function isOpenStatus(status: string | null | undefined): boolean {
  return (status ?? '') !== 'completed'
}

export function isValidStatus(v: unknown): v is TaskStatus {
  return typeof v === 'string' && (TASK_STATUSES as readonly string[]).includes(v)
}

export function isValidPriority(v: unknown): v is TaskPriority {
  return typeof v === 'string' && (TASK_PRIORITIES as readonly string[]).includes(v)
}
