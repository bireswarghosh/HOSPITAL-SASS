import { NextResponse, type NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { logApiError } from '@/lib/api-log'
import { getReviewSubmissions } from '@/lib/review-social'

/** GET /api/review-social/submissions?page&limit — visitor review submissions report. */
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
    const data = await getReviewSubmissions(
      tenant.hospitalId,
      Number(sp.get('page') ?? 1),
      Number(sp.get('limit') ?? 20),
    )
    return NextResponse.json({ success: true, data })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Review submissions read failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to load submissions' }, { status: 500 })
  }
}
