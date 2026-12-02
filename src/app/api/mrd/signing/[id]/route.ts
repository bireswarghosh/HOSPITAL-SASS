import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canAccessMrdDocument, getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { generateSignedPdf } from '@/lib/mrd/signing'
import { requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

function normalized(value: unknown, fallback: number) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : fallback
}

function pageNumber(value: unknown) {
  const number = Number(value)
  return Number.isInteger(number) && number >= 1 && number <= 10000 ? number : 1
}

/** GET /api/mrd/signing/[id] */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const requestId = Number(id)
  if (!Number.isInteger(requestId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const signing = await prisma.mrd_signing_request.findFirst({ where: { id: requestId, hospital_id: access.hospitalId }, include: { signers: { orderBy: { position: 'asc' } } } })
  if (!signing) return NextResponse.json({ success: false, message: 'Signing request not found' }, { status: 404 })
  const document = await prisma.mrd_document.findFirst({ where: { id: signing.document_id, hospital_id: access.hospitalId }, select: { id: true, created_by: true, hospital_id: true, restricted: true, assign_to: true } })
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  const isParticipant = signing.requested_by === access.userId || signing.signers.some((signer) => signer.user_id === access.userId)
  if (!access.canViewAll && !isParticipant && !(await canAccessMrdDocument(access, document))) {
    return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  }
  return NextResponse.json({ success: true, data: { ...signing, signers: signing.signers.map((signer) => ({ ...signer, signature_data: undefined })) } })
}

/** PUT /api/mrd/signing/[id] — sign, decline or cancel. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const requestId = Number(id)
  if (!Number.isInteger(requestId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const action = typeof body.action === 'string' ? body.action : ''
  if (!['sign', 'decline', 'cancel'].includes(action)) return NextResponse.json({ success: false, message: 'Invalid action' }, { status: 400 })

  const signing = await prisma.mrd_signing_request.findFirst({ where: { id: requestId, hospital_id: access.hospitalId }, include: { signers: { orderBy: { position: 'asc' } } } })
  if (!signing) return NextResponse.json({ success: false, message: 'Signing request not found' }, { status: 404 })
  if (signing.status !== 'pending') return NextResponse.json({ success: false, message: 'This signing request is already closed' }, { status: 409 })

  if (action === 'cancel') {
    if (signing.requested_by !== access.userId && !access.canManage) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
    await prisma.mrd_signing_request.update({ where: { id: requestId }, data: { status: 'cancelled', completed_at: new Date() } })
    await recordMrdAudit({ hospitalId: access.hospitalId, documentId: signing.document_id, action: 'document.signing_cancel', description: `Signing request ${requestId} cancelled`, actorId: access.userId, actorName: access.userName, ip: requestIp(request), userAgent: request.headers.get('user-agent') })
    return NextResponse.json({ success: true, message: 'Signing request cancelled' })
  }

  const signer = signing.signers.find((item) => item.user_id === access.userId && item.status === 'pending')
  if (!signer) return NextResponse.json({ success: false, message: 'You do not have a pending signature step' }, { status: 403 })

  if (action === 'decline') {
    const reason = typeof body.decline_reason === 'string' ? body.decline_reason.trim().slice(0, 500) : ''
    await prisma.$transaction([
      prisma.mrd_signing_signer.update({ where: { id: signer.id }, data: { status: 'declined', decline_reason: reason || 'Declined' } }),
      prisma.mrd_signing_request.update({ where: { id: requestId }, data: { status: 'declined', completed_at: new Date() } }),
    ])
    await recordMrdAudit({ hospitalId: access.hospitalId, documentId: signing.document_id, action: 'document.signing_decline', description: `Signature declined: ${reason || 'no reason'}`, actorId: access.userId, actorName: access.userName, ip: requestIp(request), userAgent: request.headers.get('user-agent') })
    return NextResponse.json({ success: true, message: 'Signature declined' })
  }

  const signature = typeof body.signature_data === 'string' ? body.signature_data : ''
  if (!signature.startsWith('data:image/png;base64,') || signature.length > 600000) {
    return NextResponse.json({ success: false, message: 'A valid drawn PNG signature is required' }, { status: 400 })
  }
  const placement = {
    page_no: pageNumber(body.page_no),
    position_x: normalized(body.position_x, 0.66),
    position_y: normalized(body.position_y, 0.08),
    width_pct: Math.min(0.5, Math.max(0.08, normalized(body.width_pct, 0.24))),
  }

  let completed = false
  await prisma.$transaction(async (tx) => {
    await tx.mrd_signing_signer.update({
      where: { id: signer.id },
      data: { status: 'signed', signature_data: signature, signed_at: new Date(), ip: requestIp(request), ...placement },
    })
    if (signing.sequential) {
      const next = signing.signers.find((item) => item.id !== signer.id && item.status === 'waiting')
      if (next) {
        await tx.mrd_signing_signer.update({ where: { id: next.id }, data: { status: 'pending' } })
      } else {
        await tx.mrd_signing_request.update({ where: { id: requestId }, data: { status: 'completed', completed_at: new Date() } })
        completed = true
      }
    } else {
      const remaining = signing.signers.filter((item) => item.id !== signer.id).some((item) => item.status === 'pending' || item.status === 'waiting')
      if (!remaining) {
        await tx.mrd_signing_request.update({ where: { id: requestId }, data: { status: 'completed', completed_at: new Date() } })
        completed = true
      }
    }
    await recordMrdAudit({
      hospitalId: access.hospitalId, documentId: signing.document_id, action: 'document.signed',
      description: `Signature captured for ${signing.document_id} (signer ${signer.position}, page ${placement.page_no})`,
      actorId: access.userId, actorName: access.userName, ip: requestIp(request), userAgent: request.headers.get('user-agent'),
    }, tx)
  })

  let signedPdfGenerated = false
  let signingError: string | null = null
  if (completed) {
    try {
      const generated = await generateSignedPdf(requestId, access.hospitalId)
      signedPdfGenerated = true
      await recordMrdAudit({
        hospitalId: access.hospitalId, documentId: signing.document_id, action: 'document.signed_pdf',
        description: `Signed PDF generated for request ${requestId} · SHA-256 ${generated.file.sha256}`,
        actorId: access.userId, actorName: access.userName, ip: requestIp(request), userAgent: request.headers.get('user-agent'),
      })
    } catch (error) {
      signingError = error instanceof Error ? error.message : 'Signed PDF generation failed'
      await recordMrdAudit({
        hospitalId: access.hospitalId, documentId: signing.document_id, action: 'document.signed_pdf_failed',
        description: `Signed PDF generation failed for request ${requestId}: ${signingError}`,
        actorId: access.userId, actorName: access.userName, ip: requestIp(request), userAgent: request.headers.get('user-agent'),
      })
    }
  }

  return NextResponse.json({
    success: true,
    message: signedPdfGenerated ? 'Document signed and signed PDF generated' : signingError ? `Document signed, but the signed PDF could not be generated: ${signingError}` : 'Document signed',
    data: { completed, signedPdfGenerated, signingError },
  })
}
