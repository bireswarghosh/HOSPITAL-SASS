import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { logApiError } from '@/lib/api-log'
import { logSaasAction } from '@/lib/saas-log'
import { runCollectionCycle } from '@/lib/monitoring/collector'

/**
 * `POST /api/saas-admin/monitoring/collect`
 *
 * Trigger a collection cycle by hand ("run now"). Read-only against tenant and
 * platform tables — the cycle only ever writes to the `monitoring_*` tables.
 */
export async function POST(request: NextRequest) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  try {
    const result = await runCollectionCycle({ trigger: 'manual' })
    await logSaasAction({
      admin: access.admin,
      action: 'monitoring.collect',
      page: '/saas-admin/monitoring',
      details: `Manual collection ${result.cycleId}: ${result.result} (${result.snapshots} snapshots, ${result.incidentsCreated} new, ${result.incidentsUpdated} updated)`,
      request,
    })
    return NextResponse.json({ success: true, data: result, message: `Collection finished: ${result.result}` })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Collection failed',
    })
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Collection failed' },
      { status: 500 }
    )
  }
}