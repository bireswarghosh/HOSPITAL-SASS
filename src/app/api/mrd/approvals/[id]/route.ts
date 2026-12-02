import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { optionalText, requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/** GET /api/mrd/approvals/[id] */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const approvalId = Number(id)
  if (!Number.isInteger(approvalId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const approval = await prisma.mrd_approval.findFirst({ where: { id: approvalId, hospital_id: access.hospitalId }, include: { steps: { orderBy: { position: 'asc' } } } })
  if (!approval) return NextResponse.json({ success: false, message: 'Approval not found' }, { status: 404 })
  // Approvals name their document and every step participant: only the
  // requester, an assigned step owner, or the superadmin may open one.
  const isParticipant =
    approval.requested_by === access.userId ||
    approval.steps.some((step) => step.user_id === access.userId)
  if (!access.canViewAll && !isParticipant) {
    return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  }
  return NextResponse.json({ success: true, data: approval })
}

/** PUT /api/mrd/approvals/[id] — approve, reject or cancel. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const approvalId = Number(id)
  if (!Number.isInteger(approvalId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const action = typeof body.action === 'string' ? body.action : ''
  if (!['approve', 'reject', 'cancel'].includes(action)) return NextResponse.json({ success: false, message: 'Invalid action' }, { status: 400 })

  const approval = await prisma.mrd_approval.findFirst({
    where: { id: approvalId, hospital_id: access.hospitalId },
    include: { steps: { orderBy: { position: 'asc' } } },
  })
  if (!approval) return NextResponse.json({ success: false, message: 'Approval not found' }, { status: 404 })
  if (approval.status !== 'pending') return NextResponse.json({ success: false, message: 'This approval is already closed' }, { status: 409 })

  if (action === 'cancel') {
    if (approval.requested_by !== access.userId && !access.canManage) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
    await prisma.mrd_approval.update({ where: { id: approvalId }, data: { status: 'cancelled', decided_at: new Date() } })
    await recordMrdAudit({
      hospitalId: access.hospitalId, documentId: approval.document_id, action: 'document.approval_cancel',
      description: `Approval cancelled for document ${approval.document_id}`, actorId: access.userId, actorName: access.userName,
      ip: requestIp(request), userAgent: request.headers.get('user-agent'),
    })
    return NextResponse.json({ success: true, message: 'Approval cancelled' })
  }

  const step = approval.steps.find((item) => item.user_id === access.userId && item.status === 'pending')
  if (!step) return NextResponse.json({ success: false, message: 'You do not have a pending approval step' }, { status: 403 })
  const comment = optionalText(String(body.comment ?? ''), 2000)

  await prisma.$transaction(async (tx) => {
    if (action === 'reject') {
      await tx.mrd_approval_step.update({ where: { id: step.id }, data: { status: 'rejected', comment, decided_at: new Date() } })
      await tx.mrd_approval.update({ where: { id: approvalId }, data: { status: 'rejected', decided_at: new Date() } })
      await recordMrdAudit({
        hospitalId: access.hospitalId, documentId: approval.document_id, action: 'document.approval_reject',
        description: `Approval rejected: ${comment || 'no comment'}`, actorId: access.userId, actorName: access.userName,
        ip: requestIp(request), userAgent: request.headers.get('user-agent'),
      }, tx)
      return
    }

    await tx.mrd_approval_step.update({ where: { id: step.id }, data: { status: 'approved', comment, decided_at: new Date() } })
    const remaining = approval.steps.filter((item) => item.id !== step.id)
    if (approval.sequential) {
      const next = remaining.find((item) => item.status === 'waiting')
      if (next) {
        await tx.mrd_approval_step.update({ where: { id: next.id }, data: { status: 'pending' } })
      } else {
        await tx.mrd_approval.update({ where: { id: approvalId }, data: { status: 'approved', decided_at: new Date() } })
        if (approval.on_approve_stage_id) {
          await tx.mrd_document.update({ where: { id: approval.document_id }, data: { stage_id: approval.on_approve_stage_id } })
        }
      }
    } else {
      const stillPending = remaining.some((item) => item.status === 'pending' || item.status === 'waiting')
      if (!stillPending) {
        await tx.mrd_approval.update({ where: { id: approvalId }, data: { status: 'approved', decided_at: new Date() } })
        if (approval.on_approve_stage_id) {
          await tx.mrd_document.update({ where: { id: approval.document_id }, data: { stage_id: approval.on_approve_stage_id } })
        }
      }
    }
    await recordMrdAudit({
      hospitalId: access.hospitalId, documentId: approval.document_id, action: 'document.approval_approve',
      description: `Approval step approved${comment ? `: ${comment}` : ''}`, actorId: access.userId, actorName: access.userName,
      ip: requestIp(request), userAgent: request.headers.get('user-agent'),
    }, tx)
  })

  return NextResponse.json({ success: true, message: `Approval ${action}d` })
}
