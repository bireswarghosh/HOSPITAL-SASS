import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { getGoogleStatus } from '@/lib/google-docs'
import {
  DEFAULT_DIET_CHART_HTML,
  ensureDietChartTables,
  type DietChartTemplateRow,
} from '@/lib/diet-chart'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  try {
    await ensureDietChartTables(tenant.hospitalId)
    const [rows, googleStatus] = await Promise.all([
      prisma.$queryRawUnsafe<DietChartTemplateRow[]>(
        `SELECT * FROM "diet_chart_templates"
          WHERE "hospital_id" = $1::integer
          ORDER BY "is_default" DESC, "id" ASC`,
        tenant.hospitalId
      ),
      getGoogleStatus().catch(() => ({ connected: false })),
    ])
    return NextResponse.json({
      success: true,
      data: rows,
      googleConnected: Boolean(googleStatus.connected),
    })
  } catch (e) {
    console.error('diet-chart-docs templates list error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const title = String(body.title ?? '').trim()
  if (!title) {
    return NextResponse.json({ success: false, message: 'title is required.' }, { status: 400 })
  }
  const topMarginMode = body.top_margin_mode === 'letterhead' ? 'letterhead' : 'standard'
  const isDefault = Boolean(body.is_default)
  const htmlContent =
    typeof body.html_content === 'string' && body.html_content.trim()
      ? body.html_content
      : DEFAULT_DIET_CHART_HTML

  try {
    await ensureDietChartTables(tenant.hospitalId)
    const inserted = await prisma.$transaction(
      async (tx) => {
        if (isDefault) {
          await tx.$executeRawUnsafe(
            `UPDATE "diet_chart_templates" SET "is_default" = 0 WHERE "hospital_id" = $1::integer`,
            tenant.hospitalId
          )
        }
        const rows = await tx.$queryRawUnsafe<{ id: number }[]>(
          `INSERT INTO "diet_chart_templates" ("hospital_id", "title", "top_margin_mode", "is_default", "html_content")
           VALUES ($1::integer, $2, $3, $4::integer, $5)
           RETURNING "id"`,
          tenant.hospitalId,
          title.slice(0, 255),
          topMarginMode,
          isDefault ? 1 : 0,
          htmlContent
        )
        return rows[0]?.id
      },
      { maxWait: 10000, timeout: 20000 }
    )
    return NextResponse.json({ success: true, data: { id: inserted } }, { status: 201 })
  } catch (e) {
    console.error('diet-chart-docs template create error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}
