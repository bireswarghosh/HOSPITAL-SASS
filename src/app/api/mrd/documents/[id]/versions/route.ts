import { NextResponse, after } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canEditDocument, getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { extractDocumentText } from '@/lib/mrd/extraction'
import { deleteMrdFile, storeMrdFile } from '@/lib/mrd/storage'
import { requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * POST /api/mrd/documents/[id]/versions
 * multipart/form-data: note, files[]
 * Adds a new file version and makes it current.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })

  const document = await prisma.mrd_document.findFirst({ where: { id: documentId, hospital_id: access.hospitalId } })
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!canEditDocument(access, document)) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  const form = await request.formData().catch(() => null)
  if (!form) return NextResponse.json({ success: false, message: 'Invalid form data' }, { status: 400 })
  const files = form.getAll('files').filter((value): value is File => value instanceof File && value.size > 0)
  if (!files.length) return NextResponse.json({ success: false, message: 'Choose at least one file for the new version' }, { status: 400 })

  const stored: Awaited<ReturnType<typeof storeMrdFile>>[] = []
  try {
    for (const file of files) stored.push(await storeMrdFile(access.hospitalId, file))
  } catch (error) {
    for (const item of stored) await deleteMrdFile(item.storageKey)
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : 'Upload failed' }, { status: 400 })
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.mrd_document_version.findFirst({
        where: { document_id: documentId, current: true },
        orderBy: { version_no: 'desc' },
        select: { version_no: true },
      })
      const versionNo = (current?.version_no ?? 0) + 1
      await tx.mrd_document_version.updateMany({ where: { document_id: documentId }, data: { current: false } })
      const version = await tx.mrd_document_version.create({
        data: {
          hospital_id: access.hospitalId,
          document_id: documentId,
          version_no: versionNo,
          note: String(form.get('note') ?? '').trim().slice(0, 1000) || `Version ${versionNo}`,
          current: true,
          created_by: access.userId,
        },
      })
      await tx.mrd_document_file.createMany({
        data: stored.map((file) => ({
          hospital_id: access.hospitalId,
          document_id: documentId,
          version_id: version.id,
          storage_key: file.storageKey,
          storage_provider: file.storageProvider,
          original_name: file.originalName,
          mime_type: file.mimeType,
          size_bytes: file.sizeBytes,
          sha256: file.sha256,
          uploaded_by: access.userId,
        })),
      })
      await tx.mrd_document.update({ where: { id: documentId }, data: { updated_at: new Date() } })
      await recordMrdAudit({
        hospitalId: access.hospitalId,
        documentId,
        action: 'document.version',
        description: `Uploaded version ${versionNo} of ${document.document_no} with ${stored.length} file(s)`,
        actorId: access.userId,
        actorName: access.userName,
        ip: requestIp(request),
        userAgent: request.headers.get('user-agent'),
      }, tx)
      return { version, files: stored.length }
    })
    after(() => extractDocumentText(documentId, access.hospitalId).catch(() => undefined))
    return NextResponse.json({ success: true, data: result, message: 'New version uploaded' }, { status: 201 })
  } catch (error) {
    for (const item of stored) await deleteMrdFile(item.storageKey)
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : 'Could not upload version' }, { status: 500 })
  }
}
