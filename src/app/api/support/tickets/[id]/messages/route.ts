import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { addHospitalMessage, hospitalAuthorName } from '@/lib/support'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

/** `POST /api/support/tickets/[id]/messages` — hospital follow-up (reopens resolved). */
export async function POST(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params
  const ticketId = Number(id)
  if (!Number.isInteger(ticketId)) {
    return NextResponse.json({ success: false, message: 'Invalid ticket id' }, { status: 400 })
  }
  try {
    const body = (await request.json()) as Record<string, unknown>
    const text = typeof body.body === 'string' ? body.body : ''
    if (!text.trim()) {
      return NextResponse.json({ success: false, message: 'Message is required' }, { status: 400 })
    }
    const authorName = await hospitalAuthorName(session.userId, session.userName ?? 'Hospital user')
    const ok = await addHospitalMessage({
      ticketId,
      hospitalId: session.hospitalId,
      authorName,
      body: text,
    })
    if (!ok) {
      return NextResponse.json({ success: false, message: 'Ticket not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, message: 'Message sent' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Message send failed',
    })
    return NextResponse.json({ success: false, message: 'Message send failed' }, { status: 500 })
  }
}
