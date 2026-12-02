import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { getTicketForHospital } from '@/lib/support'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

async function ticketId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

/** `GET /api/support/tickets/[id]` — one of this hospital's tickets + thread. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await ticketId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid ticket id' }, { status: 400 })
  }
  try {
    const data = await getTicketForHospital(id, session.hospitalId)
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
