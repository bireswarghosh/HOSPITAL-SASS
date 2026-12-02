import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'
import { bannerToDataUrl } from '@/lib/banner-upload'

type Ctx = { params: Promise<{ id: string }> }

async function bannerId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

function asInt(v: FormDataEntryValue | null): number | undefined {
  if (v === null || v === '') return undefined
  const n = Number(v)
  return Number.isInteger(n) ? n : undefined
}

/**
 * `PUT /api/app-banners/[id]` — multipart partial update; a new
 * `banner_image` replaces the stored data URL, otherwise it is kept.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await bannerId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid banner id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_banners.findFirst({
      where: { id, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Banner not found' }, { status: 404 })
    }
    const form = await request.formData()
    const data: Prisma.appointment_booking_app_bannersUncheckedUpdateInput = {}
    if (form.get('title') !== null) {
      data.title = String(form.get('title')).slice(0, 255) || null
    }
    if (form.get('description') !== null) {
      data.description = String(form.get('description')) || null
    }
    const isActive = asInt(form.get('is_active'))
    if (isActive !== undefined) data.is_active = isActive
    const sortOrder = asInt(form.get('sort_order'))
    if (sortOrder !== undefined) data.sort_order = sortOrder
    const file = form.get('banner_image')
    if (file instanceof File && file.size > 0) {
      try {
        data.image_url = await bannerToDataUrl(file)
      } catch (err) {
        return NextResponse.json(
          { success: false, message: err instanceof Error ? err.message : 'Invalid image' },
          { status: 400 }
        )
      }
    }
    const banner = await prisma.appointment_booking_app_banners.update({ where: { id }, data })
    return NextResponse.json({ success: true, message: 'Banner updated successfully', banner })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Banner update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update banner' }, { status: 500 })
  }
}

/** `DELETE /api/app-banners/[id]` — removes the banner. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await bannerId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid banner id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_banners.findFirst({
      where: { id, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Banner not found' }, { status: 404 })
    }
    await prisma.appointment_booking_app_banners.delete({ where: { id } })
    return NextResponse.json({ success: true, message: 'Banner deleted successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Banner delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to delete banner' }, { status: 500 })
  }
}
