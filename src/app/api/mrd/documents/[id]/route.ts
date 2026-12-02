import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canAccessMrdDocument, canEditDocument, getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { deleteMrdFile } from '@/lib/mrd/storage'
import { dateOnly, optionalInt, optionalText, parseIdList, requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

async function loadDocument(id: number, hospitalId: number) {
  return prisma.mrd_document.findFirst({
    where: { id, hospital_id: hospitalId },
    include: {
      versions: { orderBy: { version_no: 'desc' } },
      files: { orderBy: { id: 'asc' } },
      tags: true,
      comments: { orderBy: { id: 'asc' } },
      audit: { orderBy: { id: 'desc' }, take: 50 },
    },
  })
}

/** GET /api/mrd/documents/[id] — full document detail with files, versions and audit. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })

  const document = await loadDocument(documentId, access.hospitalId)
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!(await canAccessMrdDocument(access, document))) {
    return NextResponse.json({ success: false, message: 'You do not have access to this document' }, { status: 403 })
  }

  // Every open is audited: for medical records the read trail matters as much
  // as the write trail. Fire-and-forget so a logging failure never blocks care.
  recordMrdAudit({
    hospitalId: access.hospitalId,
    documentId,
    action: 'document.view',
    description: `Opened ${document.document_no}`,
    actorId: access.userId,
    actorName: access.userName,
    ip: requestIp(request),
    userAgent: request.headers.get('user-agent'),
  }).catch(() => null)

  const uploaderIds = Array.from(
    new Set([
      ...document.versions.map((version) => version.created_by),
      ...document.files.map((file) => file.uploaded_by),
    ].filter((id): id is number => Number.isInteger(id)))
  )

  const [category, subcategory, stage, folder, tags, uploaders] = await Promise.all([
    document.category_id ? prisma.mrd_category.findFirst({ where: { id: document.category_id, hospital_id: access.hospitalId } }) : null,
    document.subcategory_id ? prisma.mrd_subcategory.findFirst({ where: { id: document.subcategory_id, hospital_id: access.hospitalId } }) : null,
    document.stage_id ? prisma.mrd_stage.findFirst({ where: { id: document.stage_id, hospital_id: access.hospitalId } }) : null,
    document.folder_id ? prisma.mrd_folder.findFirst({ where: { id: document.folder_id, hospital_id: access.hospitalId } }) : null,
    prisma.mrd_tag.findMany({ where: { hospital_id: access.hospitalId, id: { in: document.tags.map((tag) => tag.tag_id) } } }),
    uploaderIds.length
      ? prisma.authentication.findMany({
          where: { UserId: { in: uploaderIds } },
          select: { UserId: true, UserName: true, display_name: true },
        })
      : Promise.resolve([]),
  ])
  const uploaderName = new Map(
    uploaders.map((user) => [user.UserId, user.display_name?.trim() || user.UserName || `User ${user.UserId}`])
  )

  return NextResponse.json({
    success: true,
    data: {
      ...document,
      category,
      subcategory,
      stage,
      folder,
      tagNames: tags,
      versions: document.versions.map((version) => ({
        ...version,
        uploaded_by_name: uploaderName.get(version.created_by) ?? null,
      })),
      files: document.files.map((file) => ({
        ...file,
        uploaded_by_name: uploaderName.get(file.uploaded_by) ?? null,
      })),
      canEdit: canEditDocument(access, document),
      canDelete: access.canDelete,
      canShare: access.canShare,
      canPreview: access.canPreview,
      canDownload: access.canDownload,
      canAi: access.canAi,
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}

/** PUT /api/mrd/documents/[id] — update metadata or archive/restore the document. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })

  const document = await prisma.mrd_document.findFirst({ where: { id: documentId, hospital_id: access.hospitalId } })
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!canEditDocument(access, document)) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const action = typeof body.action === 'string' ? body.action : ''

  if (action === 'archive' || action === 'unarchive' || action === 'restore') {
    if (action === 'restore' && !access.canTrash) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
    if (action !== 'restore' && !access.canArchive) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
    await prisma.mrd_document.update({
      where: { id: documentId },
      data:
        action === 'restore'
          ? { deleted_at: null, archived: false }
          : action === 'unarchive'
            ? { archived: false }
            : { archived: true },
    })
    await recordMrdAudit({
      hospitalId: access.hospitalId,
      documentId,
      action: `document.${action}`,
      description: `${action} ${document.document_no}`,
      actorId: access.userId,
      actorName: access.userName,
      ip: requestIp(request),
      userAgent: request.headers.get('user-agent'),
    })
    return NextResponse.json({ success: true, message: `Document ${action}d` })
  }

  const tagIds = parseIdList(body.tag_ids)
  const data: Record<string, unknown> = {
    name: optionalText(String(body.name ?? document.name), 255) ?? document.name,
    description: body.description === undefined ? document.description : optionalText(String(body.description), 4000),
    category_id: body.category_id === undefined ? document.category_id : optionalInt(String(body.category_id)),
    subcategory_id: body.subcategory_id === undefined ? document.subcategory_id : optionalInt(String(body.subcategory_id)),
    stage_id: body.stage_id === undefined ? document.stage_id : optionalInt(String(body.stage_id)),
    folder_id: body.folder_id === undefined ? document.folder_id : optionalInt(String(body.folder_id)),
    assign_to: body.assign_to === undefined ? document.assign_to : optionalInt(String(body.assign_to)),
    patient_registration_id: body.patient_registration_id === undefined ? document.patient_registration_id : optionalText(String(body.patient_registration_id), 50),
    admission_id: body.admission_id === undefined ? document.admission_id : optionalText(String(body.admission_id), 50),
    case_id: body.case_id === undefined ? document.case_id : optionalText(String(body.case_id), 50),
    expires_at: body.expires_at === undefined ? document.expires_at : dateOnly(optionalText(String(body.expires_at), 30)),
    restricted: body.restricted === undefined ? document.restricted : body.restricted === true,
    legal_hold: body.legal_hold === undefined ? document.legal_hold : body.legal_hold === true,
    watermark_enabled: body.watermark_enabled === undefined ? document.watermark_enabled : body.watermark_enabled === true,
    updated_at: new Date(),
  }

  await prisma.$transaction(async (tx) => {
    await tx.mrd_document.update({ where: { id: documentId }, data })
    if (body.tag_ids !== undefined) {
      await tx.mrd_document_tag.deleteMany({ where: { document_id: documentId, hospital_id: access.hospitalId } })
      if (tagIds.length) {
        const valid = await tx.mrd_tag.findMany({ where: { hospital_id: access.hospitalId, id: { in: tagIds } }, select: { id: true } })
        if (valid.length) {
          await tx.mrd_document_tag.createMany({
            data: valid.map((tag) => ({ document_id: documentId, tag_id: tag.id, hospital_id: access.hospitalId })),
            skipDuplicates: true,
          })
        }
      }
    }
    await recordMrdAudit({
      hospitalId: access.hospitalId,
      documentId,
      action: 'document.update',
      description: `Updated ${document.document_no} metadata`,
      actorId: access.userId,
      actorName: access.userName,
      ip: requestIp(request),
      userAgent: request.headers.get('user-agent'),
    }, tx)
  })

  return NextResponse.json({ success: true, message: 'Document updated' })
}

/** DELETE /api/mrd/documents/[id] — move to trash, or permanently delete with ?permanent=1. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })

  const document = await prisma.mrd_document.findFirst({ where: { id: documentId, hospital_id: access.hospitalId } })
  if (!document) return NextResponse.json({ success: false, message: 'Document not found' }, { status: 404 })
  if (!canEditDocument(access, document)) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  if (document.legal_hold) return NextResponse.json({ success: false, message: 'This document is under legal hold' }, { status: 409 })

  const permanent = request.nextUrl.searchParams.get('permanent') === '1'
  if (permanent) {
    if (!access.canDelete) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
    if (!document.deleted_at) {
      return NextResponse.json({ success: false, message: 'Move the document to trash before permanently deleting it' }, { status: 409 })
    }
    const files = await prisma.mrd_document_file.findMany({ where: { document_id: documentId }, select: { storage_key: true } })
    await prisma.mrd_document.delete({ where: { id: documentId } })
    for (const file of files) await deleteMrdFile(file.storage_key)
    await recordMrdAudit({
      hospitalId: access.hospitalId,
      documentId: null,
      action: 'document.permanent_delete',
      description: `Permanently deleted ${document.document_no} · ${document.name}`,
      actorId: access.userId,
      actorName: access.userName,
      ip: requestIp(request),
      userAgent: request.headers.get('user-agent'),
    })
    return NextResponse.json({ success: true, message: 'Document permanently deleted' })
  }

  if (!access.canTrash) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  await prisma.mrd_document.update({ where: { id: documentId }, data: { deleted_at: new Date() } })
  await recordMrdAudit({
    hospitalId: access.hospitalId,
    documentId,
    action: 'document.trash',
    description: `Moved ${document.document_no} to trash`,
    actorId: access.userId,
    actorName: access.userName,
    ip: requestIp(request),
    userAgent: request.headers.get('user-agent'),
  })
  return NextResponse.json({ success: true, message: 'Document moved to trash' })
}
