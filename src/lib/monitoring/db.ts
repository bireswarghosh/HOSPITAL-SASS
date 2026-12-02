import 'server-only'

import { createHash } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { assertReadOnly } from './safety'

/**
 * SELECT-only telemetry reads. No write to any table occurs here, and the
 * queries never touch patient/business views beyond a grouped COUNT(*) over
 * the existing `activity_log` (see the read-only safety layer in SECURITY.md).
 *
 * Database-wide values come from PostgreSQL cumulative counters; the collector
 * differences them between cycles to obtain rates.
 */

export type DbCounters = {
  commits: number
  rollbacks: number
  deadlocks: number
  temp_files: number
  numbackends: number
}

export type TenantActivityRow = { hospital_id: number; count: number }

export type QueryObservation = {
  query_hash: string
  query_summary: string
  calls: number
  avg_ms: number
  max_ms: number
  p95_ms: number
}

export async function readDbCounters(): Promise<DbCounters> {
  const sql = `SELECT xact_commit::bigint AS commits, xact_rollback::bigint AS rollbacks,
            deadlocks::bigint AS deadlocks, temp_files::bigint AS temp_files,
            numbackends::bigint AS numbackends
       FROM pg_stat_database WHERE datname = current_database()`
  assertReadOnly(sql)
  const rows = await prisma.$queryRawUnsafe<DbCounters[]>(sql)
  const r = rows[0]
  return {
    commits: Number(r?.commits ?? 0),
    rollbacks: Number(r?.rollbacks ?? 0),
    deadlocks: Number(r?.deadlocks ?? 0),
    temp_files: Number(r?.temp_files ?? 0),
    numbackends: Number(r?.numbackends ?? 0),
  }
}

export async function readActiveQueries(): Promise<number> {
  const sql = `SELECT count(*)::int AS c FROM pg_stat_activity
      WHERE datname = current_database() AND state = 'active' AND pid <> pg_backend_pid()`
  assertReadOnly(sql)
  const rows = await prisma.$queryRawUnsafe<{ c: number }[]>(sql)
  return rows[0]?.c ?? 0
}

/** Per-tenant activity count in the trailing window, one grouped COUNT over
 * the existing activity_log. Aggregates only — never row contents. */
export async function readTenantActivity(minutes: number): Promise<TenantActivityRow[]> {
  const sql = `SELECT hospital_id, COUNT(*)::int AS count
       FROM activity_log
      WHERE "createdAt" >= now() - ($1::int * interval '1 minute')
        AND hospital_id IS NOT NULL
      GROUP BY hospital_id`
  assertReadOnly(sql)
  return prisma.$queryRawUnsafe<TenantActivityRow[]>(sql, minutes)
}

/** Per-tenant failure signal: login/timeout/error actions in the window. */
export async function readTenantErrors(minutes: number): Promise<TenantActivityRow[]> {
  const sql = `SELECT hospital_id, COUNT(*)::int AS count
       FROM activity_log
      WHERE "createdAt" >= now() - ($1::int * interval '1 minute')
        AND hospital_id IS NOT NULL
        AND action ILIKE '%fail%'
      GROUP BY hospital_id`
  assertReadOnly(sql)
  return prisma.$queryRawUnsafe<TenantActivityRow[]>(sql, minutes)
}

/** Per-tenant action mix (aggregate COUNT by action label, no row contents). */
export async function readTenantActionBreakdown(
  hospitalId: number,
  minutes: number
): Promise<{ action: string; count: number }[]> {
  const sql = `SELECT action, COUNT(*)::int AS count
       FROM activity_log
      WHERE "createdAt" >= now() - ($1::int * interval '1 minute')
        AND hospital_id = $2::int
      GROUP BY action
      ORDER BY count DESC
      LIMIT 8`
  assertReadOnly(sql)
  return prisma.$queryRawUnsafe<{ action: string; count: number }[]>(sql, minutes, hospitalId)
}

export function queryHash(sql: string): string {
  return createHash('sha256').update(sql).digest('hex')
}

/** Replace literals and collapse whitespace so stored text carries no data. */
export function sanitizeQueryText(sql: string): string {
  return sql
    .replace(/'[^']*'|"[^"]*"/g, ' ? ')
    .replace(/\b\d+(?:\.\d+)?\b/g, ' ? ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Predicate without reading the extension's functions (works pre-provision). */
export async function statStatementsAvailable(): Promise<boolean> {
  const sql = `SELECT 1 AS c FROM pg_extension WHERE extname = 'pg_stat_statements'`
  assertReadOnly(sql)
  const rows = await prisma.$queryRawUnsafe<{ c: number }[]>(sql)
  return rows.length > 0
}

/**
 * Top queries by total time from pg_stat_statements. Returns [] when the
 * extension is not provisioned (feature disabled, never an error state for the
 * rest of the system). Values are crawls of PG18 metrics columns, sanitized.
 */
export async function readTopQueries(limit = 10): Promise<QueryObservation[]> {
  if (!(await statStatementsAvailable())) return []
  const sql = `SELECT query AS sql, calls::int AS calls,
            mean_exec_time AS mean_ms, max_exec_time AS max_ms,
            stddev_exec_time AS stddev_ms
       FROM pg_stat_statements
      WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
      ORDER BY (mean_exec_time * calls) DESC
      LIMIT $1::int`
  assertReadOnly(sql)
  const rows = await prisma.$queryRawUnsafe<{
    sql: string
    calls: number
    mean_ms: number
    max_ms: number
    stddev_ms: number
  }[]>(sql, limit)
  return rows.map((r) => {
    const clean = sanitizeQueryText(r.sql)
    const summary = clean.length > 90 ? `${clean.slice(0, 90)}…` : clean
    // pg_stat_statements has no exact p95; approximate with the normal model.
    const p95 = r.mean_ms + 1.645 * (r.stddev_ms || 0)
    return {
      query_hash: queryHash(clean),
      query_summary: summary || '(unknown query)',
      calls: Number(r.calls ?? 0),
      avg_ms: Number((r.mean_ms ?? 0).toFixed(2)),
      max_ms: Number((r.max_ms ?? 0).toFixed(2)),
      p95_ms: Number(p95.toFixed(2)),
    }
  })
}