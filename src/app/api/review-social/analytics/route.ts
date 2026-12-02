import { NextResponse, type NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { logApiError } from '@/lib/api-log'
import { getProfileAnalytics } from '@/lib/review-social'

/** GET /api/review-social/analytics?days=7|30|90 or ?from=YYYY-MM-DD&to=YYYY-MM-DD. */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'No hospital bound to session' }, { status: 400 })
  }
  try {
    const sp = request.nextUrl.searchParams
    const data = await getProfileAnalytics(tenant.hospitalId, {
      days: Number(sp.get('days') ?? 30),
      from: sp.get('from') ?? undefined,
      to: sp.get('to') ?? undefined,
    })
    return NextResponse.json({ success: true, data })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Review analytics read failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to load analytics' }, { status: 500 })
  }
}
