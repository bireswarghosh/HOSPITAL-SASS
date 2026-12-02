import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

/** `PATCH /api/health-packages/[id]/toggle-status` — flips isActive. */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { id: rawId } = await params
  const id = Number(rawId)
  if (!Number.isInteger(id)) {
    return NextResponse.json({ success: false, message: 'Invalid package id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_health_packages.findFirst({
      where: { id, hospital_id: session.hospitalId },
      select: { id: true, isActive: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Package not found' }, { status: 404 })
    }
    const next = existing.isActive ? 0 : 1
    await prisma.appointment_booking_app_health_packages.update({
      where: { id },
      data: { isActive: next },
    })
    return NextResponse.json({
      success: true,
      message: next ? 'Package activated' : 'Package deactivated',
      isActive: next,
    })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Package status update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update status' }, { status: 500 })
  }
}
