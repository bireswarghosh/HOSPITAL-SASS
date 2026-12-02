import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { logApiError } from '@/lib/api-log'
import { getDashboardData } from '@/lib/monitoring/queries'

/**
 * `GET /api/saas-admin/monitoring/dashboard`
 *
 * Read-only: the full dashboard read model (database status, per-hospital
 * grid, open incident summaries, collector health).
 */
export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access

  try {
    const data = await getDashboardData()
    return NextResponse.json({ success: true, data })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Dashboard read failed',
    })
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Dashboard read failed' },
      { status: 500 }
    )
  }
}