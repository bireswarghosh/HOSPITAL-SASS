import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { getDrive } from '@/lib/google-docs'
import { ensureDietChartTables, resolveDefaultTemplateId } from '@/lib/diet-chart'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const admitionId = String(body.admitionId ?? '').trim()
  const docId = body.docId ? String(body.docId).trim() : null

  if (!admitionId) {
    return NextResponse.json({ success: false, message: 'admitionId is required.' }, { status: 400 })
  }

  try {
    await ensureDietChartTables(tenant.hospitalId)
    let resolvedTplId = body.templateId ? parseInt(String(body.templateId), 10) : 0
    if (!resolvedTplId) {
      resolvedTplId = await resolveDefaultTemplateId(tenant.hospitalId)
    }

    if (docId) {
      const driveRes = await getDrive()
      if (driveRes.ok) {
        await driveRes.drive.files.delete({ fileId: docId }).catch(() => {})
      }
    }

    await prisma.$executeRawUnsafe(
      `UPDATE "patient_diet_charts"
          SET "google_doc_id" = NULL, "html_content" = NULL, "updated_at" = CURRENT_TIMESTAMP
        WHERE "hospital_id" = $1::integer AND "admition_id" = $2 AND "template_id" = $3::integer`,
      tenant.hospitalId,
      admitionId,
      resolvedTplId
    )
    return NextResponse.json({
      success: true,
      message: 'Patient diet chart cleared successfully.',
    })
  } catch (e) {
    console.error('diet-chart-docs patient delete error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}
