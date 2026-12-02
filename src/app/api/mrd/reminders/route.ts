import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canAccessMrdDocument, getMrdAccess } from '@/lib/mrd/access'
import { optionalInt, optionalText } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

/** GET /api/mrd/reminders?status=pending */
export async function GET(request: NextRequest) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const status = request.nextUrl.searchParams.get('status') ?? 'all'
  // Reminders can name patients and documents: staff see their own reminders
  // and ones assigned to them; managers see the hospital queue.
  const reminders = await prisma.mrd_reminder.findMany({
    where: {
      hospital_id: access.hospitalId,
      ...(status !== 'all' ? { status } : {}),
      ...(access.canManage ? {} : { OR: [{ created_by: access.userId }, { assigned_to: access.userId }] }),
    },
    orderBy: [{ status: 'asc' }, { remind_at: 'asc' }],
  })
  const documentIds = reminders.map((reminder) => reminder.document_id).filter((id): id is number => Boolean(id))
  const userIds = reminders.map((reminder) => reminder.assigned_to).filter((id): id is number => Boolean(id))
  const [documents, people] = await Promise.all([
    documentIds.length ? prisma.mrd_document.findMany({ where: { hospital_id: access.hospitalId, id: { in: documentIds } }, select: { id: true, document_no: true, name: true } }) : [],
    userIds.length ? prisma.authentication.findMany({ where: { UserId: { in: userIds } }, select: { UserId: true, UserName: true, display_name: true } }) : [],
  ])
  const docById = new Map(documents.map((document) => [document.id, document]))
  const personById = new Map(people.map((person) => [person.UserId, person]))
  return NextResponse.json({
    success: true,
    data: reminders.map((reminder) => ({
      ...reminder,
      document: reminder.document_id ? docById.get(reminder.document_id) ?? null : null,
      assigned_name: reminder.assigned_to ? personById.get(reminder.assigned_to)?.display_name ?? personById.get(reminder.assigned_to)?.UserName ?? null : null,
    })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

/** POST /api/mrd/reminders */
export async function POST(request: NextRequest) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const subject = optionalText(String(body.subject ?? ''), 255)
  const remindAt = typeof body.remind_at === 'string' ? new Date(body.remind_at) : null
  if (!subject) return NextResponse.json({ success: false, message: 'Subject is required' }, { status: 400 })
  if (!remindAt || Number.isNaN(remindAt.getTime())) return NextResponse.json({ success: false, message: 'Valid reminder date/time is required' }, { status: 400 })
  const documentId = optionalInt(String(body.document_id ?? ''))
  if (documentId) {
    const document = await prisma.mrd_document.findFirst({
      where: { id: documentId, hospital_id: access.hospitalId },
      select: { id: true, created_by: true, hospital_id: true },
    })
    // A reminder pinned to a document the caller cannot open would leak its
    // existence through the reminders list, so the link requires view access.
    if (!document || !(await canAccessMrdDocument(access, document))) {
      return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
    }
  }
  const assignedTo = optionalInt(String(body.assigned_to ?? ''))
  if (assignedTo) {
    const member = await prisma.hospital_user.findFirst({ where: { hospital_id: access.hospitalId, user_id: assignedTo, is_active: true } })
    if (!member) return NextResponse.json({ success: false, message: 'Assignee is not an active hospital member' }, { status: 404 })
  }
  const data = await prisma.mrd_reminder.create({
    data: {
      hospital_id: access.hospitalId,
      document_id: documentId,
      subject,
      message: optionalText(String(body.message ?? ''), 4000),
      remind_at: remindAt,
      assigned_to: assignedTo,
      created_by: access.userId,
      created_by_name: access.userName,
    },
  })
  return NextResponse.json({ success: true, data }, { status: 201 })
}
