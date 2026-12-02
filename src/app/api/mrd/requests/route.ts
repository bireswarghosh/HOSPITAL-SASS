import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { randomBytes } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'
import { optionalInt, optionalText } from '@/lib/mrd/documents'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

function normalizeItems(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean).slice(0, 30)
  if (typeof value === 'string') return value.split('\n').map((item) => item.trim()).filter(Boolean).slice(0, 30)
  return []
}

/** GET /api/mrd/requests */
export async function GET() {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!access.canRequests && !access.canRequestsManage) {
    return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  }
  // Requests carry patient names, contacts and linked document names: staff
  // see their own requests, managers see the hospital queue.
  const requests = await prisma.mrd_document_request.findMany({
    where: {
      hospital_id: access.hospitalId,
      ...(access.canRequestsManage ? {} : { created_by: access.userId }),
    },
    orderBy: { created_at: 'desc' },
    include: { uploads: { orderBy: { id: 'desc' } } },
  })
  const documentIds = requests.map((request) => request.document_id).filter((id): id is number => Boolean(id))
  const documents = documentIds.length ? await prisma.mrd_document.findMany({ where: { hospital_id: access.hospitalId, id: { in: documentIds } }, select: { id: true, document_no: true, name: true } }) : []
  const docById = new Map(documents.map((document) => [document.id, document]))
  return NextResponse.json({
    success: true,
    data: requests.map((request) => ({ ...request, document: request.document_id ? docById.get(request.document_id) ?? null : null, public_url: `/mrd/request/${request.token}` })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

/** POST /api/mrd/requests */
export async function POST(request: NextRequest) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!access.canCreate) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const patientName = optionalText(String(body.patient_name ?? ''), 255)
  if (!patientName) return NextResponse.json({ success: false, message: 'Patient name is required' }, { status: 400 })
  const items = normalizeItems(body.items)
  const documentId = optionalInt(String(body.document_id ?? ''))
  if (documentId) {
    const document = await prisma.mrd_document.findFirst({ where: { id: documentId, hospital_id: access.hospitalId } })
    if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  }
  const due = optionalText(String(body.due_date ?? ''), 30)
  const token = randomBytes(24).toString('hex')
  const created = await prisma.mrd_document_request.create({
    data: {
      hospital_id: access.hospitalId,
      document_id: documentId,
      patient_name: patientName,
      patient_id: optionalText(String(body.patient_id ?? ''), 50),
      email: optionalText(String(body.email ?? ''), 255),
      phone: optionalText(String(body.phone ?? ''), 30),
      token,
      items: items.length ? items : [],
      due_date: due ? new Date(`${due}T00:00:00.000Z`) : null,
      created_by: access.userId,
    },
  })
  await recordMrdAudit({
    hospitalId: access.hospitalId, documentId, action: 'document.request_create',
    description: `Document request created for ${patientName} (${items.length} item(s))`,
    actorId: access.userId, actorName: access.userName, ip: requestIp(request), userAgent: request.headers.get('user-agent'),
  })
  return NextResponse.json({ success: true, data: { ...created, public_url: `/mrd/request/${token}` }, message: 'Document request created' }, { status: 201 })
}
