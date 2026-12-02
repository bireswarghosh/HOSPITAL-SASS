import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { getSupportConfig, updateSupportConfig } from '@/lib/support'
import { logApiError } from '@/lib/api-log'

/** `GET /api/saas-admin/support/config` — platform contact details (incl. empties). */
export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access
  try {
    const data = await getSupportConfig()
    return NextResponse.json({ success: true, data })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Support config read failed',
    })
    return NextResponse.json({ success: false, message: 'Support config read failed' }, { status: 500 })
  }
}

/** `POST /api/saas-admin/support/config` — update contact details (write role). */
export async function POST(request: NextRequest) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access
  try {
    const body = (await request.json()) as Record<string, unknown>
    const data = await updateSupportConfig(body, access.admin.id)
    return NextResponse.json({ success: true, data, message: 'Support contact updated' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Support config update failed',
    })
    return NextResponse.json({ success: false, message: 'Support config update failed' }, { status: 500 })
  }
}
