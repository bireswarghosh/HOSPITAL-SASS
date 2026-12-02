import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canAccessMrdDocument, getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/** GET /api/mrd/documents/[id]/comments */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })

  const document = await prisma.mrd_document.findFirst({ where: { id: documentId, hospital_id: access.hospitalId }, select: { id: true, created_by: true, hospital_id: true, restricted: true, assign_to: true } })
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!(await canAccessMrdDocument(access, document))) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  const data = await prisma.mrd_document_comment.findMany({
    where: { hospital_id: access.hospitalId, document_id: documentId },
    orderBy: { id: 'asc' },
  })
  return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } })
}

/** POST /api/mrd/documents/[id]/comments — add a comment to a document. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })

  const document = await prisma.mrd_document.findFirst({ where: { id: documentId, hospital_id: access.hospitalId }, select: { id: true, created_by: true, hospital_id: true, document_no: true, restricted: true, assign_to: true } })
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!(await canAccessMrdDocument(access, document))) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  const body = await request.json().catch(() => ({})) as { body?: unknown }
  const text = typeof body.body === 'string' ? body.body.trim().slice(0, 4000) : ''
  if (!text) return NextResponse.json({ success: false, message: 'Comment is required' }, { status: 400 })

  const comment = await prisma.mrd_document_comment.create({
    data: { hospital_id: access.hospitalId, document_id: documentId, user_id: access.userId, user_name: access.userName, body: text },
  })
  await recordMrdAudit({
    hospitalId: access.hospitalId,
    documentId,
    action: 'document.comment',
    description: `Comment added to ${document.document_no}`,
    actorId: access.userId,
    actorName: access.userName,
    ip: requestIp(request),
    userAgent: request.headers.get('user-agent'),
  })
  return NextResponse.json({ success: true, data: comment }, { status: 201 })
}
