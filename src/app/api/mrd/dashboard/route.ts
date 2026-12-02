import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'

export const dynamic = 'force-dynamic'

/**
 * GET /api/mrd/dashboard
 * Live MRD KPIs for the current hospital. Own-document users only see their
 * own counts; managers/admins see the whole tenant.
 */
export async function GET() {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const ownScope = access.canViewAll ? {} : { created_by: access.userId }

  const [documents, archived, trashed, categories, folders, tags, versions, files, recent, storage] =
    await Promise.all([
      prisma.mrd_document.count({ where: { hospital_id: access.hospitalId, deleted_at: null, archived: false, ...ownScope } }),
      prisma.mrd_document.count({ where: { hospital_id: access.hospitalId, deleted_at: null, archived: true, ...ownScope } }),
      prisma.mrd_document.count({ where: { hospital_id: access.hospitalId, deleted_at: { not: null }, ...ownScope } }),
      prisma.mrd_category.count({ where: { hospital_id: access.hospitalId } }),
      prisma.mrd_folder.count({ where: { hospital_id: access.hospitalId } }),
      prisma.mrd_tag.count({ where: { hospital_id: access.hospitalId } }),
      prisma.mrd_document_version.count({ where: { hospital_id: access.hospitalId } }),
      prisma.mrd_document_file.aggregate({
        where: { hospital_id: access.hospitalId },
        _count: { id: true },
        _sum: { size_bytes: true },
      }),
      prisma.mrd_document.findMany({
        where: { hospital_id: access.hospitalId, deleted_at: null, archived: false, ...ownScope },
        orderBy: { created_at: 'desc' },
        take: 6,
        select: {
          id: true,
          document_no: true,
          name: true,
          created_at: true,
          created_by_name: true,
          archived: true,
          category_id: true,
        },
      }),
      prisma.mrd_document_file.aggregate({
        where: { hospital_id: access.hospitalId },
        _sum: { size_bytes: true },
      }),
    ])

  const categoryNames = categories
    ? await prisma.mrd_category.findMany({
        where: { hospital_id: access.hospitalId, id: { in: recent.map((doc) => doc.category_id).filter((id): id is number => Boolean(id)) } },
        select: { id: true, title: true },
      })
    : []
  const categoryById = new Map(categoryNames.map((category) => [category.id, category.title]))

  return NextResponse.json({
    success: true,
    data: {
      documents,
      archived,
      trashed,
      categories,
      folders,
      tags,
      versions,
      files: files._count.id,
      storageBytes: storage._sum.size_bytes ?? 0,
      recent: recent.map((doc) => ({ ...doc, category: doc.category_id ? categoryById.get(doc.category_id) ?? null : null })),
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}
