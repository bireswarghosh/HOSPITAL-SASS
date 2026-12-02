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
 * Final-bill other-charges detail register (`/dateWiseFinalBillOtherChargesReg`).
 *
 * Port of the legacy `GET /fb-with-details` consumption in
 * `templates/IPD_REPORT/DateWiseFinalBillOtherChargesReg.jsx`: bills in the
 * range with their `finalbillalldtl` lines whose `PrintHead` is blank (the
 * other-charges lines — `" "`, `DOCTOR VISIT`, `O.T. CHARGES`,
 * `SERVICE CHARGES`, `Diagnostic Charges` and `Less Advance Receipt` are the
 * other heads), grouped client-side by `SubHead`.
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
      `SELECT fb."FinalBillId",
              fb."BillNo",
              TO_CHAR(fb."BillDate", 'YYYY-MM-DD') AS "BillDate",
              fb."ReffId" AS "AdmitionId",
              a."PatientName",
              a."AdmitionNo",
              TO_CHAR(a."AdmitionDate", 'YYYY-MM-DD') AS "AdmitionDate",
              d."SubHead",
              d."Particular",
              d."Amount"
        FROM "fb" fb
        JOIN "finalbillalldtl" d
          ON d."FinalBillId" = fb."FinalBillId" AND d."hospital_id" = fb."hospital_id"
        LEFT JOIN "admition" a
          ON a."AdmitionId" = fb."ReffId" AND a."hospital_id" = fb."hospital_id"
        WHERE fb."hospital_id" = $1::integer
          AND CAST(fb."BillDate" AS date) >= $2::date
          AND CAST(fb."BillDate" AS date) <= $3::date
          AND NULLIF(TRIM(d."PrintHead"), '') IS NULL
        ORDER BY d."SubHead" ASC NULLS LAST, fb."BillNo" ASC
        LIMIT 20000`,
      tenant.hospitalId,
      from,
      to
    )

    return NextResponse.json({ success: true, data: rows, fromDate: from, toDate: to, total: rows.length })
  } catch (e) {
    console.error('final bill other charges detail error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}
