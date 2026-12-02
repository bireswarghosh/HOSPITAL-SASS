import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/** PUT /api/mrd/reminders/[id] — mark sent/cancelled or edit fields. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const reminderId = Number(id)
  if (!Number.isInteger(reminderId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const status = typeof body.status === 'string' ? body.status : ''
  const data: Record<string, unknown> = { updated_at: new Date() }
  if (status && ['pending', 'sent', 'cancelled'].includes(status)) {
    data.status = status
    if (status === 'sent') data.sent_at = new Date()
  }
  if (typeof body.subject === 'string' && body.subject.trim()) data.subject = body.subject.trim().slice(0, 255)
  if (typeof body.message === 'string') data.message = body.message.trim().slice(0, 4000)
  if (typeof body.remind_at === 'string') {
    const date = new Date(body.remind_at)
    if (!Number.isNaN(date.getTime())) data.remind_at = date
  }
  // Own reminders and ones assigned to the caller; managers may edit any.
  // updateMany returns the count so a miss is a 404, not a silent success.
  const updated = await prisma.mrd_reminder.updateMany({
    where: {
      id: reminderId,
      hospital_id: access.hospitalId,
      ...(access.canManage ? {} : { OR: [{ created_by: access.userId }, { assigned_to: access.userId }] }),
    },
    data,
  })
  if (updated.count === 0) return NextResponse.json({ success: false, message: 'Reminder not found' }, { status: 404 })
  return NextResponse.json({ success: true, message: 'Reminder updated' })
}

/** DELETE /api/mrd/reminders/[id] */
export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const reminderId = Number(id)
  if (!Number.isInteger(reminderId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const deleted = await prisma.mrd_reminder.deleteMany({
    where: {
      id: reminderId,
      hospital_id: access.hospitalId,
      ...(access.canManage ? {} : { created_by: access.userId }),
    },
  })
  if (deleted.count === 0) return NextResponse.json({ success: false, message: 'Reminder not found' }, { status: 404 })
  return NextResponse.json({ success: true, message: 'Reminder deleted' })
}
