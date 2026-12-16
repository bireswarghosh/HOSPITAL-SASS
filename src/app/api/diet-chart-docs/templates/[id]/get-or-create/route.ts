import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { ensureMasterDietTemplateDoc } from '@/lib/diet-chart'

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
    const res = await ensureMasterDietTemplateDoc(tenant.hospitalId, tplId)
    return NextResponse.json({ success: true, docId: res.docId, data: res })
  } catch (e) {
    console.error('diet-chart-docs get-or-create error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}
