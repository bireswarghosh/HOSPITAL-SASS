import { NextResponse, after } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { extractDocumentText } from '@/lib/mrd/extraction'
import { storeMrdFile, deleteMrdFile } from '@/lib/mrd/storage'
import { dateOnly, nextMrdDocumentNo, optionalInt, optionalText, parseIdList, requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

/**
 * GET /api/mrd/documents
 * Tenant-scoped document list. Supports q, status=active|archive|trash|all,
 * mine=1, category_id, subcategory_id, stage_id, folder_id, tag_id, page, limit.
 */
export async function GET(request: NextRequest) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const sp = request.nextUrl.searchParams
  const q = (sp.get('q') ?? '').trim()
  const status = sp.get('status') ?? 'active'
  const mine = sp.get('mine') === '1'
  const page = Math.max(1, Number(sp.get('page') ?? 1) || 1)
  const limit = Math.min(100, Math.max(1, Number(sp.get('limit') ?? 25) || 25))
  const categoryId = optionalInt(sp.get('category_id'))
  const subcategoryId = optionalInt(sp.get('subcategory_id'))
  const stageId = optionalInt(sp.get('stage_id'))
  const folderId = optionalInt(sp.get('folder_id'))
  const tagId = optionalInt(sp.get('tag_id'))

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const accessFilter = access.canViewAll && !mine
    ? {}
    : mine
      ? { created_by: access.userId }
      : {
          OR: [
            { created_by: access.userId },
            {
              shares: {
                some: {
                  hospital_id: access.hospitalId,
                  user_id: access.userId,
                  AND: [
                    { OR: [{ start_date: null }, { start_date: { lte: today } }] },
                    { OR: [{ end_date: null }, { end_date: { gte: today } }] },
                  ],
                },
              },
            },
          ],
        }
  const searchFilter = q
    ? {
        OR: [
          { name: { contains: q, mode: 'insensitive' as const } },
          { document_no: { contains: q, mode: 'insensitive' as const } },
          { description: { contains: q, mode: 'insensitive' as const } },
          { extracted_text: { contains: q, mode: 'insensitive' as const } },
          { patient_registration_id: { contains: q, mode: 'insensitive' as const } },
          { admission_id: { contains: q, mode: 'insensitive' as const } },
          { case_id: { contains: q, mode: 'insensitive' as const } },
        ],
      }
    : {}
  const where = {
    hospital_id: access.hospitalId,
    AND: [accessFilter, searchFilter],
    ...(status === 'trash' ? { deleted_at: { not: null } } : { deleted_at: null }),
    ...(status === 'archive' ? { archived: true } : status === 'active' ? { archived: false } : {}),
    ...(categoryId ? { category_id: categoryId } : {}),
    ...(subcategoryId ? { subcategory_id: subcategoryId } : {}),
    ...(stageId ? { stage_id: stageId } : {}),
    ...(folderId ? { folder_id: folderId } : {}),
    ...(tagId ? { tags: { some: { tag_id: tagId } } } : {}),
  }

  const [documents, total, categories, subcategories, stages, folders, tags] = await Promise.all([
    prisma.mrd_document.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        versions: { where: { current: true }, select: { id: true, version_no: true }, take: 1 },
        _count: { select: { files: true, versions: true, tags: true } },
      },
    }),
    prisma.mrd_document.count({ where }),
    prisma.mrd_category.findMany({ where: { hospital_id: access.hospitalId }, select: { id: true, title: true } }),
    prisma.mrd_subcategory.findMany({ where: { hospital_id: access.hospitalId }, select: { id: true, category_id: true, title: true } }),
    prisma.mrd_stage.findMany({ where: { hospital_id: access.hospitalId }, select: { id: true, title: true, color: true } }),
    prisma.mrd_folder.findMany({ where: { hospital_id: access.hospitalId }, select: { id: true, name: true } }),
    prisma.mrd_tag.findMany({ where: { hospital_id: access.hospitalId }, select: { id: true, title: true } }),
  ])

  const links = await prisma.mrd_document_tag.findMany({
    where: { hospital_id: access.hospitalId, document_id: { in: documents.map((document) => document.id) } },
  })

  const categoryById = new Map(categories.map((row) => [row.id, row.title]))
  const subcategoryById = new Map(subcategories.map((row) => [row.id, row.title]))
  const stageById = new Map(stages.map((row) => [row.id, row]))
  const folderById = new Map(folders.map((row) => [row.id, row.name]))
  const tagById = new Map(tags.map((row) => [row.id, row.title]))
  const tagsByDocument = new Map<number, string[]>()
  for (const link of links) {
    const list = tagsByDocument.get(link.document_id) ?? []
    const name = tagById.get(link.tag_id)
    if (name) list.push(name)
    tagsByDocument.set(link.document_id, list)
  }

  return NextResponse.json({
    success: true,
    data: documents.map((document) => ({
      ...document,
      category: document.category_id ? categoryById.get(document.category_id) ?? null : null,
      subcategory: document.subcategory_id ? subcategoryById.get(document.subcategory_id) ?? null : null,
      stage: document.stage_id ? stageById.get(document.stage_id) ?? null : null,
      folder: document.folder_id ? folderById.get(document.folder_id) ?? null : null,
      tagNames: tagsByDocument.get(document.id) ?? [],
    })),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    access: { canCreate: access.canCreate, canManage: access.canManage, canDelete: access.canDelete, canViewAll: access.canViewAll },
  }, { headers: { 'Cache-Control': 'no-store' } })
}

