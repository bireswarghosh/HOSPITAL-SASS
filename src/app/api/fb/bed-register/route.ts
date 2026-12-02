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
 * Date-wise final-bill bed charges register (`/dateWiseBedChargesPdf`).
 *
 * Port of the legacy `GET /fb-with-details` consumption in
 * `templates/IPD_REPORT/DateWiseBedChargesPdf.jsx`: every final bill in the
 * range with its `finalbillbeddtl` day rows (bed name + date + rate), grouped
 * client-side per bill with a per-bill total and a grand total.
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
  const [sfrom, sto] = [from, to]

  try {
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT fb."FinalBillId",
              fb."BillNo",
              TO_CHAR(fb."BillDate"::date, 'YYYY-MM-DD') AS "BillDate",
              fb."ReffId" AS "AdmitionId",
              a."PatientName",
              a."AdmitionNo",
              TO_CHAR(a."AdmitionDate"::date, 'YYYY-MM-DD') AS "AdmitionDate",
              TO_CHAR(bd."MyDate"::date, 'YYYY-MM-DD') AS "MyDate",
              bd."BedId",
              b."Bed" AS "BedName",
              bd."BedRate"
        FROM "fb" fb
        LEFT JOIN "admition" a
          ON a."AdmitionId" = fb."ReffId" AND a."hospital_id" = fb."hospital_id"
        LEFT JOIN "finalbillbeddtl" bd
          ON bd."AdmitionId" = fb."ReffId" AND bd."hospital_id" = fb."hospital_id"
        LEFT JOIN "bedmaster" b
          ON b."BedId" = bd."BedId" AND b."hospital_id" = fb."hospital_id"
        WHERE fb."hospital_id" = $1::integer
          AND CAST(fb."BillDate" AS date) >= $2::date
          AND CAST(fb."BillDate" AS date) <= $3::date
        ORDER BY fb."BillDate" DESC, fb."BillNo" DESC, bd."MyDate" ASC NULLS LAST
        LIMIT 20000`,
      tenant.hospitalId,
      sfrom,
      sto
    )

    return NextResponse.json({ success: true, data: rows, fromDate: sfrom, toDate: sto, total: rows.length })
  } catch (e) {
    console.error('final bill bed register error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}
