import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

/**
 * `PUT /api/case-test-details` — stamps reporting fields on one case detail
 * line. LaboratoryQuery calls it after the first result save for a test
 * that has no ReportDate yet (legacy `PUT /case-dtl-01/:caseId/:testId`
 * with `{ ReportDate }` inside GeneralTestDrawer's create-all flow).
 */
export async function PUT(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const caseId = typeof body?.caseId === 'string' ? body.caseId.trim() : ''
  const testId = Number(body?.testId)
  if (!caseId || !Number.isInteger(testId)) {
    return NextResponse.json({ success: false, message: 'caseId and testId are required' }, { status: 400 })
  }
  const sets: string[] = []
  const params: unknown[] = []
  let idx = 1
  if (body?.reportDate !== undefined && body?.reportDate !== null && body?.reportDate !== '') {
    const d = new Date(typeof body.reportDate === 'string' && body.reportDate.length === 10 ? `${body.reportDate}T00:00:00` : String(body.reportDate))
    if (Number.isNaN(d.getTime())) {
      return NextResponse.json({ success: false, message: 'Invalid reportDate' }, { status: 400 })
    }
    params.push(d)
    sets.push(`"ReportDate" = $${idx}::timestamp`)
    idx += 1
  }
  if (sets.length === 0) {
    return NextResponse.json({ success: false, message: 'Nothing to update' }, { status: 400 })
  }
  try {
    await prisma.$executeRawUnsafe(
      `UPDATE "casedtl01" SET ${sets.join(', ')} WHERE "CaseId" = $${idx} AND "TestId"::int = $${idx + 1}::integer AND EXISTS (SELECT 1 FROM "case01" c WHERE c."CaseId" = "casedtl01"."CaseId" AND c."hospital_id" = $${idx + 2})`,
      ...params,
      caseId,
      testId,
      session.hospitalId
    )
    return NextResponse.json({ success: true, message: 'Test detail updated successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'case detail update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update test detail' }, { status: 500 })
  }
}
