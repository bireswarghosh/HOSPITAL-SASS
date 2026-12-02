import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import {
  deleteLines,
  findDuplicateDpackage,
  lineLookupIds,
  readLines,
  replaceLines,
  sanitizeDpackage,
  sanitizeLines,
} from '@/lib/dpackage-fields'

type Ctx = { params: Promise<{ id: string }> }

async function resolve(id: string) {
  const DpackageId = Number(id)
  if (!Number.isInteger(DpackageId)) return { error: 'Invalid package id', status: 400 as const }
  return { DpackageId }
}

export async function GET(_request: NextRequest, { params }: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  const { id } = await params
  const r = await resolve(id)
  if ('error' in r) return NextResponse.json({ success: false, error: r.error }, { status: r.status })

  try {
    const row = await prisma.dpackage.findFirst({
      where: { DpackageId: r.DpackageId, hospital_id: tenant.hospitalId },
    })
    if (!row) return NextResponse.json({ success: false, error: 'Package not found' }, { status: 404 })

    const [items, sub] = await Promise.all([
      readLines(r.DpackageId, tenant.hospitalId),
      row.SubDepartmentId != null
        ? prisma.subdepartment.findUnique({
            where: { SubDepartmentId: row.SubDepartmentId, hospital_id: tenant.hospitalId },
            select: { SubDepartment: true },
          })
        : Promise.resolve(null),
    ])

    return NextResponse.json({
      success: true,
      data: {
        ...row,
        SubDepartment: sub?.SubDepartment ?? null,
        items,
        ItemCount: items.length,
      },
    })
  } catch (e) {
    console.error('dpackage get error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  const { id } = await params
  const r = await resolve(id)
  if ('error' in r) return NextResponse.json({ success: false, error: r.error }, { status: r.status })

  const body = await request.json().catch(() => null)
  const parsed = await sanitizeDpackage(body, tenant.hospitalId)
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 })
  const { fields } = parsed

  try {
    const exists = await prisma.dpackage.findFirst({
      where: { DpackageId: r.DpackageId, hospital_id: tenant.hospitalId },
      select: { DpackageId: true },
    })
    if (!exists) return NextResponse.json({ success: false, error: 'Package not found' }, { status: 404 })

    const duplicate = await findDuplicateDpackage(fields.Dpackage, tenant.hospitalId, r.DpackageId)
    if (duplicate) {
      return NextResponse.json(
        { success: false, error: `Package "${fields.Dpackage}" already exists` },
        { status: 409 }
      )
    }

    // Untouched keys become undefined and Prisma omits them, so a partial
    // update cannot wipe the rate or sub-department.
    const data: { Dpackage: string; Rate?: number | null; SubDepartmentId?: number | null } = {
      Dpackage: fields.Dpackage,
    }
    if (fields.Rate !== undefined) data.Rate = fields.Rate
    if (fields.SubDepartmentId !== undefined) data.SubDepartmentId = fields.SubDepartmentId

    const itemsProvided = Object.prototype.hasOwnProperty.call(body ?? {}, 'items')
    const row = await prisma.$transaction(async (tx) => {
      const updated = await tx.dpackage.update({ where: { DpackageId: r.DpackageId, hospital_id: tenant.hospitalId }, data })
      if (itemsProvided) {
        const { validTestIds, validProfileIds } = await lineLookupIds(tenant.hospitalId)
        const linesResult = sanitizeLines(
          (body as Record<string, unknown>)?.items,
          validTestIds,
          validProfileIds
        )
        if (!linesResult.ok) throw new PackageLineError(linesResult.error)
        await replaceLines(r.DpackageId, tenant.hospitalId, linesResult.lines, tx)
      }
      return updated
    })

    return NextResponse.json({
      success: true,
      data: row,
      message: 'Package updated successfully',
    })
  } catch (e) {
    if (e instanceof PackageLineError) {
      return NextResponse.json({ success: false, error: e.message }, { status: 400 })
    }
    console.error('dpackage update error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

class PackageLineError extends Error {}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  const { id } = await params
  const r = await resolve(id)
  if ('error' in r) return NextResponse.json({ success: false, error: r.error }, { status: r.status })

  try {
    const exists = await prisma.dpackage.findFirst({
      where: { DpackageId: r.DpackageId, hospital_id: tenant.hospitalId },
      select: { DpackageId: true, Dpackage: true },
    })
    if (!exists) return NextResponse.json({ success: false, error: 'Package not found' }, { status: 404 })

    // No other table references a DpackageId, so the package and its own
    // dpackageprofiletest lines are removed together in one transaction.
    await prisma.$transaction(async (tx) => {
      await deleteLines(r.DpackageId, tenant.hospitalId)
      await tx.dpackage.delete({ where: { DpackageId: r.DpackageId, hospital_id: tenant.hospitalId } })
    })

    return NextResponse.json({ success: true, message: 'Package deleted successfully' })
  } catch (e) {
    console.error('dpackage delete error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
