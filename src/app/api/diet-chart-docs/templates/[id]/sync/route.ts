import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { exportDocAsHtml } from '@/lib/google-docs'
import { ensureDietChartTables } from '@/lib/diet-chart'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(_request: NextRequest, ctx: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await ctx.params
  const tplId = parseInt(id, 10)
  if (!Number.isFinite(tplId)) {
    return NextResponse.json({ success: false, message: 'Invalid template id' }, { status: 400 })
  }

  try {
    await ensureDietChartTables(tenant.hospitalId)
    const rows = await prisma.$queryRawUnsafe<{ google_doc_id: string | null }[]>(
      `SELECT "google_doc_id" FROM "diet_chart_templates"
        WHERE "id" = $1::integer AND "hospital_id" = $2::integer
        LIMIT 1`,
      tplId,
      tenant.hospitalId
    )
    const docId = rows[0]?.google_doc_id
    if (!docId) {
      return NextResponse.json({ success: false, message: 'Template has no linked Google Doc.' }, { status: 404 })
    }
    const html = await exportDocAsHtml(docId)
    await prisma.$executeRawUnsafe(
      `UPDATE "diet_chart_templates" SET "html_content" = $1, "updated_at" = CURRENT_TIMESTAMP
        WHERE "id" = $2::integer AND "hospital_id" = $3::integer`,
      html,
      tplId,
      tenant.hospitalId
    )
    return NextResponse.json({ success: true, message: 'Template synchronized successfully.' })
  } catch (e) {
    console.error('diet-chart-docs template sync error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}
