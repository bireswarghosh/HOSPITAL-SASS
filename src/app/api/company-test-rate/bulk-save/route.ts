import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const b = (await request.json().catch(() => null)) ?? {}
  const data = Array.isArray(b.data) ? b.data : []
  if (data.length === 0) {
    return NextResponse.json({ success: false, message: 'No data provided' }, { status: 400 })
  }
  let saved = 0
  for (const item of data) {
    const ReferalId = parseInt(String(item.referalId), 10)
    const TestId = parseInt(String(item.testId), 10)
    const Percent = Number(item.percent ?? 0)
    const Rate = Number(item.rate ?? 0)
    if (!ReferalId || !TestId || Number.isNaN(Percent) || Number.isNaN(Rate)) continue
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
    } else {
      await prisma.$executeRawUnsafe(
        `INSERT INTO companytestrate ("ReferalId", "TestId", "Percent", "Rate", "hospital_id") VALUES ($1, $2, $3, $4, $5::integer)`,
        ReferalId,
        TestId,
        Percent,
        Rate,
        session.hospitalId
      )
    }
    saved++
  }
  return NextResponse.json({ success: true, message: `Saved ${saved} records successfully` })
}