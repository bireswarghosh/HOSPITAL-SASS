import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

async function packageId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

function cleanStringList(value: unknown, maxItems = 50, maxLen = 200): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems)
}

function parsePrice(value: unknown): number | null | { error: string } {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return { error: 'Price must be a non-negative number' }
  return Math.round(n * 100) / 100
}

/**
 * `PUT /api/nursing/packages/[id]` — partial JSON update mirroring the legacy
 * endpoint. Only keys present in the body are written.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await packageId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid package id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_nursing_packages.findFirst({ where: { id, hospital_id: session.hospitalId } })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Package not found' }, { status: 404 })
    }
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const has = (k: string) => body !== null && Object.prototype.hasOwnProperty.call(body, k)
    const data: Record<string, unknown> = {}

    if (has('nursing_category_id')) {
      const categoryId = Number(body?.nursing_category_id)
      if (!Number.isInteger(categoryId) || categoryId <= 0) {
        return NextResponse.json({ success: false, message: 'Category is required' }, { status: 400 })
      }
      const category = await prisma.appointment_booking_app_nursing_category.findFirst({
        where: { id: categoryId, hospital_id: session.hospitalId },
        select: { id: true },
      })
      if (!category) {
        return NextResponse.json({ success: false, message: 'Category not found' }, { status: 404 })
      }
      data.nursing_category_id = categoryId
    }
    if (has('package_name')) {
      const name = typeof body?.package_name === 'string' ? body.package_name.trim() : ''
      if (!name) {
        return NextResponse.json({ success: false, message: 'Package name is required' }, { status: 400 })
      }
      data.package_name = name.slice(0, 100)
    }
    if (has('duration')) {
      data.duration =
        typeof body?.duration === 'string' ? body.duration.trim().slice(0, 50) : ''
    }
    if (has('price')) {
      const price = parsePrice(body?.price)
      if (price !== null && typeof price === 'object') {
        return NextResponse.json({ success: false, message: price.error }, { status: 400 })
      }
      data.price = price
    }
    if (has('description')) {
      data.description =
        typeof body?.description === 'string' && body.description.trim() !== ''
          ? body.description.trim()
          : null
    }
    if (has('service_type')) data.service_type = JSON.stringify(cleanStringList(body?.service_type))
    if (has('overview_points')) data.overview_points = JSON.stringify(cleanStringList(body?.overview_points))

    const pkg = await prisma.appointment_booking_app_nursing_packages.update({
      where: { id },
      data: data as never,
    })
    return NextResponse.json({ success: true, message: 'Package updated successfully', package: pkg })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Nursing package update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update package' }, { status: 500 })
  }
}

/** `DELETE /api/nursing/packages/[id]` — removes the package row. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await packageId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid package id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_nursing_packages.findFirst({
      where: { id, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Package not found' }, { status: 404 })
    }
    await prisma.appointment_booking_app_nursing_packages.delete({ where: { id } })
    return NextResponse.json({ success: true, message: 'Deleted successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Nursing package delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to delete package' }, { status: 500 })
  }
}
