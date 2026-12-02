import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import {
  addPlatformReply,
  getTicketAny,
  isTicketStatus,
} from '@/lib/support'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

async function ticketId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

/** `GET /api/saas-admin/support/tickets/[id]` — ticket + thread + hospital. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access
  const id = await ticketId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid ticket id' }, { status: 400 })
  }
  try {
    const data = await getTicketAny(id)
    if (!data) {
      return NextResponse.json({ success: false, message: 'Ticket not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, data })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Ticket read failed',
    })
    return NextResponse.json({ success: false, message: 'Ticket read failed' }, { status: 500 })
  }
}

/** `POST /api/saas-admin/support/tickets/[id]/reply` — platform reply (+ optional status). */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access
  const id = await ticketId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid ticket id' }, { status: 400 })
  }
  try {
    const body = (await request.json()) as Record<string, unknown>
    const text = typeof body.body === 'string' ? body.body : ''
    const status = isTicketStatus(body.status) ? body.status : undefined
    if (!text.trim()) {
      return NextResponse.json({ success: false, message: 'Message is required' }, { status: 400 })
    }
    const ok = await addPlatformReply({
      ticketId: id,
      adminName: access.admin.username,
      body: text,
      status,
    })
    if (!ok) {
      return NextResponse.json({ success: false, message: 'Ticket not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, message: 'Reply sent' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Reply failed',
    })
    return NextResponse.json({ success: false, message: 'Reply failed' }, { status: 500 })
  }
}
