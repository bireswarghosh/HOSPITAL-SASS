import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canEditDocument, getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string; versionId: string }> }

/** PUT /api/mrd/documents/[id]/versions/[versionId] — make an older version current. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id, versionId } = await params
  const documentId = Number(id)
  const selectedVersionId = Number(versionId)
  if (!Number.isInteger(documentId) || !Number.isInteger(selectedVersionId)) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }

  const document = await prisma.mrd_document.findFirst({ where: { id: documentId, hospital_id: access.hospitalId } })
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!canEditDocument(access, document)) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  const version = await prisma.mrd_document_version.findFirst({ where: { id: selectedVersionId, document_id: documentId, hospital_id: access.hospitalId } })
  if (!version) return NextResponse.json({ success: false, message: 'Version not found' }, { status: 404 })

  await prisma.$transaction(async (tx) => {
    await tx.mrd_document_version.updateMany({ where: { document_id: documentId }, data: { current: false } })
    await tx.mrd_document_version.update({ where: { id: selectedVersionId }, data: { current: true } })
    await tx.mrd_document.update({ where: { id: documentId }, data: { updated_at: new Date() } })
    await recordMrdAudit({
      hospitalId: access.hospitalId,
      documentId,
      action: 'document.version_restore',
      description: `Restored version ${version.version_no} of ${document.document_no}`,
      actorId: access.userId,
      actorName: access.userName,
      ip: requestIp(request),
      userAgent: request.headers.get('user-agent'),
    }, tx)
  })

  return NextResponse.json({ success: true, message: `Version ${version.version_no} restored` })
}
