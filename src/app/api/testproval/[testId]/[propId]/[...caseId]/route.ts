import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ testId: string; propId: string; caseId: string[] }> }

/**
 * `PUT /api/testproval/[testId]/[propId]/[...caseId]` — updates one
 * test-property value row.
 * (Legacy: `PUT /testproval/:testId/:propId/:caseId` with the same payload
 * as POST. CaseIds contain `/`, hence the catch-all segment.)
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { testId: testIdRaw, propId: propIdRaw, caseId: caseSegments } = await params
  const testId = Number(testIdRaw)
  const propId = Number(propIdRaw)
  const caseId = (caseSegments ?? []).join('/')
  if (!caseId || !Number.isInteger(testId) || !Number.isInteger(propId)) {
    return NextResponse.json({ success: false, message: 'Invalid case, test or property id' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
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
      return NextResponse.json({ success: false, message: 'Result row not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, message: 'Result updated successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'testproval update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update result' }, { status: 500 })
  }
}
