import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'
import { bannerToDataUrl } from '@/lib/banner-upload'

/**
 * `GET /api/app-banners` — all banners, sort order then newest.
 * (Legacy: `GET /app-banners` → `{ success, data }`.)
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const banners = await prisma.appointment_booking_app_banners.findMany({
      where: { hospital_id: session.hospitalId },
      orderBy: [{ sort_order: 'asc' }, { created_at: 'desc' }],
    })
    return NextResponse.json({ success: true, data: banners })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/app-banners',
      status: 500,
      message: e instanceof Error ? e.message : 'Banner list failed',
    })
    return NextResponse.json({ success: false, message: 'Banner list failed' }, { status: 500 })
  }
}

function asInt(v: FormDataEntryValue | null, fallback: number): number {
  if (v === null || v === '') return fallback
  const n = Number(v)
  return Number.isInteger(n) ? n : fallback
}

/**
 * `POST /api/app-banners` — multipart `title`, `description`, `is_active`,
 * `sort_order` + required `banner_image` file (stored as a data URL).
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const form = await request.formData()
    const file = form.get('banner_image')
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { success: false, message: 'Banner image is required' },
        { status: 400 }
      )
    }
    let imageUrl: string
    try {
      imageUrl = await bannerToDataUrl(file)
    } catch (err) {
      return NextResponse.json(
        { success: false, message: err instanceof Error ? err.message : 'Invalid image' },
        { status: 400 }
      )
    }
    const banner = await prisma.appointment_booking_app_banners.create({
      data: {
        hospital_id: session.hospitalId,
        title: String(form.get('title') ?? '').slice(0, 255) || null,
        description: String(form.get('description') ?? '') || null,
        image_url: imageUrl,
        is_active: asInt(form.get('is_active'), 1),
        sort_order: asInt(form.get('sort_order'), 0),
      },
    })
    return NextResponse.json(
      { success: true, message: 'Banner uploaded successfully', banner },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Banner upload failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to upload banner' }, { status: 500 })
  }
}
