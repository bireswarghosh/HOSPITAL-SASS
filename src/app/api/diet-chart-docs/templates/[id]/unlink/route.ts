import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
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
    await prisma.$executeRawUnsafe(
      `UPDATE "diet_chart_templates" SET "google_doc_id" = NULL, "updated_at" = CURRENT_TIMESTAMP
        WHERE "id" = $1::integer AND "hospital_id" = $2::integer`,
      tplId,
      tenant.hospitalId
    )
    return NextResponse.json({ success: true, message: 'Google Doc unlinked successfully.' })
  } catch (e) {
    console.error('diet-chart-docs template unlink error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}
