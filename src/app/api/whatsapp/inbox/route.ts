import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { whatsappLogWhere } from '@/lib/whatsapp-tenant'

export const dynamic = 'force-dynamic'

/**
 * GET /api/whatsapp/inbox
 *
 * Hospital Inbox over `whatsapp_logs`: outbound sends (`direction = 'out'`)
 * plus webhook-received patient messages (`direction = 'in'`).
 *
 * - No `contact` param: conversation list — one row per patient number with
 *   the latest message and an unread count (inbound `RECEIVED` rows),
 *   newest conversation first.
 * - `?contact=<number>`: the full thread with that number (both directions,
 *   oldest first), which also marks its inbound `RECEIVED` rows as `READ`.
 *
 * Strictly tenant-scoped: rows whose `hospital_id` is NULL predate tenancy
 * (migration 0010) and are only visible to the default `lords-health-care`
 * hospital that owned them. The `userManagement` read grant is required.
 */

const CONVERSATION_SCAN_LIMIT = 500
const THREAD_LIMIT = 200

type Conversation = {
  contact: string
  name: string | null
  lastText: string | null
  lastAt: string | null
  lastDirection: string
  unread: number
}

type InboxMessage = {
  id: number
  direction: string
  text: string | null
  status: string | null
  messageType: string | null
  at: string | null
}

function contactOf(row: { direction: string; sender_number: string | null; recipient_number: string }): string {
  return row.direction === 'in' && row.sender_number ? row.sender_number : row.recipient_number
}

export async function GET(request: NextRequest) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const contact = (searchParams.get('contact') ?? '').trim()
  const where = await whatsappLogWhere(tenant.hospitalId)

  if (contact) {
    const rows = await prisma.whatsapp_logs.findMany({
      where: {
        ...where,
        OR: [
          { direction: 'in', sender_number: contact },
          { direction: 'out', recipient_number: contact },
        ],
      },
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      take: THREAD_LIMIT,
    })

    // Opening the thread marks its inbound rows read.
    await prisma.whatsapp_logs
      .updateMany({
        where: { ...where, direction: 'in', sender_number: contact, status: 'RECEIVED' },
        data: { status: 'READ' },
      })
      .catch(() => null)

    const messages: InboxMessage[] = rows.map((r) => ({
      id: r.id,
      direction: r.direction,
      text: r.message_text,
      status: r.status,
      messageType: r.message_type,
      at: r.created_at ? r.created_at.toISOString() : null,
    }))
    return NextResponse.json({ success: true, data: { messages } })
  }

  const rows = await prisma.whatsapp_logs.findMany({
    where,
    orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    take: CONVERSATION_SCAN_LIMIT,
    select: {
      direction: true,
      sender_number: true,
      recipient_number: true,
      recipient_name: true,
      message_text: true,
      status: true,
      created_at: true,
    },
  })

  const byContact = new Map<string, Conversation>()
  for (const r of rows) {
    const key = contactOf(r)
    if (!key) continue
    const existing = byContact.get(key)
    if (!existing) {
      byContact.set(key, {
        contact: key,
        name: r.recipient_name,
        lastText: r.message_text,
        lastAt: r.created_at ? r.created_at.toISOString() : null,
        lastDirection: r.direction,
        unread: r.direction === 'in' && r.status === 'RECEIVED' ? 1 : 0,
      })
    } else if (r.direction === 'in' && r.status === 'RECEIVED') {
      existing.unread += 1
      if (!existing.name && r.recipient_name) existing.name = r.recipient_name
    }
  }

  const conversations = [...byContact.values()].sort((a, b) => {
    const ta = a.lastAt ? new Date(a.lastAt).getTime() : 0
    const tb = b.lastAt ? new Date(b.lastAt).getTime() : 0
    return tb - ta
  })

  return NextResponse.json({ success: true, data: { conversations } })
}
