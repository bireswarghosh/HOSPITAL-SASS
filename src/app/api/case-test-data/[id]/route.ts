import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

/** `PUT /api/case-test-data/[id]` — updates a saved descriptive report. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const rowId = Number(id)
  if (!Number.isInteger(rowId) || rowId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const html = typeof body?.htmlContent === 'string' ? body.htmlContent : ''
  const pathologistId =
    body?.pathologistId === undefined || body?.pathologistId === null || body?.pathologistId === ''
      ? null
      : Number(body.pathologistId)
  if (!html.trim() || html.length > 500000) {
    return NextResponse.json({ success: false, message: 'Report content is required' }, { status: 400 })
  }
  try {
    const existing = await prisma.case_test_data.findFirst({
      where: { id: rowId, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Report not found' }, { status: 404 })
    }
    await prisma.case_test_data.update({
      where: { id: rowId },
      data: {
        html_content: html,
        pathologist_id: Number.isInteger(pathologistId) ? (pathologistId as number) : null,
      },
    })
    return NextResponse.json({ success: true, message: 'Report updated successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'case-test-data update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update report' }, { status: 500 })
  }
}
