import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * Backs the Department picker on the Dept Wise Test Report.
 *
 * Legacy built the list by calling `GET /subdepartment` and de-duplicating the
 * `Department` name off each row - see
 * `templates/DiagnosisMaster/report/DeptWiseTestReport.jsx`:
 *
 *   subDepts.forEach((sd) => { if (sd.Department && !seen.has(sd.Department)) ... })
 *
 * Legacy's `/subdepartment` controller joins `subdepartment` to `department` and
 * returns the department name per row, so the same derivation is done here in
 * one query instead of a round trip plus a client-side loop.
 *
 * `GET /api/subdept` now reads the real `subdepartment` table, but this endpoint
 * still exists because it returns each sub-department already joined to its
 * department name in one query, which is exactly what the report picker needs.
 *
 * `department` and `subdepartment` are tenant-owned tables in this schema - both
 * carry a `hospital_id` column - so both are scoped to the caller's hospital
 * here. The join keeps its `hospital_id` predicate on the `department` side
 * because a subdepartment row is only meaningful with its own department.
 */

export const dynamic = 'force-dynamic'

type Row = { Department: string | null; DepartmentId: number | null }

export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const rows = await prisma.$queryRawUnsafe<Row[]>(
    `SELECT d."Department", d."DepartmentId"
     FROM "subdepartment" sd
     JOIN "department" d ON d."DepartmentId" = sd."DepartmentId"
     WHERE d."Department" IS NOT NULL
       AND btrim(d."Department") <> ''
       AND sd."hospital_id" = $1::integer
       AND d."hospital_id" = $1::integer
     ORDER BY d."Department" ASC`,
    session.hospitalId
  )

  // Legacy kept only the first row seen for a given name, so two department ids
  // sharing one name collapse to a single entry. Matched here rather than with
  // SQL DISTINCT, which would return both.
  const seen = new Set<string>()
  const data: Array<{ Department: string; DepartmentId: number | null }> = []
  for (const row of rows) {
    const name = row.Department ?? ''
    if (seen.has(name)) continue
    seen.add(name)
    data.push({ Department: name, DepartmentId: row.DepartmentId })
  }

  return NextResponse.json({ success: true, count: data.length, data })
}
