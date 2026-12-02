import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { optionalText, requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/** GET /api/mrd/requests/[id] */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!access.canRequests && !access.canRequestsManage) {
    return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  }
  const { id } = await params
  const requestId = Number(id)
  if (!Number.isInteger(requestId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const data = await prisma.mrd_document_request.findFirst({
    where: {
      id: requestId,
      hospital_id: access.hospitalId,
      ...(access.canRequestsManage ? {} : { created_by: access.userId }),
    },
    include: { uploads: { orderBy: { id: 'desc' } } },
  })
  if (!data) return NextResponse.json({ success: false, message: 'Request not found' }, { status: 404 })
  return NextResponse.json({ success: true, data })
}

/** PUT /api/mrd/requests/[id] — cancel/complete the request or decide one upload. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!access.canRequests && !access.canRequestsManage) {
    return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  }
  const { id } = await params
  const requestId = Number(id)
  if (!Number.isInteger(requestId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const row = await prisma.mrd_document_request.findFirst({
    where: {
      id: requestId,
      hospital_id: access.hospitalId,
      ...(access.canRequestsManage ? {} : { created_by: access.userId }),
    },
  })
  if (!row) return NextResponse.json({ success: false, message: 'Request not found' }, { status: 404 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const action = typeof body.action === 'string' ? body.action : ''

  if (action === 'cancel' || action === 'complete') {
    // Managers may close anyone's request; owners only their own (enforced by
    // the lookup above, which 404s otherwise).
    if (row.created_by !== access.userId && !access.canRequestsManage) {
      return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
    }
    const status = action === 'cancel' ? 'cancelled' : 'completed'
    await prisma.mrd_document_request.update({ where: { id: requestId }, data: { status } })
    await recordMrdAudit({
      hospitalId: access.hospitalId, documentId: row.document_id, action: `document.request_${action}`,
      description: `Document request ${requestId} ${status}`, actorId: access.userId, actorName: access.userName,
      ip: requestIp(request), userAgent: request.headers.get('user-agent'),
    })
    return NextResponse.json({ success: true, message: `Request ${status}` })
  }

  if (action === 'approve' || action === 'reject') {
    const uploadId = Number(body.upload_id)
    if (!Number.isInteger(uploadId)) return NextResponse.json({ success: false, message: 'Upload id is required' }, { status: 400 })
    const upload = await prisma.mrd_request_upload.findFirst({ where: { id: uploadId, request_id: requestId, hospital_id: access.hospitalId } })
    if (!upload) return NextResponse.json({ success: false, message: 'Upload not found' }, { status: 404 })
    await prisma.mrd_request_upload.update({
      where: { id: uploadId },
      data: { status: action === 'approve' ? 'approved' : 'rejected', reason: action === 'reject' ? optionalText(String(body.reason ?? ''), 1000) : null },
    })
    const remaining = await prisma.mrd_request_upload.count({ where: { request_id: requestId, status: 'pending' } })
    if (remaining === 0) await prisma.mrd_document_request.update({ where: { id: requestId }, data: { status: 'completed' } })
    return NextResponse.json({ success: true, message: `Upload ${action}d` })
  }

  return NextResponse.json({ success: false, message: 'Invalid action' }, { status: 400 })
}
