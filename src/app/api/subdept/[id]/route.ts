import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

type SubDeptRow = {
  SubDepartmentId: number
  SubDepartment: string | null
  DepartmentId: number | null
  SpRemTag: number | null
  hospital_id: number | null
}

function shape(row: SubDeptRow) {
  return {
    id: row.SubDepartmentId,
    name: row.SubDepartment ?? '',
    departmentId: row.DepartmentId,
    spRemTag: row.SpRemTag,
  }
}

async function findRow(id: number, hospitalId: number) {
  const rows = await prisma.$queryRaw<SubDeptRow[]>`
    SELECT "SubDepartmentId", "SubDepartment", "DepartmentId", "SpRemTag", "hospital_id"
      FROM "subdepartment"
     WHERE "SubDepartmentId" = ${id}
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
    | { name?: string; SubDepartment?: string; departmentId?: number; DepartmentId?: number }
    | null
  const name = body?.name ?? body?.SubDepartment ?? existing.SubDepartment ?? ''
  const departmentId =
    Number(body?.departmentId ?? body?.DepartmentId ?? existing.DepartmentId ?? 0) || null

  const rows = await prisma.$queryRaw<SubDeptRow[]>`
    UPDATE "subdepartment"
       SET "SubDepartment" = ${String(name).slice(0, 50)},
           "DepartmentId" = ${departmentId},
           "hospital_id" = COALESCE("hospital_id", ${tenant.hospitalId}::integer)
     WHERE "SubDepartmentId" = ${id}
     RETURNING "SubDepartmentId", "SubDepartment", "DepartmentId", "SpRemTag", "hospital_id"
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

  try {
    await prisma.$executeRaw`
      DELETE FROM "subdepartment"
       WHERE "SubDepartmentId" = ${id}
         AND ("hospital_id" = ${tenant.hospitalId}::integer OR "hospital_id" IS NULL)
    `
    return NextResponse.json({ success: true })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to delete sub-department' },
      { status: 500 }
    )
  }
}
