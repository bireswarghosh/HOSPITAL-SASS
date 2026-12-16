import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const referalId = new URL(request.url).searchParams.get('referalId')
  const params = referalId ? [session.hospitalId, parseInt(referalId, 10)] : [session.hospitalId]
  const where = referalId ? ' WHERE ctr."hospital_id" = $1 AND ctr."ReferalId" = $2' : ' WHERE ctr."hospital_id" = $1'
  const sql = `
    SELECT ctr."Id" as id,
           ctr."ReferalId",
           ctr."TestId" as test_id,
           ctr."Percent" as percent,
           ctr."Rate" as rate,
           ctr."CreatedAt",
           r."Referal" as referal_name,
           t."Test",
           t."Rate" as test_default_rate,
           d."Department",
           sd."SubDepartment"
    FROM companytestrate ctr
    LEFT JOIN referal r ON ctr."ReferalId" = r."ReferalId" AND r."hospital_id" = ctr."hospital_id"
    LEFT JOIN test t ON ctr."TestId" = t."TestId" AND t."hospital_id" = ctr."hospital_id"
    LEFT JOIN department d ON t."SubDepartmentId" = d."DepartmentId" AND d."hospital_id" = ctr."hospital_id"
    LEFT JOIN subdepartment sd ON t."SubDepartmentId" = sd."SubDepartmentId" AND sd."hospital_id" = ctr."hospital_id"
    ${where}
    ORDER BY ctr."Id" DESC
  `
  const rows = await prisma.$queryRawUnsafe(sql, ...params)
  return NextResponse.json({ success: true, data: rows })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const b = (await request.json().catch(() => null)) ?? {}
  const ReferalId = parseInt(String(b.referalId), 10)
  const TestId = parseInt(String(b.testId), 10)
  const Percent = Number(b.percent ?? 0)
  const Rate = Number(b.rate ?? 0)
  if (!ReferalId || !TestId || Number.isNaN(Percent) || Number.isNaN(Rate)) {
    return NextResponse.json({ success: false, error: 'referalId, testId, percent, rate are required' }, { status: 400 })
  }
  const existing = await prisma.$queryRawUnsafe<{ Id: number }[]>(
    `SELECT "Id" FROM companytestrate WHERE "ReferalId" = $1 AND "TestId" = $2 AND "hospital_id" = $3::integer LIMIT 1`,
    ReferalId,
    TestId,
    session.hospitalId
  )
  if (existing.length > 0) {
    await prisma.$executeRawUnsafe(
      `UPDATE companytestrate SET "Percent" = $1, "Rate" = $2 WHERE "Id" = $3 AND "hospital_id" = $4::integer`,
      Percent,
      Rate,
      existing[0].Id,
      session.hospitalId
    )
    return NextResponse.json({ success: true, message: 'Updated successfully', id: existing[0].Id })
  }
  const created = await prisma.$queryRawUnsafe<{ Id: number }[]>(
    `INSERT INTO companytestrate ("ReferalId", "TestId", "Percent", "Rate", "hospital_id") VALUES ($1, $2, $3, $4, $5::integer) RETURNING "Id"`,
    ReferalId,
    TestId,
    Percent,
    Rate,
    session.hospitalId
  )
  return NextResponse.json({ success: true, message: 'Created successfully', id: created[0].Id }, { status: 201 })
}