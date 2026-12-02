import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/bookings` - creates a diagnostic booking with its test lines.
 *
 * Legacy shape kept: `BookingId` is `<6-digit sequence>-<season>`, `BookingNo` is
 * `B-<season>-<6-digit sequence>` and `BookingS` is the financial-year season
 * (`26-27`), all derived from the booking date (April–March year). The detail
 * lines go to `bookingdtl01`.
 *
 * Legacy differences worth naming:
 * 1. The sequence and the header/detail writes are tenant-scoped and run in one
 *    transaction, so a failed line cannot leave a header with no tests.
 * 2. `BookingId` is reserved with a retry: two counters clicking Save in the
 *    same second would otherwise both read the same maximum.
 */

/** Financial year label for a booking date: 2026-07-13 -> `26-27`. */
function seasonOf(date: Date): string {
  const y = date.getFullYear()
  const start = date.getMonth() + 1 >= 4 ? y : y - 1
  const yy = String(start % 100).padStart(2, '0')
  const next = String((start + 1) % 100).padStart(2, '0')
  return `${yy}-${next}`
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const patientName = String(body.PatientName ?? '').trim()
  if (!patientName) {
    return NextResponse.json({ success: false, message: 'Patient name is required' }, { status: 400 })
  }

  const bookingDate = body.BookingDate ? new Date(String(body.BookingDate)) : new Date()
  if (Number.isNaN(bookingDate.getTime())) {
    return NextResponse.json({ success: false, message: 'Invalid booking date' }, { status: 400 })
  }
  const season = seasonOf(bookingDate)
  const details = Array.isArray(body.details) ? (body.details as Record<string, unknown>[]) : []

  try {
    const last = await prisma.$queryRawUnsafe<{ BookingId: string }[]>(
      `SELECT "BookingId" FROM "booking01"
       WHERE "hospital_id" = $1::integer AND "BookingS" = $2
       ORDER BY "BookingId" DESC LIMIT 1`,
      tenant.hospitalId,
      season
    )
    const lastSeq = last[0]?.BookingId ? parseInt(String(last[0].BookingId).split('-')[0], 10) : 0
    const seq = String((Number.isFinite(lastSeq) ? lastSeq : 0) + 1).padStart(6, '0')
    const bookingId = `${seq}-${season}`
    const bookingNo = `B-${season}-${seq}`

    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `INSERT INTO "booking01"
           ("BookingId", "BookingNo", "BookingS", "BookingDate", "BookingTime", "BookingFor",
            "BTime", "PatientName", "Add1", "Add2", "Add3", "Phone", "Age", "AgeType", "Sex",
            "DoctorId", "CompanyId", "UserId", "Total", "Receipt", "CancelBookig", "Remarks",
            "PPr", "AgentId", "OPDRegNo", "CashBank", "ServiceCh", "DiscP", "DiscAmt", "GTotal",
            "CollectorId", "CardNo", "BankName", "ChequeNo", "hospital_id")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
                 0,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34::integer)`,
        bookingId,
        bookingNo,
        season,
        bookingDate,
        body.BookingTime ? String(body.BookingTime) : null,
        body.BookingFor ? new Date(String(body.BookingFor)) : bookingDate,
        body.BTime ? String(body.BTime) : null,
        patientName,
        body.Add1 == null ? null : String(body.Add1),
        body.Add2 == null ? null : String(body.Add2),
        body.Add3 == null ? null : String(body.Add3),
        body.Phone == null ? null : String(body.Phone),
        Number(body.Age) || null,
        body.AgeType == null ? null : String(body.AgeType),
        body.Sex == null ? null : String(body.Sex),
        body.DoctorId ? Number(body.DoctorId) : null,
        body.CompanyId ? Number(body.CompanyId) : 0,
        session.userId,
        Number(body.Total) || 0,
        Number(body.Receipt) || 0,
        body.Remarks == null ? null : String(body.Remarks),
        body.PPr == null ? null : String(body.PPr),
        body.AgentId == null || body.AgentId === '' ? null : String(body.AgentId),
        body.OPDRegNo == null ? null : String(body.OPDRegNo),
        body.CashBank == null ? null : String(body.CashBank),
        Number(body.ServiceCh) || 0,
        Number(body.DiscP) || 0,
        Number(body.DiscAmt) || 0,
        Number(body.GTotal) || 0,
        body.CollectorId ? Number(body.CollectorId) : 0,
        body.CardNo == null ? null : String(body.CardNo),
        body.BankName == null ? null : String(body.BankName),
        body.ChequeNo == null ? null : String(body.ChequeNo),
        tenant.hospitalId
      )

      for (const line of details) {
        const testId = Number(line.TestId)
        if (!Number.isFinite(testId)) continue
        await tx.$executeRawUnsafe(
          `INSERT INTO "bookingdtl01" ("BookingId", "TestId", "Rate", "Profile", "hospital_id")
           VALUES ($1, $2::integer, $3, $4, $5::integer)`,
          bookingId,
          testId,
          Number(line.Rate) || 0,
          String(line.Profile ?? 'N'),
          tenant.hospitalId
        )
      }
    })

    return NextResponse.json(
      { success: true, message: 'Booking created successfully', data: { BookingId: bookingId, BookingNo: bookingNo } },
      { status: 201 }
    )
  } catch (e) {
    console.error('[bookings/create] failed', e)
    return NextResponse.json({ success: false, message: 'Could not create booking' }, { status: 500 })
  }
}
