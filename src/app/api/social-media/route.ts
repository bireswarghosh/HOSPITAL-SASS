import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

function parsePayload(body: Record<string, unknown> | null) {
  const platform_name = typeof body?.platform_name === 'string' ? body.platform_name.trim().slice(0, 100) : ''
  const platform_url = typeof body?.platform_url === 'string' ? body.platform_url.trim().slice(0, 500) : ''
  const icon_name =
    typeof body?.icon_name === 'string' && body.icon_name.trim() !== ''
      ? body.icon_name.trim().slice(0, 100)
      : null
  const rawOrder = body?.sort_order
  const sort_order =
    rawOrder === null || rawOrder === undefined || rawOrder === ''
      ? 0
      : Number(rawOrder)
  const rawActive = body?.is_active
  const is_active = rawActive === 0 || rawActive === false || rawActive === '0' ? 0 : 1
  return { platform_name, platform_url, icon_name, sort_order, is_active }
}

/**
 * `GET /api/social-media` — booking-app social links, sort order first.
 * (Legacy table: `appointment_booking_app_social_media`.)
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const rows = await prisma.appointment_booking_app_social_media.findMany({
      where: { hospital_id: session.hospitalId },
      orderBy: [{ sort_order: 'asc' }, { id: 'asc' }],
    })
    return NextResponse.json({ success: true, data: rows })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/social-media',
      status: 500,
      message: e instanceof Error ? e.message : 'Social media read failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to load social links' }, { status: 500 })
  }
}

/** `POST /api/social-media` — adds a platform link. */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const data = parsePayload(body)
    if (!data.platform_name) {
      return NextResponse.json({ success: false, message: 'Platform name is required' }, { status: 400 })
    }
    if (!data.platform_url) {
      return NextResponse.json({ success: false, message: 'Platform URL is required' }, { status: 400 })
    }
    try {
      new URL(data.platform_url)
    } catch {
      return NextResponse.json({ success: false, message: 'Platform URL must be a valid URL' }, { status: 400 })
    }
    if (!Number.isInteger(data.sort_order) || data.sort_order < 0) {
      return NextResponse.json({ success: false, message: 'Sort order must be a number >= 0' }, { status: 400 })
    }
    const created = await prisma.appointment_booking_app_social_media.create({
      data: { ...data, hospital_id: session.hospitalId },
    })
    return NextResponse.json(
      { success: true, message: 'Social link added successfully', data: created },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Social media create failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to add social link' }, { status: 500 })
  }
}
