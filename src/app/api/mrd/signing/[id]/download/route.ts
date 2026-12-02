import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canAccessMrdDocument, getMrdAccess } from '@/lib/mrd/access'
import { readMrdFile } from '@/lib/mrd/storage'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * GET /api/mrd/signing/[id]/download
 * Streams the stamped signed PDF after checking hospital and document access.
 */
export async function GET(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const requestId = Number(id)
  if (!Number.isInteger(requestId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })

  const signing = await prisma.mrd_signing_request.findFirst({
    where: { id: requestId, hospital_id: access.hospitalId },
    select: { document_id: true, signed_storage_key: true, requested_by: true, signers: { select: { user_id: true } } },
  })
  if (!signing) return NextResponse.json({ success: false, message: 'Signing request not found' }, { status: 404 })
  if (!signing.signed_storage_key) {
    return NextResponse.json({ success: false, message: 'No signed PDF has been generated yet' }, { status: 404 })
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
    const buffer = await readMrdFile(signing.signed_storage_key)
    const inline = request.nextUrl.searchParams.get('inline') === '1'
    const filename = `${document.document_no}-signed.pdf`.replace(/["\r\n]/g, '_')
    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Length': String(buffer.length),
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${filename}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    })
  } catch {
    return NextResponse.json({ success: false, message: 'Signed PDF is missing from storage' }, { status: 404 })
  }
}
