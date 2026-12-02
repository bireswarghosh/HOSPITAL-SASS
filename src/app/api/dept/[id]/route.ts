import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

type DeptRow = {
  DepartmentId: number | null
  Department: string | null
  DepShName: string | null
  BP: number | null
  hospital_id: number | null
}

function shape(row: DeptRow) {
  return {
    id: row.DepartmentId,
    name: row.Department ?? '',
    shortName: row.DepShName,
    bp: row.BP,
  }
}

async function findRow(id: number, hospitalId: number) {
  const rows = await prisma.$queryRaw<DeptRow[]>`
    SELECT "DepartmentId", "Department", "DepShName", "BP", "hospital_id"
      FROM "department"
     WHERE "DepartmentId" = ${id}
       AND ("hospital_id" = ${hospitalId}::integer OR "hospital_id" IS NULL)
     LIMIT 1
  `
  return rows[0] ?? null
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }
  const existing = await findRow(id, tenant.hospitalId)
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })

  const body = (await request.json().catch(() => null)) as
    | { name?: string; Department?: string; shortName?: string; DepShName?: string; bp?: number | string }
    | null
  const name = body?.name ?? body?.Department ?? existing.Department ?? ''
  const shortName =
    body?.shortName ?? body?.DepShName ?? existing.DepShName ?? null
  const bp = Number(body?.bp ?? existing.BP ?? 0) || 0

  const rows = await prisma.$queryRaw<DeptRow[]>`
    UPDATE "department"
       SET "Department" = ${String(name).slice(0, 50)},
           "DepShName" = ${shortName ? String(shortName).slice(0, 5) : null},
           "BP" = ${bp},
           "hospital_id" = COALESCE("hospital_id", ${tenant.hospitalId}::integer)
     WHERE "DepartmentId" = ${id}
     RETURNING "DepartmentId", "Department", "DepShName", "BP", "hospital_id"
  `
  return NextResponse.json({ success: true, data: shape(rows[0]) })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }
  const existing = await findRow(id, tenant.hospitalId)
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })

  await prisma.$executeRaw`
    DELETE FROM "department"
     WHERE "DepartmentId" = ${id}
       AND ("hospital_id" = ${tenant.hospitalId}::integer OR "hospital_id" IS NULL)
  `
  return NextResponse.json({ success: true })
}
