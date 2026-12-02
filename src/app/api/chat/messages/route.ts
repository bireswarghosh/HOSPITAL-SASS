import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { CHAT_PAGE_SIZE, chatPeer, sanitizeChatBody } from '@/lib/chat-fields'

export const dynamic = 'force-dynamic'

type MessageRow = {
  id: number
  from_me: boolean
  body: string
  at: string
  read: boolean
}

/**
 * `GET /api/chat/messages?with=<userId>` - 1:1 history with a teammate, newest
 * page first requested oldest-first for display. `before=<id>` pages further
 * back for the "load older" affordance; both sides must belong to the
 * caller's hospital.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const sp = request.nextUrl.searchParams
  const peerId = Number(sp.get('with'))
  const before = Number(sp.get('before'))
  const limit = Math.min(CHAT_PAGE_SIZE, Math.max(1, Number(sp.get('limit')) || CHAT_PAGE_SIZE))
  if (!Number.isInteger(peerId) || peerId <= 0) {
    return NextResponse.json({ success: false, error: 'Invalid peer' }, { status: 400 })
  }
  if (peerId === session.userId) {
    return NextResponse.json({ success: false, error: 'You cannot message yourself' }, { status: 400 })
  }

  try {
    const peer = await chatPeer(peerId, session.hospitalId)
    if (!peer) {
      return NextResponse.json(
        { success: false, error: 'That person is not an active member of this hospital' },
        { status: 403 }
      )
    }

    const conds = [
      `hospital_id = $1::integer`,
      `((sender_id = $2::integer AND receiver_id = $3::integer) OR (sender_id = $3::integer AND receiver_id = $2::integer))`,
    ]
    const params: unknown[] = [session.hospitalId, session.userId, peerId]
    if (Number.isInteger(before) && before > 0) {
      params.push(before)
      conds.push(`id < $${params.length}::integer`)
    }
    params.push(limit + 1)
    const rows = await prisma.$queryRawUnsafe<MessageRow[]>(
      `SELECT id, (sender_id = $2::integer) AS from_me, body,
              created_at::text AS at, (read_at IS NOT NULL) AS read
         FROM hospital_chat_message
        WHERE ${conds.join(' AND ')}
        ORDER BY id DESC
        LIMIT $${params.length}::integer`,
      ...params
    )
    const hasMore = rows.length > limit
    const page = rows.slice(0, limit).reverse()
    return NextResponse.json({
      success: true,
      peer,
      data: page.map((m) => ({ id: m.id, fromMe: m.from_me, body: m.body, createdAt: m.at, read: m.read })),
      hasMore,
    })
  } catch (e) {
    console.error('chat messages error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

/**
 * `POST /api/chat/messages` - send `{ to, body }` to an active teammate.
 * Returns the stored row so the thread can append it without a refetch.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const to = Number(body?.to)
  if (!Number.isInteger(to) || to <= 0) {
    return NextResponse.json({ success: false, error: 'Invalid recipient' }, { status: 400 })
  }
  if (to === session.userId) {
    return NextResponse.json({ success: false, error: 'You cannot message yourself' }, { status: 400 })
  }
  const parsed = sanitizeChatBody(body?.body)
  if (!parsed.ok) {
    return NextResponse.json({ success: false, error: parsed.error }, { status: 400 })
  }

  try {
    const [peer, me] = await Promise.all([
      chatPeer(to, session.hospitalId),
      chatPeer(session.userId, session.hospitalId),
    ])
    if (!peer) {
      return NextResponse.json(
        { success: false, error: 'That person is not an active member of this hospital' },
        { status: 403 }
      )
    }

    const created = await prisma.hospital_chat_message.create({
      data: {
        hospital_id: session.hospitalId,
        sender_id: session.userId,
        sender_name: me?.name ?? session.userName ?? null,
        receiver_id: peer.id,
        body: parsed.text,
      },
      select: { id: true, body: true, created_at: true },
    })
    return NextResponse.json(
      {
        success: true,
        data: {
          id: created.id,
          fromMe: true,
          body: created.body,
          createdAt: created.created_at,
          read: false,
        },
      },
      { status: 201 }
    )
  } catch (e) {
    console.error('chat send error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
