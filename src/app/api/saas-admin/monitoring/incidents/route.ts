import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { logApiError } from '@/lib/api-log'
import { listIncidents } from '@/lib/monitoring/queries'

/**
 * `GET /api/saas-admin/monitoring/incidents`
 *
 * Read-only. Optional `status` and `hospitalId` query filters.
 */
export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access

  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status') ?? undefined
  const hospitalIdRaw = searchParams.get('hospitalId')
  const hospitalId = hospitalIdRaw === null || hospitalIdRaw === '' ? undefined : Number(hospitalIdRaw)
  if (hospitalId !== undefined && !Number.isInteger(hospitalId)) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 400,
      message: 'Invalid hospitalId',
    })
    return NextResponse.json({ success: false, message: 'Invalid hospitalId' }, { status: 400 })
  }

  try {
    const data = await listIncidents({ status, hospitalId, limit: 100 })
    return NextResponse.json({ success: true, data })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Incident list failed',
    })
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Incident list failed' },
      { status: 500 }
    )
  }
}