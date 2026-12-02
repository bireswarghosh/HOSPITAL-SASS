import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id: rawId } = await params
  const id = parseInt(rawId, 10)
  const existingRows = await prisma.$queryRawUnsafe<{ ReferalId: number | null; TestId: number | null; Percent: number | null; Rate: number | null }[]>(
    `SELECT "ReferalId", "TestId", "Percent", "Rate" FROM companytestrate WHERE "Id" = $1 AND "hospital_id" = $2::integer LIMIT 1`,
    id,
    session.hospitalId
  )
  if (existingRows.length === 0) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }
  const existing = existingRows[0]
  const b = (await request.json().catch(() => null)) ?? {}
  const ReferalId = b.referalId !== undefined ? parseInt(String(b.referalId), 10) : existing.ReferalId
  const TestId = b.testId !== undefined ? parseInt(String(b.testId), 10) : existing.TestId
  const Percent = b.percent !== undefined ? Number(b.percent) : existing.Percent
  const Rate = b.rate !== undefined ? Number(b.rate) : existing.Rate
  if (!ReferalId || !TestId || Number.isNaN(Percent) || Number.isNaN(Rate)) {
    return NextResponse.json({ success: false, error: 'Valid referalId, testId, percent, rate are required' }, { status: 400 })
  }
  await prisma.$executeRawUnsafe(
    `UPDATE companytestrate SET "ReferalId" = $1, "TestId" = $2, "Percent" = $3, "Rate" = $4 WHERE "Id" = $5 AND "hospital_id" = $6::integer`,
    ReferalId,
    TestId,
    Percent,
    Rate,
    id,
    session.hospitalId
  )
  return NextResponse.json({ success: true, message: 'Updated successfully' })
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id: rawId } = await params
  const id = parseInt(rawId, 10)
  if (Number.isNaN(id)) {
    return NextResponse.json({ success: false, error: 'Valid id is required' }, { status: 400 })
  }
  const deleted = await prisma.$queryRawUnsafe<{ Id: number }[]>(
    `DELETE FROM companytestrate WHERE "Id" = $1 AND "hospital_id" = $2::integer RETURNING "Id"`,
    id,
    session.hospitalId
  )
  if (deleted.length === 0) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  }
  return NextResponse.json({ success: true, message: 'Deleted successfully' })
}