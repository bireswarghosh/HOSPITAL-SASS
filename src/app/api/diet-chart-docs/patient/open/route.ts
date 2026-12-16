import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession, getCurrentUser } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { getDrive } from '@/lib/google-docs'
import {
  ensureDietChartTables,
  ensureMasterDietTemplateDoc,
  resolveDefaultTemplateId,
  setDietChartHeader,
} from '@/lib/diet-chart'

export const dynamic = 'force-dynamic'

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
  const forceRecreate = Boolean(body.forceRecreate)
  const currentUser = await getCurrentUser()
  const userName = String(body.userName ?? currentUser?.UserName ?? session.userName ?? '').trim() || null

  try {
    await ensureDietChartTables(tenant.hospitalId)
    let resolvedTplId = body.templateId ? parseInt(String(body.templateId), 10) : 0
    if (!resolvedTplId) {
      resolvedTplId = await resolveDefaultTemplateId(tenant.hospitalId)
    }

    const tplRows = await prisma.$queryRawUnsafe<{ top_margin_mode: string | null }[]>(
      `SELECT "top_margin_mode" FROM "diet_chart_templates"
        WHERE "id" = $1::integer AND "hospital_id" = $2::integer
        LIMIT 1`,
      resolvedTplId,
      tenant.hospitalId
    )
    const topMarginMode = tplRows[0]?.top_margin_mode || 'standard'

    const driveRes = await getDrive()
    if (!driveRes.ok) {
      return NextResponse.json({ success: false, message: driveRes.message }, { status: 400 })
    }
    const { drive } = driveRes

    const existing = await prisma.$queryRawUnsafe<
      { id: number; google_doc_id: string | null; dis_cer_id: string | null }[]
    >(
      `SELECT "id", "google_doc_id", "dis_cer_id" FROM "patient_diet_charts"
        WHERE "hospital_id" = $1::integer AND "admition_id" = $2 AND "template_id" = $3::integer
        LIMIT 1`,
      tenant.hospitalId,
      admitionId,
      resolvedTplId
    )

    if (existing[0]?.google_doc_id && !forceRecreate) {
      const existingDocId = existing[0].google_doc_id
      if (disCerId && disCerId !== existing[0].dis_cer_id) {
        setDietChartHeader(existingDocId, tenant.hospitalId, admitionId, disCerId, topMarginMode).catch(
          () => {}
        )
        await prisma.$executeRawUnsafe(
          `UPDATE "patient_diet_charts" SET "dis_cer_id" = $1, "updated_at" = CURRENT_TIMESTAMP
            WHERE "id" = $2::integer AND "hospital_id" = $3::integer`,
          disCerId,
          existing[0].id,
          tenant.hospitalId
        )
      }
      return NextResponse.json({ success: true, data: { id: existingDocId, existing: true } })
    }

    const master = await ensureMasterDietTemplateDoc(tenant.hospitalId, resolvedTplId)
    const admRows = await prisma.$queryRawUnsafe<
      { PatientName: string | null; AdmitionNo: string | null }[]
    >(
      `SELECT "PatientName", "AdmitionNo" FROM "admition"
        WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer
        LIMIT 1`,
      admitionId,
      tenant.hospitalId
    )
    if (!admRows[0]) {
      return NextResponse.json({ success: false, message: 'Admission not found' }, { status: 404 })
    }

    const pName = admRows[0].PatientName || 'Patient'
    const pAdmNo = admRows[0].AdmitionNo || admitionId

    const copyRes = await drive.files.copy({
      fileId: master.docId,
      requestBody: { name: `${pName} - ${pAdmNo} - Diet Chart` },
      fields: 'id, webViewLink',
    })
    const newDocId = copyRes.data.id
    if (!newDocId) {
      return NextResponse.json({ success: false, message: 'Google Drive copy failed.' }, { status: 500 })
    }

    await drive.permissions
      .create({
        fileId: newDocId,
        sendNotificationEmail: false,
        requestBody: { role: 'writer', type: 'anyone' },
      })
      .catch(() => {})

    await setDietChartHeader(newDocId, tenant.hospitalId, admitionId, disCerId, topMarginMode).catch(
      (e) => console.error('setDietChartHeader warning:', e)
    )

    await prisma.$executeRawUnsafe(
      `INSERT INTO "patient_diet_charts"
         ("hospital_id", "admition_id", "template_id", "google_doc_id", "dis_cer_id", "html_content", "updated_by")
       VALUES ($1::integer, $2, $3::integer, $4, $5, NULL, $6)
       ON CONFLICT ("hospital_id", "admition_id", "template_id")
       DO UPDATE SET
         "google_doc_id" = EXCLUDED."google_doc_id",
         "dis_cer_id" = EXCLUDED."dis_cer_id",
         "html_content" = NULL,
         "updated_by" = EXCLUDED."updated_by",
         "updated_at" = CURRENT_TIMESTAMP`,
      tenant.hospitalId,
      admitionId,
      resolvedTplId,
      newDocId,
      disCerId,
      userName
    )

    return NextResponse.json({
      success: true,
      data: { id: newDocId, webViewLink: copyRes.data.webViewLink },
    })
  } catch (e) {
    console.error('diet-chart-docs patient open error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}
