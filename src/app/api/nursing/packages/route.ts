import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

/** String lists are stored as JSON text, exactly like the legacy backend. */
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
 * `GET /api/nursing/packages?categoryId=` — packages, newest first, with
 * their category name. (Legacy: `GET /nursing/packages/:categoryId` →
 * `{ success, packages }`.)
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const raw = request.nextUrl.searchParams.get('categoryId')
    const categoryId = raw === null || raw === '' ? null : Number(raw)
    if (categoryId !== null && (!Number.isInteger(categoryId) || categoryId <= 0)) {
      return NextResponse.json({ success: false, message: 'Invalid category id' }, { status: 400 })
    }
    const packages = await prisma.appointment_booking_app_nursing_packages.findMany({
      where: {
        hospital_id: session.hospitalId,
        ...(categoryId !== null ? { nursing_category_id: categoryId } : {}),
      },
      include: {
        appointment_booking_app_nursing_category: { select: { id: true, name: true } },
      },
      orderBy: { id: 'desc' },
    })
    return NextResponse.json({ success: true, packages })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/nursing/packages',
      status: 500,
      message: e instanceof Error ? e.message : 'Nursing package list failed',
    })
    return NextResponse.json({ success: false, message: 'Nursing package list failed' }, { status: 500 })
  }
}

/**
 * `POST /api/nursing/packages` — JSON body mirroring the legacy create
 * endpoint: `nursing_category_id` (required, must exist), `package_name`
 * (required), `duration`, `price`, `description`, `service_type[]`,
 * `overview_points[]`.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const categoryId = Number(body?.nursing_category_id)
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return NextResponse.json({ success: false, message: 'Category is required' }, { status: 400 })
    }
    const packageName = typeof body?.package_name === 'string' ? body.package_name.trim() : ''
    if (!packageName) {
      return NextResponse.json({ success: false, message: 'Package name is required' }, { status: 400 })
    }
    const price = parsePrice(body?.price)
    if (price !== null && typeof price === 'object') {
      return NextResponse.json({ success: false, message: price.error }, { status: 400 })
    }
    const category = await prisma.appointment_booking_app_nursing_category.findFirst({
      where: { id: categoryId, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!category) {
      return NextResponse.json({ success: false, message: 'Category not found' }, { status: 404 })
    }
    const pkg = await prisma.appointment_booking_app_nursing_packages.create({
      data: {
        hospital_id: session.hospitalId,
        nursing_category_id: categoryId,
        package_name: packageName.slice(0, 100),
        duration: typeof body?.duration === 'string' ? body.duration.trim().slice(0, 50) : '',
        price,
        description:
          typeof body?.description === 'string' && body.description.trim() !== ''
            ? body.description.trim()
            : null,
        service_type: JSON.stringify(cleanStringList(body?.service_type)),
        overview_points: JSON.stringify(cleanStringList(body?.overview_points)),
      },
    })
    return NextResponse.json(
      { success: true, message: 'Package added successfully', package: pkg },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Nursing package create failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to add package' }, { status: 500 })
  }
}