/**
 * POST /api/mrd/documents
 * multipart/form-data: name, description, category_id, subcategory_id, stage_id,
 * folder_id, assign_to, patient_registration_id, admission_id, case_id,
 * expires_at, restricted, tag_ids, files[].
 */
export async function POST(request: NextRequest) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!access.canCreate) return NextResponse.json({ success: false, message: 'You do not have permission to create documents' }, { status: 403 })

  const form = await request.formData().catch(() => null)
  if (!form) return NextResponse.json({ success: false, message: 'Invalid form data' }, { status: 400 })

  const name = optionalText(form.get('name'), 255)
  if (!name) return NextResponse.json({ success: false, message: 'Document name is required' }, { status: 400 })

  const files = [...form.getAll('files'), ...form.getAll('document')].filter((value): value is File => value instanceof File && value.size > 0)
  if (!files.length) return NextResponse.json({ success: false, message: 'At least one file is required' }, { status: 400 })
  if (files.length > 20) return NextResponse.json({ success: false, message: 'A document can have at most 20 files' }, { status: 400 })

  const stored: Awaited<ReturnType<typeof storeMrdFile>>[] = []
  try {
    for (const file of files) stored.push(await storeMrdFile(access.hospitalId, file))
  } catch (error) {
    for (const item of stored) await deleteMrdFile(item.storageKey)
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : 'Upload failed' }, { status: 400 })
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const setting = await tx.mrd_setting.findUnique({ where: { hospital_id: access.hospitalId } })
      const documentNo = await nextMrdDocumentNo(tx, access.hospitalId, setting?.document_prefix || 'MRD-')

      const document = await tx.mrd_document.create({
        data: {
          hospital_id: access.hospitalId,
          document_no: documentNo,
          name,
          description: optionalText(form.get('description'), 4000),
          category_id: optionalInt(form.get('category_id')),
          subcategory_id: optionalInt(form.get('subcategory_id')),
          stage_id: optionalInt(form.get('stage_id')),
          folder_id: optionalInt(form.get('folder_id')),
          assign_to: optionalInt(form.get('assign_to')),
          patient_registration_id: optionalText(form.get('patient_registration_id'), 50),
          admission_id: optionalText(form.get('admission_id'), 50),
          case_id: optionalText(form.get('case_id'), 50),
          expires_at: dateOnly(optionalText(form.get('expires_at'), 30)),
          restricted: form.get('restricted') === 'true' || form.get('restricted') === '1',
          legal_hold: form.get('legal_hold') === 'true' || form.get('legal_hold') === '1',
          watermark_enabled: form.get('watermark_enabled') === 'true' || form.get('watermark_enabled') === '1',
          created_by: access.userId,
          created_by_name: access.userName,
        },
      })

      const version = await tx.mrd_document_version.create({
        data: {
          hospital_id: access.hospitalId,
          document_id: document.id,
          version_no: 1,
          note: 'Initial upload',
          current: true,
          created_by: access.userId,
        },
      })

      await tx.mrd_document_file.createMany({
        data: stored.map((file) => ({
          hospital_id: access.hospitalId,
          document_id: document.id,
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

      const tagIds = parseIdList(form.get('tag_ids'))
      if (tagIds.length) {
        const validTags = await tx.mrd_tag.findMany({ where: { hospital_id: access.hospitalId, id: { in: tagIds } }, select: { id: true } })
        if (validTags.length) {
          await tx.mrd_document_tag.createMany({
            data: validTags.map((tag) => ({ document_id: document.id, tag_id: tag.id, hospital_id: access.hospitalId })),
            skipDuplicates: true,
          })
        }
      }

      await recordMrdAudit({
        hospitalId: access.hospitalId,
        documentId: document.id,
        action: 'document.create',
        description: `Created ${documentNo} · ${name} with ${stored.length} file(s)`,
        actorId: access.userId,
        actorName: access.userName,
        ip: requestIp(request),
        userAgent: request.headers.get('user-agent'),
      }, tx)

      return { document, version, files: stored.length }
    }, { timeout: 120_000 })

    after(() => extractDocumentText(result.document.id, access.hospitalId).catch(() => undefined))
    return NextResponse.json({ success: true, data: result, message: 'Document created' }, { status: 201 })
  } catch (error) {
    for (const item of stored) await deleteMrdFile(item.storageKey)
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : 'Could not create document' }, { status: 500 })
  }
}
