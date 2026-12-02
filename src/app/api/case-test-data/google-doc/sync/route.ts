import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { exportDocAsHtml } from '@/lib/google-docs'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/case-test-data/google-doc/sync` — pulls the current Google Doc
 * content back into `case_test_data.html_content` (Google has no push
 * channel, so the screen calls this when the popup closes or on demand —
 * same pattern as TestMaster's doc sync).
 */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const caseId = typeof body?.caseId === 'string' ? body.caseId.trim() : ''
  const testId = body?.testId === undefined || body?.testId === null ? '' : String(body.testId).trim()
  if (!caseId || !testId) {
    return NextResponse.json({ success: false, message: 'caseId and testId are required' }, { status: 400 })
  }
  try {
    const saved = await prisma.case_test_data.findFirst({
      where: { case_id: caseId, test_id: testId, hospital_id: tenant.hospitalId },
      orderBy: { id: 'desc' },
    })
    if (!saved?.google_doc_id) {
      return NextResponse.json({ success: false, message: 'No Google Doc linked yet' }, { status: 404 })
    }
    const html = await exportDocAsHtml(saved.google_doc_id)
    await prisma.case_test_data.update({
      where: { id: saved.id },
      data: { html_content: html },
    })
    return NextResponse.json({ success: true, message: 'Google Docs changes saved', reportId: saved.id })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Google sync failed'
    return NextResponse.json({ success: false, message }, { status: 502 })
  }
}
