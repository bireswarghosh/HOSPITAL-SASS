import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

/**
 * `POST /api/testproval` — saves one test-property value row.
 * (Legacy: `POST /testproval` with `{CaseId, TestId, TestPropertyId,
 * TestProVal, BarCodeNo, LISVal, Alart}`.)
 *
 * `testproval` has no unique key, so this upserts in two steps scoped to the
 * hospital: UPDATE the matching row, INSERT when none matched. That keeps
 * LaboratoryQuery's "Save results" idempotent however often it is pressed.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const caseId = typeof body?.CaseId === 'string' ? body.CaseId.trim() : ''
  const testId = Number(body?.TestId)
  const propId = Number(body?.TestPropertyId)
  if (!caseId) return NextResponse.json({ success: false, message: 'CaseId is required' }, { status: 400 })
  if (!Number.isInteger(testId) || !Number.isInteger(propId)) {
    return NextResponse.json({ success: false, message: 'TestId and TestPropertyId are required' }, { status: 400 })
  }
  const value = body?.TestProVal === undefined || body?.TestProVal === null ? null : String(body.TestProVal).slice(0, 100)
  const barcode = body?.BarCodeNo === undefined || body?.BarCodeNo === null ? null : String(body.BarCodeNo).slice(0, 50)
  const lis = body?.LISVal === undefined || body?.LISVal === null ? null : String(body.LISVal)
  const alert = body?.Alart === undefined || body?.Alart === null ? null : String(body.Alart).slice(0, 2)

  try {
    const updated = (await prisma.$executeRawUnsafe(
      `UPDATE "testproval" SET "TestProVal" = $1, "BarCodeNo" = $2, "LISVal" = $3, "Alart" = $4
        WHERE "CaseId" = $5 AND "TestId" = $6::integer AND "TestPropertyId" = $7::integer
          AND "hospital_id" = $8::integer`,
      value,
      barcode,
      lis,
      alert,
      caseId,
      testId,
      propId,
      session.hospitalId
    )) as unknown as number
    if (Number(updated) === 0) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "testproval" ("CaseId", "TestId", "TestPropertyId", "TestProVal", "BarCodeNo", "LISVal", "Alart", "hospital_id")
         VALUES ($1, $2::integer, $3::integer, $4, $5, $6, $7, $8::integer)`,
        caseId,
        testId,
        propId,
        value,
        barcode,
        lis,
        alert,
        session.hospitalId
      )
    }
    return NextResponse.json({ success: true, message: 'Result saved successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'testproval save failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to save result' }, { status: 500 })
  }
}
