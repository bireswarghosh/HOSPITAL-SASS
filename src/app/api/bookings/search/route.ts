import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Ported from legacy `GET /api/v1/bookings/search`
 * (`lords_backend-main/controllers/booking01.controller.js#searchBookings`).
 *
 * Same filters (`PatientName`, `Phone`, `startDate`, `endDate`), same page
 * size (20), same `{ data, pagination }` shape.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy read every tenant's bookings (no `hospital_id` predicate). Both
 *    the rows and the count are scoped to the caller's hospital here.
 * 2. The response gains the app-standard `success: true` flag; every other
 *    field name is legacy's, including the `currentPage` / `totalPages` /
 *    `totalRecords` / `recordsPerPage` pagination block.
 */

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const generic = (searchParams.get('search') ?? searchParams.get('q') ?? '').trim()
  const patientName = (searchParams.get('PatientName') ?? searchParams.get('patientName') ?? generic ?? '').trim()
  const phone = (searchParams.get('Phone') ?? searchParams.get('phone') ?? '').trim()
  const bookingIdQ = (searchParams.get('bookingId') ?? searchParams.get('BookingId') ?? '').trim()
  const startDate = (searchParams.get('startDate') ?? '').trim()
  const endDate = (searchParams.get('endDate') ?? '').trim()
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = 20
  const offset = (page - 1) * limit

  const conditions: string[] = ['"hospital_id" = $1::integer']
  const params: unknown[] = [tenant.hospitalId]
  let idx = 2

  if (generic && !searchParams.get('PatientName') && !searchParams.get('patientName') && !searchParams.get('Phone') && !searchParams.get('phone')) {
    // Generic free-text: match id, name or phone (what the CaseEntry lookup sends).
    conditions.push(`("PatientName" ILIKE $${idx} OR "Phone" ILIKE $${idx} OR "BookingId" ILIKE $${idx} OR "BookingNo" ILIKE $${idx})`)
    params.push(`%${generic}%`)
    idx += 1
  } else {
    if (patientName) {
      conditions.push(`"PatientName" ILIKE $${idx}`)
      params.push(`%${patientName}%`)
      idx += 1
    }
    if (phone) {
      conditions.push(`"Phone" ILIKE $${idx}`)
      params.push(`%${phone}%`)
      idx += 1
    }
    if (bookingIdQ) {
      conditions.push(`("BookingId" ILIKE $${idx} OR "BookingNo" ILIKE $${idx})`)
      params.push(`%${bookingIdQ}%`)
      idx += 1
    }
  }
  if (startDate) {
    conditions.push(`CAST("BookingDate" AS date) >= $${idx}::date`)
    params.push(startDate)
    idx += 1
  }
  if (endDate) {
    conditions.push(`CAST("BookingDate" AS date) <= $${idx}::date`)
    params.push(endDate)
    idx += 1
  }

  const where = conditions.join(' AND ')

  try {
    const [rows, counted] = await Promise.all([
      prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT * FROM "booking01" WHERE ${where} ORDER BY "BookingDate" DESC LIMIT $${idx}::integer OFFSET $${idx + 1}::integer`,
        ...params,
        limit,
        offset
      ),
      prisma.$queryRawUnsafe<{ total: number }[]>(
        `SELECT COUNT(*)::int AS total FROM "booking01" WHERE ${where}`,
        ...params
      ),
    ])
    const total = counted[0]?.total ?? 0
    return NextResponse.json({
      success: true,
      data: rows,
      pagination: {
        currentPage: page,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        totalRecords: total,
        recordsPerPage: limit,
      },
    })
  } catch (e) {
    console.error('[bookings/search] failed', e)
    return NextResponse.json({ success: false, message: 'Could not search bookings' }, { status: 500 })
  }
}
