import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { applyDietDocumentMargins, ensureDietChartTables } from '@/lib/diet-chart'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function PUT(request: NextRequest, ctx: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await ctx.params
  const tplId = parseInt(id, 10)
  if (!Number.isFinite(tplId)) {
    return NextResponse.json({ success: false, message: 'Invalid template id' }, { status: 400 })
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const title = body.title !== undefined ? String(body.title).trim().slice(0, 255) : null
  const topMarginMode =
    body.top_margin_mode !== undefined
      ? body.top_margin_mode === 'letterhead'
        ? 'letterhead'
        : 'standard'
      : null
  const isDefault = body.is_default !== undefined ? (body.is_default ? 1 : 0) : null
  const htmlContent = body.html_content !== undefined ? String(body.html_content) : null

  try {
    await ensureDietChartTables(tenant.hospitalId)
    await prisma.$transaction(
      async (tx) => {
        if (isDefault === 1) {
          await tx.$executeRawUnsafe(
            `UPDATE "diet_chart_templates" SET "is_default" = 0 WHERE "hospital_id" = $1::integer AND "id" <> $2::integer`,
            tenant.hospitalId,
            tplId
          )
        }
        await tx.$executeRawUnsafe(
          `UPDATE "diet_chart_templates"
              SET "title" = COALESCE($1, "title"),
                  "top_margin_mode" = COALESCE($2, "top_margin_mode"),
                  "is_default" = COALESCE($3::integer, "is_default"),
                  "html_content" = COALESCE($4, "html_content"),
                  "updated_at" = CURRENT_TIMESTAMP
            WHERE "id" = $5::integer AND "hospital_id" = $6::integer`,
          title,
          topMarginMode,
          isDefault,
          htmlContent,
          tplId,
          tenant.hospitalId
        )
      },
      { maxWait: 10000, timeout: 20000 }
    )

    if (topMarginMode) {
      const rows = await prisma.$queryRawUnsafe<{ google_doc_id: string | null }[]>(
        `SELECT "google_doc_id" FROM "diet_chart_templates" WHERE "id" = $1::integer AND "hospital_id" = $2::integer LIMIT 1`,
        tplId,
        tenant.hospitalId
      )
      if (rows[0]?.google_doc_id) {
        await applyDietDocumentMargins(rows[0].google_doc_id, topMarginMode).catch(() => {})
      }
    }

    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('diet-chart-docs template update error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}

export async function DELETE(_request: NextRequest, ctx: Ctx) {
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
    const cntRows = await prisma.$queryRawUnsafe<{ c: number }[]>(
      `SELECT COUNT(*)::integer AS c FROM "diet_chart_templates" WHERE "hospital_id" = $1::integer`,
      tenant.hospitalId
    )
    if ((cntRows[0]?.c ?? 0) <= 1) {
      return NextResponse.json(
        { success: false, message: 'Cannot delete the last template.' },
        { status: 400 }
      )
    }

    const deleted = await prisma.$executeRawUnsafe(
      `DELETE FROM "diet_chart_templates" WHERE "id" = $1::integer AND "hospital_id" = $2::integer`,
      tplId,
      tenant.hospitalId
    )
    if (deleted === 0) {
      return NextResponse.json({ success: false, message: 'Template not found.' }, { status: 404 })
    }
    return NextResponse.json({ success: true, message: 'Template deleted successfully.' })
  } catch (e) {
    console.error('diet-chart-docs template delete error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}
