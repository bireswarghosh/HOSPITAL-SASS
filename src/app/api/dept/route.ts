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

/**
 * Department master from the real `department` table (previously an in-memory
 * placeholder that vanished on restart).
 */
export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const rows = await prisma.$queryRaw<DeptRow[]>`
    SELECT "DepartmentId", "Department", "DepShName", "BP", "hospital_id"
      FROM "department"
     WHERE "hospital_id" = ${tenant.hospitalId}::integer OR "hospital_id" IS NULL
     ORDER BY "DepartmentId" ASC NULLS LAST
  `
  return NextResponse.json({ success: true, data: rows.map(shape) })
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = (await request.json().catch(() => null)) as
    | { name?: string; Department?: string; shortName?: string; DepShName?: string; bp?: number | string }
    | null
  const name = String(body?.name ?? body?.Department ?? '').trim()
  if (!name) return NextResponse.json({ success: false, message: 'Name required' }, { status: 400 })

  const rows = await prisma.$queryRaw<{ nid: number }[]>`
    SELECT COALESCE(MAX("DepartmentId"), 0) + 1 AS nid FROM "department"
  `
  const id = Number(rows[0]?.nid ?? 1)
  const shortName = String(body?.shortName ?? body?.DepShName ?? '').trim().slice(0, 5) || null
  const bp = Number(body?.bp ?? 0) || 0

  const created = await prisma.$queryRaw<DeptRow[]>`
    INSERT INTO "department" ("DepartmentId", "Department", "DepShName", "BP", "hospital_id")
    VALUES (${id}, ${name.slice(0, 50)}, ${shortName}, ${bp}, ${tenant.hospitalId}::integer)
    RETURNING "DepartmentId", "Department", "DepShName", "BP", "hospital_id"
  `
  return NextResponse.json({ success: true, data: shape(created[0]) }, { status: 201 })
}
