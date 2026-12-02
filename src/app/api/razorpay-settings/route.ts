import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

/**
 * `GET /api/razorpay-settings` — the single booking-app Razorpay row.
 * (Legacy table: `appointment_booking_app_rozerpaysecrect`.)
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const row = await prisma.appointment_booking_app_rozerpaysecrect.findFirst({
      orderBy: { id: 'asc' },
    })
    return NextResponse.json({
      success: true,
      data: row
        ? {
            id: row.id,
            razorpay_key: row.razorpay_key ?? '',
            razorpay_secret: row.razorpay_secret ?? '',
          }
        : null,
    })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/razorpay-settings',
      status: 500,
      message: e instanceof Error ? e.message : 'Razorpay settings read failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to load settings' }, { status: 500 })
  }
}

/**
 * `PUT /api/razorpay-settings` — upserts the single Razorpay row.
 * Both key and secret are required. Secrets are stored as-is (same as
 * the legacy screen) and only ever shown to authenticated hospital admins.
 */
export async function PUT(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const razorpay_key = typeof body?.razorpay_key === 'string' ? body.razorpay_key.trim() : ''
    const razorpay_secret = typeof body?.razorpay_secret === 'string' ? body.razorpay_secret.trim() : ''
    if (!razorpay_key) {
      return NextResponse.json({ success: false, message: 'Razorpay key is required' }, { status: 400 })
    }
    if (!razorpay_secret) {
      return NextResponse.json({ success: false, message: 'Razorpay secret is required' }, { status: 400 })
    }
    if (razorpay_key.length > 255 || razorpay_secret.length > 255) {
      return NextResponse.json({ success: false, message: 'Key or secret is too long' }, { status: 400 })
    }

    const existing = await prisma.appointment_booking_app_rozerpaysecrect.findFirst({
      orderBy: { id: 'asc' },
      select: { id: true },
    })
    const row = existing
      ? await prisma.appointment_booking_app_rozerpaysecrect.update({
          where: { id: existing.id },
          data: { razorpay_key, razorpay_secret },
        })
      : await prisma.appointment_booking_app_rozerpaysecrect.create({
          data: { razorpay_key, razorpay_secret },
        })
    return NextResponse.json({ success: true, message: 'Razorpay settings saved successfully', data: { id: row.id } })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Razorpay settings update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to save settings' }, { status: 500 })
  }
}
