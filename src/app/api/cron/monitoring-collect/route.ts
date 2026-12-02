import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { env } from '@/lib/env'
import { logApiError } from '@/lib/api-log'
import { runCollectionCycle } from '@/lib/monitoring/collector'

/**
 * `GET|POST /api/cron/monitoring-collect`
 *
 * Scheduled entry point for the read-only collection cycle. It is deliberately
 * NOT registered in `vercel.json` any more: monitoring is manual-only by
 * default (super-admin "Run collection" button → `POST
 * /api/saas-admin/monitoring/collect`). The route is kept so an external
 * scheduler can still call it with `Authorization: Bearer <CRON_SECRET>`.
 *
 * Security model:
 *  - No user session is required (a scheduler has none). The request is
 *    instead authenticated with the shared `CRON_SECRET` (Bearer). When
 *    `CRON_SECRET` is unset the route refuses to run (503) — it never operates
 *    unauthenticated.
 *  - The secret is compared in constant time.
 *  - The collector is read-only against tenant/platform tables; it only writes
 *    to the `monitoring_*` tables. `monitoring_execution_log` (trigger `cron`)
 *    is the audit record — the §44 "scheduler status" surface changes from
 *    `manual` to `cron` as soon as the first scheduled run lands.
 *  - There is no `saas_activity_log` row here because there is no admin
 *    session; the cycle audit log is authoritative.
 */
function authMatches(request: NextRequest): boolean {
  const secret = env.cronSecret
  if (!secret) return false

  const header = request.headers.get('authorization') ?? ''
  const expected = `Bearer ${secret}`

  const a = Buffer.from(header)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

async function handle(request: NextRequest) {
  if (!env.cronSecret) {
    return NextResponse.json(
      { success: false, message: 'Cron not configured: CRON_SECRET is not set' },
      { status: 503 }
    )
  }
  if (!authMatches(request)) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await runCollectionCycle({ trigger: 'cron' })
    return NextResponse.json({ success: true, data: result, message: `Scheduled collection finished: ${result.result}` })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Scheduled collection failed',
    })
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Scheduled collection failed' },
      { status: 500 }
    )
  }
}

export function GET(request: NextRequest) {
  return handle(request)
}

export function POST(request: NextRequest) {
  return handle(request)
}