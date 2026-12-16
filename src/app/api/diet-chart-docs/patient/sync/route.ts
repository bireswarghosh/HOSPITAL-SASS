import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession, getCurrentUser } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { exportDocAsHtml } from '@/lib/google-docs'
import {
  DEFAULT_DIET_CHART_HTML,
  ensureDietChartTables,
  resolveDefaultTemplateId,
} from '@/lib/diet-chart'

export const dynamic = 'force-dynamic'

/**
 * Syncs the patient diet chart from Google Docs OR saves offline HTML content
 * (and if neither Google Doc nor inline HTML is provided yet, seeds from the
 * selected template's HTML so instant editing & A4 printing always works).
 */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const admitionId = String(body.admitionId ?? '').trim()
  if (!admitionId) {
    return NextResponse.json({ success: false, message: 'admitionId is required.' }, { status: 400 })
  }
  const disCerId = body.disCerId ? String(body.disCerId).trim() : null
  const manualHtml = typeof body.htmlContent === 'string' ? body.htmlContent : null

  try {
    await ensureDietChartTables(tenant.hospitalId)
    let resolvedTplId = body.templateId ? parseInt(String(body.templateId), 10) : 0
    if (!resolvedTplId) {
      resolvedTplId = await resolveDefaultTemplateId(tenant.hospitalId)
    }

    const currentUser = await getCurrentUser()
    const userName = String(currentUser?.UserName ?? session.userName ?? '').trim() || null

    if (manualHtml !== null) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "patient_diet_charts"
           ("hospital_id", "admition_id", "template_id", "dis_cer_id", "html_content", "updated_by")
         VALUES ($1::integer, $2, $3::integer, $4, $5, $6)
         ON CONFLICT ("hospital_id", "admition_id", "template_id")
         DO UPDATE SET
           "dis_cer_id" = COALESCE(EXCLUDED."dis_cer_id", "patient_diet_charts"."dis_cer_id"),
           "html_content" = EXCLUDED."html_content",
           "updated_by" = EXCLUDED."updated_by",
           "updated_at" = CURRENT_TIMESTAMP`,
        tenant.hospitalId,
        admitionId,
        resolvedTplId,
        disCerId,
        manualHtml,
        userName
      )
      return NextResponse.json({
        success: true,
        data: { html_content: manualHtml, templateId: resolvedTplId },
        message: 'Patient diet chart saved successfully.',
      })
    }

    let resolvedDocId = body.docId ? String(body.docId).trim() : null
    if (!resolvedDocId) {
      const existing = await prisma.$queryRawUnsafe<{ google_doc_id: string | null }[]>(
        `SELECT "google_doc_id" FROM "patient_diet_charts"
          WHERE "hospital_id" = $1::integer AND "admition_id" = $2 AND "template_id" = $3::integer
          LIMIT 1`,
        tenant.hospitalId,
        admitionId,
        resolvedTplId
      )
      resolvedDocId = existing[0]?.google_doc_id ?? null
    }

    if (resolvedDocId) {
      const contentHtml = await exportDocAsHtml(resolvedDocId)
      await prisma.$executeRawUnsafe(
        `INSERT INTO "patient_diet_charts"
           ("hospital_id", "admition_id", "template_id", "google_doc_id", "dis_cer_id", "html_content", "updated_by")
         VALUES ($1::integer, $2, $3::integer, $4, $5, $6, $7)
         ON CONFLICT ("hospital_id", "admition_id", "template_id")
         DO UPDATE SET
           "html_content" = EXCLUDED."html_content",
           "updated_by" = EXCLUDED."updated_by",
           "updated_at" = CURRENT_TIMESTAMP`,
        tenant.hospitalId,
        admitionId,
        resolvedTplId,
        resolvedDocId,
        disCerId,
        contentHtml,
        userName
      )
      return NextResponse.json({
        success: true,
        data: { html_content: contentHtml, docId: resolvedDocId },
        message: 'Patient diet chart synchronized successfully.',
      })
    }

    // Fallback when no Google Doc is linked: initialize from the master template's HTML
    const tplRows = await prisma.$queryRawUnsafe<{ html_content: string | null }[]>(
      `SELECT "html_content" FROM "diet_chart_templates"
        WHERE "id" = $1::integer AND "hospital_id" = $2::integer
        LIMIT 1`,
      resolvedTplId,
      tenant.hospitalId
    )
    const seededHtml = tplRows[0]?.html_content || DEFAULT_DIET_CHART_HTML
    await prisma.$executeRawUnsafe(
      `INSERT INTO "patient_diet_charts"
         ("hospital_id", "admition_id", "template_id", "dis_cer_id", "html_content", "updated_by")
       VALUES ($1::integer, $2, $3::integer, $4, $5, $6)
       ON CONFLICT ("hospital_id", "admition_id", "template_id")
       DO UPDATE SET
         "html_content" = COALESCE(NULLIF("patient_diet_charts"."html_content", ''), EXCLUDED."html_content"),
         "updated_at" = CURRENT_TIMESTAMP`,
      tenant.hospitalId,
      admitionId,
      resolvedTplId,
      disCerId,
      seededHtml,
      userName
    )
    return NextResponse.json({
      success: true,
      data: { html_content: seededHtml, templateId: resolvedTplId },
      message: 'Initialized diet chart from hospital template.',
    })
  } catch (e) {
    console.error('diet-chart-docs patient sync error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}
