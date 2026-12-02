import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const caseId = searchParams.get('caseId')?.trim()
  const testId = searchParams.get('testId')?.trim()

  if (!caseId || !testId) {
    return NextResponse.json(
      { success: false, message: 'caseId and testId are required' },
      { status: 400 }
    )
  }

  const data = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT "CaseId", "TestId", "TestPropertyId", "TestProVal", "BarCodeNo", "LISVal", "Alart"
     FROM "testproval"
     WHERE "CaseId" = $1 AND "TestId" = $2::integer
       AND "hospital_id" = $3::integer
     ORDER BY "TestPropertyId" ASC`,
    caseId,
    Number(testId),
    session.hospitalId
  )
  return NextResponse.json({ success: true, data })
}