import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { getEstimate } from '@/lib/test-estimate-history'

export const dynamic = 'force-dynamic'

/** Full line items for one saved estimate. Tenant-scoped: an id belonging to
 *  another hospital is reported as 404, not 403, so ids cannot be probed. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ estimateId: string }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { estimateId: raw } = await params
  const estimateId = Number(raw)
  if (!Number.isInteger(estimateId) || estimateId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid estimate id' }, { status: 400 })
  }

  try {
    const estimate = await getEstimate(estimateId, tenant.hospitalId)
    if (!estimate) {
      return NextResponse.json({ success: false, message: 'Estimate not found' }, { status: 404 })
    }
    return NextResponse.json(
      { success: true, data: estimate },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (e) {
    console.error('test-estimate detail error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
