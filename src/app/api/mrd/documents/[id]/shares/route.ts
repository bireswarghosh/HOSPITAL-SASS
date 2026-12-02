import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canEditDocument, getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { optionalText, requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

async function getDocument(id: number, hospitalId: number) {
  return prisma.mrd_document.findFirst({ where: { id, hospital_id: hospitalId }, select: { id: true, hospital_id: true, created_by: true, document_no: true, name: true } })
}

/** GET /api/mrd/documents/[id]/shares */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (access && !access.canShare) return NextResponse.json({ success: false, message: 'Sharing permission is not assigned to this user' }, { status: 403 })
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const document = await getDocument(documentId, access.hospitalId)
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!canEditDocument(access, document)) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  const shares = await prisma.mrd_document_share.findMany({ where: { hospital_id: access.hospitalId, document_id: documentId }, orderBy: { id: 'desc' } })
  const userIds = shares.map((share) => share.user_id)
  const people = userIds.length
    ? await prisma.authentication.findMany({ where: { UserId: { in: userIds } }, select: { UserId: true, UserName: true, display_name: true } })
    : []
  const byId = new Map(people.map((person) => [person.UserId, person]))
  return NextResponse.json({
    success: true,
    data: shares.map((share) => ({ ...share, user_name: byId.get(share.user_id)?.display_name ?? byId.get(share.user_id)?.UserName ?? `User ${share.user_id}` })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

/** POST /api/mrd/documents/[id]/shares — share internally with a hospital user. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (access && !access.canShare) return NextResponse.json({ success: false, message: 'Sharing permission is not assigned to this user' }, { status: 403 })
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const document = await getDocument(documentId, access.hospitalId)
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!canEditDocument(access, document)) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const userId = Number(body.user_id)
  if (!Number.isInteger(userId)) return NextResponse.json({ success: false, message: 'User is required' }, { status: 400 })
  const membership = await prisma.hospital_user.findFirst({ where: { hospital_id: access.hospitalId, user_id: userId, is_active: true } })
  if (!membership) return NextResponse.json({ success: false, message: 'User is not an active member of this hospital' }, { status: 404 })

  const start = optionalText(String(body.start_date ?? ''), 30)
  const end = optionalText(String(body.end_date ?? ''), 30)
  const share = await prisma.mrd_document_share.upsert({
    where: { document_id_user_id: { document_id: documentId, user_id: userId } },
    create: {
      hospital_id: access.hospitalId,
      document_id: documentId,
      user_id: userId,
      start_date: start ? new Date(`${start}T00:00:00.000Z`) : null,
      end_date: end ? new Date(`${end}T00:00:00.000Z`) : null,
      created_by: access.userId,
    },
    update: {
      start_date: start ? new Date(`${start}T00:00:00.000Z`) : null,
      end_date: end ? new Date(`${end}T00:00:00.000Z`) : null,
    },
  })
  await recordMrdAudit({
    hospitalId: access.hospitalId,
    documentId,
    action: 'document.share_internal',
    description: `Shared ${document.document_no} with user ${userId}`,
    actorId: access.userId,
    actorName: access.userName,
    ip: requestIp(request),
    userAgent: request.headers.get('user-agent'),
  })
  return NextResponse.json({ success: true, data: share, message: 'Document shared' }, { status: 201 })
}

/** DELETE /api/mrd/documents/[id]/shares?shareId=... */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (access && !access.canShare) return NextResponse.json({ success: false, message: 'Sharing permission is not assigned to this user' }, { status: 403 })
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const documentId = Number(id)
  const shareId = Number(request.nextUrl.searchParams.get('shareId'))
  if (!Number.isInteger(documentId) || !Number.isInteger(shareId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const document = await getDocument(documentId, access.hospitalId)
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!canEditDocument(access, document)) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  await prisma.mrd_document_share.deleteMany({ where: { id: shareId, document_id: documentId, hospital_id: access.hospitalId } })
  await recordMrdAudit({
    hospitalId: access.hospitalId,
    documentId,
    action: 'document.share_revoke',
    description: `Revoked internal share ${shareId} for ${document.document_no}`,
    actorId: access.userId,
    actorName: access.userName,
    ip: requestIp(request),
    userAgent: request.headers.get('user-agent'),
  })
  return NextResponse.json({ success: true, message: 'Share revoked' })
}
