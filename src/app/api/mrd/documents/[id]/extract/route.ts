import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canAccessMrdDocument, canEditDocument, getMrdAccess } from '@/lib/mrd/access'
import { extractDocumentText } from '@/lib/mrd/extraction'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * POST /api/mrd/documents/[id]/extract
 * Runs PDF text extraction and OCR for the document's current files.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  const document = await prisma.mrd_document.findFirst({ where: { id: documentId, hospital_id: access.hospitalId } })
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!(await canAccessMrdDocument(access, document))) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  if (!canEditDocument(access, document)) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  try {
    const result = await extractDocumentText(documentId, access.hospitalId)
    await recordMrdAudit({
      hospitalId: access.hospitalId,
      documentId,
      action: 'document.text_extract',
      description: `Text extraction ${result.status} · ${result.chars} characters`,
      actorId: access.userId,
      actorName: access.userName,
      ip: requestIp(request),
      userAgent: request.headers.get('user-agent'),
    })
    return NextResponse.json({ success: true, data: result, message: result.status === 'done' ? 'Searchable text extracted' : 'No readable text found' })
  } catch (error) {
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : 'Text extraction failed' }, { status: 400 })
  }
}
