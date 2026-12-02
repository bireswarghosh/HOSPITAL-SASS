import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { applyRetention } from '@/lib/mrd/retention'
import { optionalInt, requestIp } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

/** GET /api/mrd/retention — policies, legal holds and expiring documents. */
export async function GET() {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const [policies, categories, held, expiring] = await Promise.all([
    prisma.mrd_retention_policy.findMany({ where: { hospital_id: access.hospitalId }, orderBy: { id: 'desc' } }),
    prisma.mrd_category.findMany({ where: { hospital_id: access.hospitalId }, orderBy: { title: 'asc' }, select: { id: true, title: true } }),
    prisma.mrd_document.count({ where: { hospital_id: access.hospitalId, legal_hold: true, deleted_at: null } }),
    prisma.mrd_document.findMany({
      where: { hospital_id: access.hospitalId, deleted_at: null, expires_at: { not: null, lte: new Date(Date.now() + 30 * 86400000) } },
      orderBy: { expires_at: 'asc' },
      take: 20,
      select: { id: true, document_no: true, name: true, expires_at: true },
    }),
  ])
  const categoryById = new Map(categories.map((category) => [category.id, category.title]))
  return NextResponse.json({
    success: true,
    data: {
      policies: policies.map((policy) => ({ ...policy, category: policy.category_id ? categoryById.get(policy.category_id) ?? null : null })),
      categories,
      held,
      expiring,
      canManage: access.canManage,
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}

/** POST /api/mrd/retention — create a policy. */
export async function POST(request: NextRequest) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!access.canManage) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const action = typeof body.action === 'string' ? body.action : ''
  const afterDays = Number(body.after_days)
  if (!['archive', 'trash'].includes(action) || !Number.isInteger(afterDays) || afterDays < 1 || afterDays > 36500) {
    return NextResponse.json({ success: false, message: 'Action and a valid number of days are required' }, { status: 400 })
  }
  const categoryId = optionalInt(String(body.category_id ?? ''))
  if (categoryId) {
    const category = await prisma.mrd_category.findFirst({ where: { id: categoryId, hospital_id: access.hospitalId } })
    if (!category) return NextResponse.json({ success: false, message: 'Category not found' }, { status: 404 })
  }
  const policy = await prisma.mrd_retention_policy.create({
    data: { hospital_id: access.hospitalId, category_id: categoryId, action, after_days: afterDays, active: true, created_by: access.userId },
  })
  return NextResponse.json({ success: true, data: policy }, { status: 201 })
}

/** DELETE /api/mrd/retention?id=... */
export async function DELETE(request: NextRequest) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!access.canManage) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  const id = Number(request.nextUrl.searchParams.get('id'))
  if (!Number.isInteger(id)) return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  await prisma.mrd_retention_policy.deleteMany({ where: { id, hospital_id: access.hospitalId } })
  return NextResponse.json({ success: true, message: 'Policy removed' })
}

/** PUT /api/mrd/retention — run active policies now. */
export async function PUT(request: NextRequest) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!access.canManage) return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  const policies = await prisma.mrd_retention_policy.findMany({ where: { hospital_id: access.hospitalId, active: true } })
  if (!policies.length) return NextResponse.json({ success: true, message: 'No active retention policies', data: { archived: 0, trashed: 0 } })
  const { archived, trashed } = await applyRetention(access.hospitalId)
  await recordMrdAudit({
    hospitalId: access.hospitalId, documentId: null, action: 'retention.run',
    description: `Retention run: ${archived} archived, ${trashed} moved to trash`,
    actorId: access.userId, actorName: access.userName, ip: requestIp(request), userAgent: request.headers.get('user-agent'),
  })
  return NextResponse.json({ success: true, message: `Retention run complete: ${archived} archived, ${trashed} trashed`, data: { archived, trashed } })
}
