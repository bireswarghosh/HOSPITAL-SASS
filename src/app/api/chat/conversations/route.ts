import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { chatDirectory } from '@/lib/chat-fields'

/**
 * `GET /api/chat/conversations` - everyone the caller can message (active
 * members of their own hospital) with the latest message, unread count and
 * per-person history totals. Threads with recent activity sort first, then
 * the untouched directory alphabetically.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  try {
    const peers = await chatDirectory(session.hospitalId, session.userId)

    // One bounded sweep instead of N queries: the latest 500 messages
    // touching the caller are aggregated in code. Hospital scale makes this
    // cheaper than a DISTINCT ON per peer, and the cap keeps it bounded.
    const recent = await prisma.$queryRawUnsafe<
      { peer: number; from_me: boolean; body: string; at: string; unread: boolean }[]
    >(
      `SELECT CASE WHEN sender_id = $2::integer THEN receiver_id ELSE sender_id END AS peer,
              (sender_id = $2::integer) AS from_me,
              body, created_at::text AS at,
              (receiver_id = $2::integer AND read_at IS NULL) AS unread
         FROM hospital_chat_message
        WHERE hospital_id = $1::integer AND (sender_id = $2::integer OR receiver_id = $2::integer)
        ORDER BY id DESC
        LIMIT 500`,
      session.hospitalId,
      session.userId
    )

    const byPeer = new Map<number, { lastBody: string; lastAt: string; lastFromMe: boolean; unread: number; total: number }>()
    // Rows arrive newest-first, so the first touch per peer is the latest.
    for (const m of [...recent].reverse()) {
      const e = byPeer.get(m.peer) ?? { lastBody: '', lastAt: '', lastFromMe: false, unread: 0, total: 0 }
      e.total += 1
      if (m.unread) e.unread += 1
      e.lastBody = m.body
      e.lastAt = m.at
      e.lastFromMe = m.from_me
      byPeer.set(m.peer, e)
    }

    const data = peers.map((p) => {
      const s = byPeer.get(p.id)
      return {
        peer: p,
        lastBody: s?.lastBody ?? null,
        lastAt: s?.lastAt ?? null,
        lastFromMe: s?.lastFromMe ?? false,
        unread: s?.unread ?? 0,
        total: s?.total ?? 0,
      }
    })
    data.sort((a, b) => {
      if (a.lastAt && b.lastAt) return b.lastAt.localeCompare(a.lastAt)
      if (a.lastAt) return -1
      if (b.lastAt) return 1
      return a.peer.name.localeCompare(b.peer.name)
    })

    const totalUnread = data.reduce((n, d) => n + d.unread, 0)
    return NextResponse.json({ success: true, data, totalUnread })
  } catch (e) {
    console.error('chat conversations error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
