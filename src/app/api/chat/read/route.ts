import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `POST /api/chat/read` - marks every message from `{ with }` as read. Only
 * rows addressed to the caller in their own hospital are touched, so one
 * user can never clear another's unread badges.
 */
export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const peerId = Number(body?.with)
  if (!Number.isInteger(peerId) || peerId <= 0) {
    return NextResponse.json({ success: false, error: 'Invalid peer' }, { status: 400 })
  }

  try {
    const r = await prisma.hospital_chat_message.updateMany({
      where: {
        hospital_id: session.hospitalId,
        sender_id: peerId,
        receiver_id: session.userId,
        read_at: null,
      },
      data: { read_at: new Date() },
    })
    return NextResponse.json({ success: true, marked: r.count })
  } catch (e) {
    console.error('chat read error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
