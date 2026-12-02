import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

/**
 * Descriptive-test report documents (Legacy `CaseTestDataModal`, backed by
 * `GET/POST /case-test-data`). Stores the rich-HTML report per case+test.
 * Google-Docs sync from legacy is not ported; the HTML document itself is.
 */

/** `GET /api/case-test-data?caseId=&testId=` — latest saved report, if any. */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const sp = request.nextUrl.searchParams
  const caseId = (sp.get('caseId') ?? '').trim()
  const testId = (sp.get('testId') ?? '').trim()
  if (!caseId || !testId) {
    return NextResponse.json({ success: false, message: 'caseId and testId are required' }, { status: 400 })
  }
  try {
    const row = await prisma.case_test_data.findFirst({
      where: { case_id: caseId, test_id: testId, hospital_id: session.hospitalId },
      orderBy: { id: 'desc' },
    })
    return NextResponse.json({ success: true, data: row })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/case-test-data',
      status: 500,
      message: e instanceof Error ? e.message : 'case-test-data read failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to load report' }, { status: 500 })
  }
}

/** `POST /api/case-test-data` — saves a new report revision. */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const caseId = typeof body?.caseId === 'string' ? body.caseId.trim() : ''
  const testId = body?.testId === undefined || body?.testId === null ? '' : String(body.testId).trim()
  const html = typeof body?.htmlContent === 'string' ? body.htmlContent : ''
  const pathologistId =
    body?.pathologistId === undefined || body?.pathologistId === null || body?.pathologistId === ''
      ? null
      : Number(body.pathologistId)
  if (!caseId || !testId) {
    return NextResponse.json({ success: false, message: 'caseId and testId are required' }, { status: 400 })
  }
  if (!html.trim() || html.length > 500000) {
    return NextResponse.json({ success: false, message: 'Report content is required' }, { status: 400 })
  }
  try {
    const created = await prisma.case_test_data.create({
      data: {
        case_id: caseId,
        test_id: testId,
        html_content: html,
        pathologist_id: Number.isInteger(pathologistId) ? (pathologistId as number) : null,
        hospital_id: session.hospitalId,
      },
    })
    return NextResponse.json(
      { success: true, message: 'Report saved successfully', data: { id: created.id } },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'case-test-data save failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to save report' }, { status: 500 })
  }
}
