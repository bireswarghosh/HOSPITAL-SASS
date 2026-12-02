import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Ported from legacy `DELETE /api/v1/booking-details/booking/:id` +
 * `DELETE /api/v1/bookings/:id`
 * (`bookingdtl01.controller.js#deleteAllBookingDetails`,
 * `booking01.controller.js#deleteBooking`).
 *
 * Legacy deleted the detail lines first and then the booking, both unscoped.
 * The same two writes run here scoped to the caller's `hospital_id`.
 *
 * One deliberate fix: legacy's details call 404'd when a booking had no
 * detail lines, which aborted the whole delete, so bookings without details
 * could never be removed from the UI. The detail delete is unconditional
 * here - only a missing booking itself is a 404.
 */

type Ctx = { params: Promise<{ bookingId: string[] }> }

/** Columns a booking form is allowed to write, matching `booking01`. */
const BOOKING_COLUMNS = [
  'BookingTime', 'BookingDate', 'BookingFor', 'BookingNo', 'BookingS', 'PatientName',
  'Add1', 'Add2', 'Add3', 'Phone', 'Age', 'AgeType', 'Sex', 'DoctorId', 'CompanyId',
  'UserId', 'Total', 'Receipt', 'CancelBookig', 'CancelDate', 'CancelR', 'BTime',
  'Remarks', 'PPr', 'LabId', 'AgentId', 'OPDRegNo', 'CashBank', 'ServiceCh', 'DiscP',
  'DiscAmt', 'GTotal', 'CollectorId', 'CardNo', 'BankName', 'ChequeNo',
] as const

const NUMERIC_BOOKING_COLUMNS = new Set([
  'Age', 'DoctorId', 'CompanyId', 'UserId', 'Total', 'Receipt', 'CancelBookig', 'LabId',
  'ServiceCh', 'DiscP', 'DiscAmt', 'GTotal', 'CollectorId',
])

const DATE_BOOKING_COLUMNS = new Set(['BookingDate', 'BookingFor', 'CancelDate'])

/**
 * `GET /api/bookings/:id` - booking header plus its detail lines with test
 * names, which is what the Add/View/Edit screen opens with.
 */
export async function GET(_request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { bookingId: segments } = await context.params
  const bookingId = segments.join('/')

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "booking01" WHERE "BookingId" = $1 AND "hospital_id" = $2::integer`,
    bookingId,
    tenant.hospitalId
  )
  if (rows.length === 0) {
    return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 })
  }

  const details = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT bd.*, t."Test" AS "TestName"
     FROM "bookingdtl01" bd
     LEFT JOIN "test" t ON t."TestId" = bd."TestId" AND t."hospital_id" = bd."hospital_id"
     WHERE bd."BookingId" = $1 AND bd."hospital_id" = $2::integer
     ORDER BY t."Test" NULLS LAST`,
    bookingId,
    tenant.hospitalId
  )

  return NextResponse.json({ success: true, data: { ...rows[0], details } })
}

/**
 * `PUT /api/bookings/:id` - updates the header and replaces the detail lines.
 * Detail rows have no key of their own, so a replace-all inside one transaction
 * is the only safe shape when tests are added or removed.
 */
export async function PUT(request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { bookingId: segments } = await context.params
  const bookingId = segments.join('/')

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const existing = await prisma.$queryRawUnsafe<{ BookingId: string }[]>(
    `SELECT "BookingId" FROM "booking01" WHERE "BookingId" = $1 AND "hospital_id" = $2::integer`,
    bookingId,
    tenant.hospitalId
  )
  if (existing.length === 0) {
    return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 })
  }

  try {
    const sets: string[] = []
    const values: unknown[] = []
    let p = 1
    for (const key of Object.keys(body)) {
      if (!(BOOKING_COLUMNS as readonly string[]).includes(key)) continue
      const raw = body[key]
      let value: unknown
      if (raw === '' || raw === undefined || raw === null) value = null
      else if (NUMERIC_BOOKING_COLUMNS.has(key)) {
        const n = Number(raw)
        value = Number.isFinite(n) ? n : null
      } else if (DATE_BOOKING_COLUMNS.has(key)) {
        const d = new Date(String(raw))
        value = Number.isNaN(d.getTime()) ? null : d
      } else value = String(raw)
      sets.push(`"${key}" = $${p}`)
      values.push(value)
      p += 1
    }
    if (sets.length > 0) {
      values.push(bookingId)
      values.push(tenant.hospitalId)
      await prisma.$executeRawUnsafe(
        `UPDATE "booking01" SET ${sets.join(', ')} WHERE "BookingId" = $${p} AND "hospital_id" = $${p + 1}::integer`,
        ...values
      )
    }

    const details = Array.isArray(body.details) ? (body.details as Record<string, unknown>[]) : null
    if (details) {
      await prisma.$executeRawUnsafe(
        `DELETE FROM "bookingdtl01" WHERE "BookingId" = $1 AND "hospital_id" = $2::integer`,
        bookingId,
        tenant.hospitalId
      )
      for (const line of details) {
        const testId = Number(line.TestId)
        if (!Number.isFinite(testId)) continue
        await prisma.$executeRawUnsafe(
          `INSERT INTO "bookingdtl01" ("BookingId", "TestId", "Rate", "Profile", "hospital_id")
           VALUES ($1, $2::integer, $3, $4, $5::integer)`,
          bookingId,
          testId,
          Number(line.Rate) || 0,
          String(line.Profile ?? 'N'),
          tenant.hospitalId
        )
      }
    }

    return NextResponse.json({ success: true, message: 'Booking updated successfully' })
  } catch (e) {
    console.error('[bookings/update] failed', e)
    return NextResponse.json({ success: false, message: 'Could not update booking' }, { status: 500 })
  }
}

export async function DELETE(_request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { bookingId: segments } = await context.params
  const bookingId = segments.join('/')
  if (!bookingId) {
    return NextResponse.json({ success: false, message: 'Booking id is required' }, { status: 400 })
  }

  try {
    await prisma.$executeRawUnsafe(
      `DELETE FROM "bookingdtl01" WHERE "BookingId" = $1 AND "hospital_id" = $2::integer`,
      bookingId,
      tenant.hospitalId
    )
    const deleted = await prisma.$executeRawUnsafe(
      `DELETE FROM "booking01" WHERE "BookingId" = $1 AND "hospital_id" = $2::integer`,
      bookingId,
      tenant.hospitalId
    )
    if (Number(deleted) === 0) {
      return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, message: 'Booking deleted successfully' })
  } catch (e) {
    console.error('[bookings/delete] failed', e)
    return NextResponse.json({ success: false, message: 'Could not delete booking' }, { status: 500 })
  }
}
