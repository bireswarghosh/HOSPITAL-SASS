import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { listAllTickets } from '@/lib/support'
import { logApiError } from '@/lib/api-log'

/** `GET /api/saas-admin/support/tickets?status=` — every hospital's queue. */
export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access
  try {
    const status = new URL(request.url).searchParams.get('status') ?? undefined
    const data = await listAllTickets({ status: status ?? undefined })
    return NextResponse.json({ success: true, data })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Support queue read failed',
    })
    return NextResponse.json({ success: false, message: 'Support queue read failed' }, { status: 500 })
  }
}
