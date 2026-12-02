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

/**
 * Sub-department master (the real `subdepartment` table). Previously an
 * in-memory placeholder that lost every row on restart and was invisible to
 * other server processes.
 */
export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const rows = await prisma.$queryRaw<SubDeptRow[]>`
    SELECT "SubDepartmentId", "SubDepartment", "DepartmentId", "SpRemTag", "hospital_id"
      FROM "subdepartment"
     WHERE "hospital_id" = ${tenant.hospitalId}::integer OR "hospital_id" IS NULL
     ORDER BY "SubDepartmentId" ASC
  `
  return NextResponse.json({ success: true, data: rows.map(shape) })
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = (await request.json().catch(() => null)) as
    | { name?: string; SubDepartment?: string; departmentId?: number; DepartmentId?: number }
    | null
  const name = String(body?.name ?? body?.SubDepartment ?? '').trim()
  if (!name) return NextResponse.json({ success: false, message: 'Name required' }, { status: 400 })

  try {
    const rows = await prisma.$queryRaw<{ nid: number }[]>`
      SELECT COALESCE(MAX("SubDepartmentId"), 0) + 1 AS nid FROM "subdepartment"
    `
    const id = Number(rows[0]?.nid ?? 1)
    const departmentId = Number(body?.departmentId ?? body?.DepartmentId ?? 0) || null
    const created = await prisma.$queryRaw<SubDeptRow[]>`
      INSERT INTO "subdepartment" ("SubDepartmentId", "SubDepartment", "DepartmentId", "hospital_id")
      VALUES (${id}, ${name.slice(0, 50)}, ${departmentId}, ${tenant.hospitalId}::integer)
      RETURNING "SubDepartmentId", "SubDepartment", "DepartmentId", "SpRemTag", "hospital_id"
    `
    return NextResponse.json({ success: true, data: shape(created[0]) }, { status: 201 })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to create sub-department' },
      { status: 500 }
    )
  }
}
