import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { logApiError } from '@/lib/api-log'
import { getIncident } from '@/lib/monitoring/queries'

/**
 * `GET /api/saas-admin/monitoring/incidents/[id]`
 *
 * Read-only: full incident detail including the SSTORED structured diagnosis.
 */
type Ctx = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const incidentId = Number(id)
  if (!Number.isInteger(incidentId)) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 400,
      message: 'Invalid incident id',
    })
    return NextResponse.json({ success: false, message: 'Invalid incident id' }, { status: 400 })
  }

  try {
    const data = await getIncident(incidentId)
    if (!data) {
      await logApiError({
        method: request.method,
        path: request.nextUrl.pathname,
        status: 404,
        message: 'Incident not found',
      })
      return NextResponse.json({ success: false, message: 'Incident not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, data })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Incident read failed',
    })
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Incident read failed' },
      { status: 500 }
    )
  }
}