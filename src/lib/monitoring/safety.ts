import 'server-only'

/**
 * Read-only safety layer (§21 of the master prompt).
 *
 * Technical enforcement, not just prompt instructions: every raw SQL statement
 * the monitoring collector issues passes through `assertReadOnly` before it
 * reaches Postgres. The monitoring data layer itself writes via Prisma to the
 * `monitoring_*` tables only — those are ORM calls, never raw SQL, so this
 * guard does not interfere with them.
 */

export const READONLY_FORBIDDEN = [
  'INSERT',
  'UPDATE',
  'DELETE',
  'DROP',
  'ALTER',
  'TRUNCATE',
  'CREATE',
  'GRANT',
  'REVOKE',
  'VACUUM',
  'REINDEX',
  'KILL',
  'TERMINATE',
] as const

export class ReadOnlyViolation extends Error {
  readonly keyword: string
  constructor(keyword: string) {
    super(`Monitoring SQL rejected: "${keyword}" is not a read-only operation`)
    this.name = 'ReadOnlyViolation'
    this.keyword = keyword
  }
}

const FORBIDDEN_RE = new RegExp(`\\b(${READONLY_FORBIDDEN.join('|')})\\b`, 'i')

/** Strip single-quoted literals so data can never trigger (or dodge) the check. */
function stripLiterals(sql: string): string {
  return sql.replace(/'([^'\\]|\\.)*'/g, "''").replace(/"([^"\\]|\\.)*"/g, '""')
}

export function assertReadOnly(sql: string): void {
  const match = FORBIDDEN_RE.exec(stripLiterals(sql))
  if (match) throw new ReadOnlyViolation(match[1].toUpperCase())
}
