import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const testId = searchParams.get('testId')?.trim()
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') ?? '50', 10) || 50))

  if (!testId) {
    return NextResponse.json({ success: false, message: 'testId is required' }, { status: 400 })
  }

  const data = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT "TestPropertyId", "TestId", "TestProperty", "Uom", "PropertyType",
            "ComMin", "ComMax", "MaleMin", "MaleMax", "FemaleMin", "FemaleMax",
            "ChildMin", "ChildMax", "Others"
     FROM "testproperty"
     WHERE "TestId" = $1::integer
       AND "hospital_id" = $2::integer
     ORDER BY "TestPropertyId" ASC
     LIMIT $3::integer OFFSET $4::integer`,
    Number(testId),
    session.hospitalId,
    limit,
    (page - 1) * limit
  )
  const totalRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
    `SELECT COUNT(*) AS total FROM "testproperty" WHERE "TestId" = $1::integer AND "hospital_id" = $2::integer`,
    Number(testId),
    session.hospitalId
  )
  const total = Number(totalRows[0]?.total ?? 0)

  return NextResponse.json({
    success: true,
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  })
}