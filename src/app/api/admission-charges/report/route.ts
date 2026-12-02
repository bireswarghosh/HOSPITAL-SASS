import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

function todayLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Date-wise IPD other-charges register (`/dateWiseOtherChargesReg`).
 *
 * Port of the legacy `GET /pdf/IpdOtherCharges?startDate&endDate` (used by
 * `templates/IPD_REPORT/DateWiseOtherChargesReg.jsx`):
 * `admitionotherscharg` joined to `admition` (patient + admission no) and the
 * `othercharges` master (charge name), filtered on the entry date.
 *
 * Legacy fetched with `limit=9999` but its backend ignored the limit; here
 * the cap is explicit. The charge grouping stays client-side, as in legacy.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const rawFrom = (searchParams.get('startDate') ?? searchParams.get('fromDate') ?? '').trim()
  const rawTo = (searchParams.get('endDate') ?? searchParams.get('toDate') ?? '').trim()
  if (!ISO_DAY.test(rawFrom) || !ISO_DAY.test(rawTo)) {
    return NextResponse.json({ success: false, message: 'startDate and endDate are required (YYYY-MM-DD)' }, { status: 400 })
  }
  const [from, to] = rawFrom <= rawTo ? [rawFrom, rawTo] : [rawTo, rawFrom]

  try {
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT c."Id", c."AdmitionId", c."OtherChargesId", c."Qty", c."Rate", c."Amount",
              c."EDate", c."Package",
              o."OtherCharges" AS "ChargeName",
              a."PatientName", a."AdmitionNo"
        FROM "admitionotherscharg" c
        LEFT JOIN "admition" a
          ON a."AdmitionId" = c."AdmitionId" AND a."hospital_id" = c."hospital_id"
        LEFT JOIN "othercharges" o
          ON o."OtherChargesId" = c."OtherChargesId" AND o."hospital_id" = c."hospital_id"
        WHERE c."hospital_id" = $1::integer
          AND CAST(c."EDate" AS date) >= $2::date
          AND CAST(c."EDate" AS date) <= $3::date
        ORDER BY o."OtherCharges" ASC NULLS LAST, c."EDate" ASC NULLS LAST, c."Id" ASC
        LIMIT 10000`,
      tenant.hospitalId,
      from,
      to
    )

    return NextResponse.json({ success: true, data: rows, fromDate: from, toDate: to, total: rows.length })
  } catch (e) {
    console.error('other charges register report error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}
