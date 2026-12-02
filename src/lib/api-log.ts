import 'server-only'

import { prisma } from '@/lib/prisma'

/**
 * API error log — the data behind the monitoring panel's "API error log" and
 * the measured `api_status` (which used to be permanently `unknown`).
 *
 * Two writers, both best-effort and both silent on failure (logging must never
 * break the request it observes):
 *
 * 1. `src/instrumentation.ts` → `onRequestError` captures every unhandled 500
 *    across ALL routes with zero per-route changes.
 * 2. This module's `logApiError()` for route-level context (opt-in per route;
 *    the monitoring + cron routes are wired).
 *
 * Auth denials (401/403) are deliberately NOT logged — they are access
 * control working, not API issues, and scanners would flood the table.
 * Error-only logging keeps the volume negligible.
 */

const MAX_PATH = 300
const MAX_MESSAGE = 500

/** Shape a request path: drop the query, replace id-like segments. */
export function shapeApiPath(raw: string): string {
  const noQuery = raw.split('?')[0].split('#')[0]
  const shaped = noQuery
    .split('/')
    .map((seg) => {
      if (seg === '') return ''
      if (/^\d+$/.test(seg)) return ':param' // numeric ids
      if (/^\d{2}-\d{2}$/.test(seg)) return ':param' // CaseId/ReceiptId suffix (NNNNNN/YY-YY splits on /)
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg)) return ':param' // uuids
      if (seg.length >= 7 && /^[\d\s()+.-]+$/.test(seg)) return ':param' // phone-like runs
      if (/^M-\d+$/i.test(seg)) return ':receipt' // M-<id> receipt numbers
      if (/^S-\d+$/i.test(seg)) return ':reg' // S-<vno> registration numbers
      return seg
    })
    .join('/')
  return shaped.length > MAX_PATH ? shaped.slice(0, MAX_PATH) : shaped
}

/** Redact literals from a free-text message so no data lands in the log. */
export function redactMessage(raw: string): string {
  const clean = raw
    .replace(/'[^']*'|"[^"]*"/g, ' ? ')
    .replace(/\b\d+(?:\.\d+)?\b/g, ' ? ')
    .replace(/\s+/g, ' ')
    .trim()
  return clean.length > MAX_MESSAGE ? clean.slice(0, MAX_MESSAGE) : clean
}

export function apiFingerprint(method: string, shapedPath: string, status: number): string {
  return `${method.toUpperCase()}|${shapedPath}|${status}`
}

export async function logApiError(input: {
  method: string
  path: string
  status: number
  message?: string
  hospitalId?: number | null
}): Promise<null> {
  try {
    if (input.status < 400) return null
    if (input.path.startsWith('/_next')) return null
    const shaped = shapeApiPath(input.path)
    await prisma.monitoring_api_log.create({
      data: {
        method: input.method.toUpperCase(),
        path: shaped,
        status: input.status,
        kind: input.status >= 500 ? 'server-error' : 'client-error',
        message: redactMessage(input.message ?? ''),
        fingerprint: apiFingerprint(input.method, shaped, input.status),
        hospital_id: input.hospitalId ?? null,
      },
    })
  } catch {
    // Logging is best-effort by contract — never break the observed request.
  }
  return null
}

export async function countApiErrors(windowMin: number): Promise<{ errors5xx: number; errors4xx: number }> {
  const since = new Date(Date.now() - windowMin * 60_000)
  const [errors5xx, errors4xx] = await Promise.all([
    prisma.monitoring_api_log.count({ where: { occurred_at: { gte: since }, status: { gte: 500 } } }),
    prisma.monitoring_api_log.count({
      where: { occurred_at: { gte: since }, status: { gte: 400, lt: 500 } },
    }),
  ])
  return { errors5xx, errors4xx }
}

export type ApiErrorGroup = {
  fingerprint: string
  method: string
  path: string
  status: number
  count: number
  lastSeen: Date
  sample: string
}

/** Top error fingerprints in the trailing window, with one sample message each. */
export async function listApiErrorGroups(hours = 24, limit = 10): Promise<ApiErrorGroup[]> {
  const since = new Date(Date.now() - hours * 3_600_000)
  const groups = await prisma.monitoring_api_log.groupBy({
    by: ['fingerprint', 'method', 'path', 'status'],
    where: { occurred_at: { gte: since } },
    _count: { fingerprint: true },
    _max: { occurred_at: true },
    orderBy: { _count: { fingerprint: 'desc' } },
    take: limit,
  })
  const out: ApiErrorGroup[] = []
  for (const g of groups) {
    const sample = await prisma.monitoring_api_log.findFirst({
      where: { fingerprint: g.fingerprint },
      orderBy: { occurred_at: 'desc' },
      select: { message: true },
    })
    out.push({
      fingerprint: g.fingerprint,
      method: g.method,
      path: g.path,
      status: g.status,
      count: g._count.fingerprint,
      lastSeen: g._max.occurred_at ?? since,
      sample: sample?.message ?? '',
    })
  }
  return out
}
