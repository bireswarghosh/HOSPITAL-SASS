import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { logApiError } from '@/lib/api-log'
import {
  getReviewSocialForHospital,
  saveReviewSocialForHospital,
} from '@/lib/review-social'

/** GET /api/review-social — this hospital's public review/social profile. */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'No hospital bound to session' }, { status: 400 })
  }
  try {
    const data = await getReviewSocialForHospital(tenant.hospitalId)
    if (!data) {
      return NextResponse.json({ success: false, message: 'Hospital not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, data: data.profile })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/review-social',
      status: 500,
      message: e instanceof Error ? e.message : 'Review social read failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to load profile' }, { status: 500 })
  }
}

/** PUT /api/review-social — save Google review + Facebook/Instagram/YouTube links. */
export async function PUT(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'No hospital bound to session' }, { status: 400 })
  }
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, message: 'Request body must be JSON' }, { status: 400 })
    }
    const saved = await saveReviewSocialForHospital(tenant.hospitalId, body)
    return NextResponse.json({ success: true, message: 'Profile saved', data: saved })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Review social save failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to save profile' }, { status: 500 })
  }
}
