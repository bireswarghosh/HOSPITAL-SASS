import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'
import { verifyMrdAuditChain } from '@/lib/mrd/audit'
import { mrdStorageInfo } from '@/lib/mrd/storage'

export const dynamic = 'force-dynamic'

/** GET /api/mrd/reports — compliance stats, expiry alerts and audit integrity. */
export async function GET() {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  // Superadmin only: the report names expiring documents and replays audit
  // entries, which is registry-wide viewing by another name.
  if (!access.canViewAll) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })

  const soon = new Date(Date.now() + 30 * 86400000)
  const [active, archived, trashed, held, expiring, storage, auditCount, audit, recentAudit] = await Promise.all([
    prisma.mrd_document.count({ where: { hospital_id: access.hospitalId, deleted_at: null, archived: false } }),
    prisma.mrd_document.count({ where: { hospital_id: access.hospitalId, deleted_at: null, archived: true } }),
    prisma.mrd_document.count({ where: { hospital_id: access.hospitalId, deleted_at: { not: null } } }),
    prisma.mrd_document.count({ where: { hospital_id: access.hospitalId, legal_hold: true, deleted_at: null } }),
    prisma.mrd_document.findMany({
      where: { hospital_id: access.hospitalId, deleted_at: null, expires_at: { not: null, lte: soon } },
      orderBy: { expires_at: 'asc' },
      take: 25,
      select: { id: true, document_no: true, name: true, expires_at: true, category_id: true },
    }),
    prisma.mrd_document_file.aggregate({ where: { hospital_id: access.hospitalId }, _count: { id: true }, _sum: { size_bytes: true } }),
    prisma.mrd_document_audit.count({ where: { hospital_id: access.hospitalId } }),
    verifyMrdAuditChain(access.hospitalId),
    prisma.mrd_document_audit.findMany({ where: { hospital_id: access.hospitalId }, orderBy: { id: 'desc' }, take: 20 }),
  ])
  const categoryIds = expiring.map((doc) => doc.category_id).filter((id): id is number => Boolean(id))
  const categories = categoryIds.length ? await prisma.mrd_category.findMany({ where: { hospital_id: access.hospitalId, id: { in: categoryIds } }, select: { id: true, title: true } }) : []
  const categoryById = new Map(categories.map((category) => [category.id, category.title]))

  return NextResponse.json({
    success: true,
    data: {
      stats: {
        active,
        archived,
        trashed,
        held,
        files: storage._count.id,
        storageBytes: storage._sum.size_bytes ?? 0,
        auditCount,
      },
      integrity: audit,
      storage: mrdStorageInfo(),
      expiring: expiring.map((doc) => ({ ...doc, category: doc.category_id ? categoryById.get(doc.category_id) ?? null : null })),
      recentAudit,
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}
