import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { logApiError } from '@/lib/api-log'
import { logSaasAction } from '@/lib/saas-log'
import { isIncidentStatus, setIncidentStatus } from '@/lib/monitoring/incidents'

/**
 * `POST /api/saas-admin/monitoring/incidents/[id]/status`
 *
 * Operator transition of an incident's lifecycle. The collector never
 * resolves/reopens; only a platform operator may. ROLE-scoped: requires an
 * operator with write access. This is a SSTORAGE-level state change, so it is
 * deliberately NOT allowed to mutate any target system.
 */
type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const incidentId = Number(id)
  if (!Number.isInteger(incidentId)) {
    return NextResponse.json({ success: false, message: 'Invalid incident id' }, { status: 400 })
  }

  let body: { status?: string; notes?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  if (typeof body.status !== 'string' || !isIncidentStatus(body.status)) {
    return NextResponse.json({ success: false, message: 'Invalid target status' }, { status: 400 })
  }
  const notes = typeof body.notes === 'string' ? body.notes.slice(0, 1000) : undefined

  try {
    const ok = await setIncidentStatus(incidentId, body.status, { by: access.admin.username, notes })
    if (!ok) return NextResponse.json({ success: false, message: 'Incident not found' }, { status: 404 })
    await logSaasAction({
      admin: access.admin,
      action: `monitoring.incident.${body.status}`,
      page: `/saas-admin/monitoring/incidents/${incidentId}`,
      details: `Marked incident #${incidentId} as "${body.status}"`,
      request,
    })
    return NextResponse.json({ success: true, message: `Incident marked as ${body.status}` })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Status change failed',
    })
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Status change failed' },
      { status: 500 }
    )
  }
}