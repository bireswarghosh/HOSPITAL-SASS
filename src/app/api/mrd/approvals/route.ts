import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canEditDocument, getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { optionalInt, optionalText, parseIdList, requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

async function userNames(ids: number[]) {
  if (!ids.length) return new Map<number, string>()
  const rows = await prisma.authentication.findMany({ where: { UserId: { in: ids } }, select: { UserId: true, UserName: true, display_name: true } })
  return new Map(rows.map((row) => [row.UserId, row.display_name ?? row.UserName ?? `User ${row.UserId}`]))
}

/** GET /api/mrd/approvals — relevant approvals for the caller (all for managers). */
export async function GET() {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const approvals = await prisma.mrd_approval.findMany({
    where: {
      hospital_id: access.hospitalId,
      ...(access.canViewAll ? {} : { OR: [{ requested_by: access.userId }, { steps: { some: { user_id: access.userId } } }] }),
    },
    orderBy: { created_at: 'desc' },
    include: { steps: { orderBy: { position: 'asc' } } },
  })
  const documentIds = approvals.map((approval) => approval.document_id)
  const userIds = [...new Set([...approvals.map((approval) => approval.requested_by), ...approvals.flatMap((approval) => approval.steps.map((step) => step.user_id))])]
  const [documents, names] = await Promise.all([
    documentIds.length ? prisma.mrd_document.findMany({ where: { hospital_id: access.hospitalId, id: { in: documentIds } }, select: { id: true, document_no: true, name: true, stage_id: true } }) : [],
    userNames(userIds),
  ])
  const docById = new Map(documents.map((document) => [document.id, document]))
  return NextResponse.json({
    success: true,
    data: approvals.map((approval) => ({
      ...approval,
      document: docById.get(approval.document_id) ?? null,
      requested_by_name: names.get(approval.requested_by) ?? null,
      steps: approval.steps.map((step) => ({ ...step, user_name: names.get(step.user_id) ?? null })),
      my_step: approval.steps.find((step) => step.user_id === access.userId && step.status === 'pending') ?? null,
    })),
    access: { canManage: access.canManage, userId: access.userId },
  }, { headers: { 'Cache-Control': 'no-store' } })
}

/** POST /api/mrd/approvals — request a multi-step approval for a document. */
export async function POST(request: NextRequest) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const documentId = optionalInt(String(body.document_id ?? ''))
  const approvers = parseIdList(body.approvers)
  if (!documentId || !approvers.length) return NextResponse.json({ success: false, message: 'Document and at least one approver are required' }, { status: 400 })

  const document = await prisma.mrd_document.findFirst({ where: { id: documentId, hospital_id: access.hospitalId } })
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!canEditDocument(access, document)) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  const members = await prisma.hospital_user.findMany({ where: { hospital_id: access.hospitalId, is_active: true, user_id: { in: approvers } }, select: { user_id: true } })
  const valid = members.map((member) => member.user_id).filter((id): id is number => id !== null)
  if (!valid.length) return NextResponse.json({ success: false, message: 'Approvers are not active hospital members' }, { status: 400 })
  const sequential = body.sequential !== false
  const due = optionalText(String(body.due_date ?? ''), 30)

  const approval = await prisma.$transaction(async (tx) => {
    const created = await tx.mrd_approval.create({
      data: {
        hospital_id: access.hospitalId,
        document_id: documentId,
        requested_by: access.userId,
        note: optionalText(String(body.note ?? ''), 2000),
        due_date: due ? new Date(`${due}T00:00:00.000Z`) : null,
        sequential,
        on_approve_stage_id: optionalInt(String(body.on_approve_stage_id ?? '')),
      },
    })
    await tx.mrd_approval_step.createMany({
      data: valid.map((userId, index) => ({
        hospital_id: access.hospitalId,
        approval_id: created.id,
        user_id: userId,
        position: index + 1,
        status: sequential ? (index === 0 ? 'pending' : 'waiting') : 'pending',
      })),
    })
    await recordMrdAudit({
      hospitalId: access.hospitalId,
      documentId,
      action: 'document.approval_request',
      description: `Approval requested for ${document.document_no} with ${valid.length} approver(s)`,
      actorId: access.userId,
      actorName: access.userName,
      ip: requestIp(request),
      userAgent: request.headers.get('user-agent'),
    }, tx)
    return created
  })

  return NextResponse.json({ success: true, data: approval, message: 'Approval requested' }, { status: 201 })
}
