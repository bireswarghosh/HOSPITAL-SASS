import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import {
  createTicket,
  getSupportConfig,
  hospitalAuthorName,
  isTicketCategory,
  isTicketPriority,
  listHospitalTickets,
} from '@/lib/support'
import { logApiError } from '@/lib/api-log'

/** `GET /api/support/tickets` — this hospital's tickets + open count. */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const data = await listHospitalTickets(session.hospitalId)
    return NextResponse.json({ success: true, data })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/support/tickets',
      status: 500,
      message: e instanceof Error ? e.message : 'Ticket list failed',
    })
    return NextResponse.json({ success: false, message: 'Ticket list failed' }, { status: 500 })
  }
}

/** `POST /api/support/tickets` — open a ticket with its first message. */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const config = await getSupportConfig()
    if (!config.tickets_enabled) {
      return NextResponse.json(
        { success: false, message: 'Support tickets are currently disabled by the platform team' },
        { status: 403 }
      )
    }
    const body = (await request.json()) as Record<string, unknown>
    const subject = typeof body.subject === 'string' ? body.subject : ''
    const message = typeof body.message === 'string' ? body.message : ''
    const category = isTicketCategory(body.category) ? body.category : 'general'
    const priority = isTicketPriority(body.priority) ? body.priority : 'normal'
    if (!subject.trim() || !message.trim()) {
      return NextResponse.json(
        { success: false, message: 'Subject and message are required' },
        { status: 400 }
      )
    }
    const authorName = await hospitalAuthorName(session.userId, session.userName ?? 'Hospital user')
    const ticket = await createTicket({
      hospitalId: session.hospitalId,
      userId: session.userId,
      authorName,
      subject,
      category,
      priority,
      message,
    })
    return NextResponse.json({ success: true, data: ticket, message: 'Ticket raised' })
  } catch (e) {
    await logApiError({
      method: 'POST',
      path: '/api/support/tickets',
      status: 500,
      message: e instanceof Error ? e.message : 'Ticket create failed',
    })
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Ticket create failed' },
      { status: 500 }
    )
  }
}
