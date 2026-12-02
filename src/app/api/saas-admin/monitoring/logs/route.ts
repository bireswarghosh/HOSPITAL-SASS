import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { logApiError } from '@/lib/api-log'
import { getExecutionLogs } from '@/lib/monitoring/queries'

/**
 * `GET /api/saas-admin/monitoring/logs`
 *
 * Read-only: recent collection-cycle audit rows (the Monitoring System Health
 * panel).
 */
export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access

  try {
    const data = await getExecutionLogs({ limit: 30 })
    return NextResponse.json({ success: true, data })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Log read failed',
    })
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Log read failed' },
      { status: 500 }
    )
  }
}