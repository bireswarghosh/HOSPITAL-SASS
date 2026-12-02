import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canAccessMrdDocument, getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { generateSignedPdf } from '@/lib/mrd/signing'
import { requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * POST /api/mrd/signing/[id]/generate
 * Generates or regenerates the stamped signed PDF for a completed request.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const requestId = Number(id)
  if (!Number.isInteger(requestId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })

  const signing = await prisma.mrd_signing_request.findFirst({
    where: { id: requestId, hospital_id: access.hospitalId },
    include: { signers: { select: { user_id: true } } },
  })
  if (!signing) return NextResponse.json({ success: false, message: 'Signing request not found' }, { status: 404 })
  if (signing.status !== 'completed') return NextResponse.json({ success: false, message: 'Signatures must be completed first' }, { status: 409 })
  if (signing.requested_by !== access.userId && !access.canManage) {
    return NextResponse.json({ success: false, message: 'Only the requester or an MRD manager can regenerate the signed PDF' }, { status: 403 })
  }

  const document = await prisma.mrd_document.findFirst({
    where: { id: signing.document_id, hospital_id: access.hospitalId },
    select: { id: true, created_by: true, hospital_id: true, document_no: true },
  })
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  const isParticipant = signing.requested_by === access.userId || signing.signers.some((signer) => signer.user_id === access.userId)
  if (!access.canViewAll && !isParticipant && !(await canAccessMrdDocument(access, document))) {
    return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  }

  try {
    const generated = await generateSignedPdf(requestId, access.hospitalId)
    await recordMrdAudit({
      hospitalId: access.hospitalId,
      documentId: document.id,
      action: 'document.signed_pdf',
      description: `Signed PDF generated for request ${requestId} · SHA-256 ${generated.file.sha256}`,
      actorId: access.userId,
      actorName: access.userName,
      ip: requestIp(request),
      userAgent: request.headers.get('user-agent'),
    })
    return NextResponse.json({
      success: true,
      message: 'Signed PDF generated',
      data: { sha256: generated.file.sha256, size: generated.file.sizeBytes },
    })
  } catch (error) {
    return NextResponse.json({
      success: false,
      message: error instanceof Error ? error.message : 'Signed PDF generation failed',
    }, { status: 400 })
  }
}
