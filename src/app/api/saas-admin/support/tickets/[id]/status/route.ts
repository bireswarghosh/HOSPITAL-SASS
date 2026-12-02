import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { isTicketStatus, setTicketStatus } from '@/lib/support'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

/** `POST /api/saas-admin/support/tickets/[id]/status` — operator status change. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access
  const { id } = await params
  const ticketId = Number(id)
  if (!Number.isInteger(ticketId)) {
    return NextResponse.json({ success: false, message: 'Invalid ticket id' }, { status: 400 })
  }
  try {
    const body = (await request.json()) as Record<string, unknown>
    if (!isTicketStatus(body.status)) {
      return NextResponse.json({ success: false, message: 'Invalid status' }, { status: 400 })
    }
    const ok = await setTicketStatus(ticketId, body.status)
    if (!ok) {
      return NextResponse.json({ success: false, message: 'Ticket not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, message: `Ticket marked as ${body.status}` })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Status change failed',
    })
    return NextResponse.json({ success: false, message: 'Status change failed' }, { status: 500 })
  }
}
