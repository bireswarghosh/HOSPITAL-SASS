import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { logApiError } from '@/lib/api-log'
import { logSaasAction } from '@/lib/saas-log'
import { getMonitoringSettings, updateMonitoringSettings } from '@/lib/monitoring/settings'

/**
 * `GET /api/saas-admin/monitoring/settings`
 *
 * Read the monitoring configuration (Level-4 settings, never secrets).
 */
export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access

  try {
    const data = await getMonitoringSettings()
    return NextResponse.json({ success: true, data })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Settings read failed',
    })
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Settings read failed' },
      { status: 500 }
    )
  }
}

/**
 * `POST /api/saas-admin/monitoring/settings`
 *
 * Update monitoring thresholds/intervals. Write-role required; every change is
 * audited. Numbers are validated, unknown keys ignored.
 */
export async function POST(request: NextRequest) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 400,
      message: 'Invalid JSON body',
    })
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  try {
    const data = await updateMonitoringSettings(body, access.admin.id)
    await logSaasAction({
      admin: access.admin,
      action: 'monitoring.settings.update',
      page: '/saas-admin/monitoring',
      details: 'Updated monitoring settings',
      request,
    })
    return NextResponse.json({ success: true, data, message: 'Settings updated' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Settings update failed',
    })
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Settings update failed' },
      { status: 500 }
    )
  }
}