import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canEditDocument, getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { optionalInt, optionalText, parseIdList, requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

/** GET /api/mrd/signing — signing requests relevant to the caller. */
export async function GET() {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const requests = await prisma.mrd_signing_request.findMany({
    where: {
      hospital_id: access.hospitalId,
      ...(access.canViewAll ? {} : { OR: [{ requested_by: access.userId }, { signers: { some: { user_id: access.userId } } }] }),
    },
    orderBy: { created_at: 'desc' },
    include: { signers: { orderBy: { position: 'asc' } } },
  })
  const documentIds = [...new Set(requests.map((request) => request.document_id))]
  const userIds = [...new Set([...requests.map((request) => request.requested_by), ...requests.flatMap((request) => request.signers.map((signer) => signer.user_id))])]
  const [documents, people] = await Promise.all([
    documentIds.length ? prisma.mrd_document.findMany({ where: { hospital_id: access.hospitalId, id: { in: documentIds } }, select: { id: true, document_no: true, name: true } }) : [],
    userIds.length ? prisma.authentication.findMany({ where: { UserId: { in: userIds } }, select: { UserId: true, UserName: true, display_name: true } }) : [],
  ])
  const docById = new Map(documents.map((document) => [document.id, document]))
  const nameById = new Map(people.map((person) => [person.UserId, person.display_name ?? person.UserName ?? `User ${person.UserId}`]))
  return NextResponse.json({
    success: true,
    data: requests.map((request) => ({
      ...request,
      document: docById.get(request.document_id) ?? null,
      requested_by_name: nameById.get(request.requested_by) ?? null,
      signers: request.signers.map((signer) => ({ ...signer, user_name: nameById.get(signer.user_id) ?? null, signature_data: undefined })),
      my_signer: request.signers.find((signer) => signer.user_id === access.userId && signer.status === 'pending') ?? null,
    })),
    access: { userId: access.userId, canManage: access.canManage },
  }, { headers: { 'Cache-Control': 'no-store' } })
}

/** POST /api/mrd/signing — request signatures on a document. */
export async function POST(request: NextRequest) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const documentId = optionalInt(String(body.document_id ?? ''))
  const signers = parseIdList(body.signers)
  if (!documentId || !signers.length) return NextResponse.json({ success: false, message: 'Document and at least one signer are required' }, { status: 400 })
  const document = await prisma.mrd_document.findFirst({ where: { id: documentId, hospital_id: access.hospitalId } })
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!canEditDocument(access, document)) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  const members = await prisma.hospital_user.findMany({ where: { hospital_id: access.hospitalId, is_active: true, user_id: { in: signers } }, select: { user_id: true } })
  const valid = members.map((member) => member.user_id).filter((id): id is number => id !== null)
  if (!valid.length) return NextResponse.json({ success: false, message: 'Signers are not active hospital members' }, { status: 400 })
  const sequential = body.sequential !== false
  const due = optionalText(String(body.due_date ?? ''), 30)
  const version = await prisma.mrd_document_version.findFirst({ where: { document_id: documentId, hospital_id: access.hospitalId, current: true }, select: { id: true } })

  const created = await prisma.$transaction(async (tx) => {
    const signing = await tx.mrd_signing_request.create({
      data: {
        hospital_id: access.hospitalId,
        document_id: documentId,
        version_id: version?.id ?? null,
        requested_by: access.userId,
        sequential,
        due_date: due ? new Date(`${due}T00:00:00.000Z`) : null,
        message: optionalText(String(body.message ?? ''), 2000),
      },
    })
    await tx.mrd_signing_signer.createMany({
      data: valid.map((userId, index) => ({
        hospital_id: access.hospitalId,
        request_id: signing.id,
        user_id: userId,
        position: index + 1,
        status: sequential ? (index === 0 ? 'pending' : 'waiting') : 'pending',
      })),
    })
    await recordMrdAudit({
      hospitalId: access.hospitalId, documentId, action: 'document.signing_request',
      description: `Signing requested for ${document.document_no} with ${valid.length} signer(s)`,
      actorId: access.userId, actorName: access.userName, ip: requestIp(request), userAgent: request.headers.get('user-agent'),
    }, tx)
    return signing
  })
  return NextResponse.json({ success: true, data: created, message: 'Signing requested' }, { status: 201 })
}
