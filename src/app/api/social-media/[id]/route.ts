import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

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

/** `PUT /api/social-media/[id]` — updates a platform link. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params
  const rowId = Number(id)
  if (!Number.isInteger(rowId) || rowId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_social_media.findFirst({
      where: { id: rowId, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Social link not found' }, { status: 404 })
    }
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
    const updated = await prisma.appointment_booking_app_social_media.update({
      where: { id: rowId },
      data,
    })
    return NextResponse.json({ success: true, message: 'Social link updated successfully', data: updated })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Social media update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update social link' }, { status: 500 })
  }
}

/** `DELETE /api/social-media/[id]` — removes a platform link. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params
  const rowId = Number(id)
  if (!Number.isInteger(rowId) || rowId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_social_media.findFirst({
      where: { id: rowId, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Social link not found' }, { status: 404 })
    }
    await prisma.appointment_booking_app_social_media.delete({ where: { id: rowId } })
    return NextResponse.json({ success: true, message: 'Social link deleted successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Social media delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to delete social link' }, { status: 500 })
  }
}
