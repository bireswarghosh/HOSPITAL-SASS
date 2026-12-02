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
 * Date-wise final bill register (`/dateWiseFinalBillRegPdf`).
 *
 * Port of the legacy `GET /fb-register-report` (used by
 * `templates/IPD_REPORT/DateWiseFinalBillRegPdf.jsx`): every final bill in
 * the range with its patient / doctor / admission, the marketing executive
 * (or DIRECT), and the running-charge heads pivoted out of `finalbilldtl`
 * (SlNo 1 Bed, 2 Others, 3 OT, 4 Doctor, 5 Diagnostic, 7 Service, 9 Less
 * Advance) plus the bill's own Discount.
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
  const executive = (searchParams.get('executive') ?? 'ALL').trim()

  try {
    const params: unknown[] = [tenant.hospitalId, from, to]
    let execFilter = ''
    if (executive && executive !== 'ALL') {
      if (executive.toUpperCase() === 'DIRECT') {
        execFilter = ` AND (mex."MExecutive" IS NULL OR TRIM(mex."MExecutive") = '')`
      } else {
        params.push(executive)
        execFilter = ` AND mex."MExecutive" = $${params.length}::text`
      }
    }

    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT fb."FinalBillId",
              fb."BillNo",
              TO_CHAR(fb."BillDate", 'YYYY-MM-DD') AS "BillDate",
              a."PatientName",
              doc."Doctor" AS "DoctorName",
              a."AdmitionNo",
              a."AdmitionId",
              TO_CHAR(a."AdmitionDate", 'YYYY-MM-DD') AS "AdmitionDate",
              COALESCE(NULLIF(TRIM(mex."MExecutive"), ''), 'DIRECT') AS "MExecutiveName",
              COALESCE(ch."BedCharge", 0) AS "BedCharge",
              COALESCE(ch."RmoCharge", 0) AS "RmoCharge",
              COALESCE(ch."OtherCharge", 0) AS "OtherCharge",
              COALESCE(ch."OtCharge", 0) AS "OtCharge",
              COALESCE(ch."DoctorCharge", 0) AS "DoctorCharge",
              COALESCE(ch."DiagCharge", 0) AS "DiagCharge",
              COALESCE(ch."ServiceCharge", 0) AS "ServiceCharge",
              COALESCE(fb."Discount", 0) AS "Discount",
              COALESCE(ch."AdvanceReceipt", 0) AS "AdvanceReceipt"
        FROM "fb" fb
        LEFT JOIN "admition" a
          ON fb."ReffId" = a."AdmitionId" AND a."hospital_id" = fb."hospital_id"
        LEFT JOIN "doctormaster" doc
          ON a."UCDoctor1Id" = doc."DoctorId"
        LEFT JOIN "mexecutive" mex
          ON a."MEXECUTIVE" = mex."MExecutiveId" AND mex."hospital_id" = fb."hospital_id"
        LEFT JOIN (
          SELECT "FinalBillId",
            SUM(CASE WHEN "SlNo" = 1 THEN "Amount1" ELSE 0 END) AS "BedCharge",
            SUM(CASE WHEN "SlNo" = 1 THEN "Amount3" ELSE 0 END) AS "RmoCharge",
            SUM(CASE WHEN "SlNo" = 2 THEN "Amount1" ELSE 0 END) AS "OtherCharge",
            SUM(CASE WHEN "SlNo" = 3 THEN "Amount1" ELSE 0 END) AS "OtCharge",
            SUM(CASE WHEN "SlNo" = 4 THEN "Amount1" ELSE 0 END) AS "DoctorCharge",
            SUM(CASE WHEN "SlNo" = 5 THEN "Amount1" ELSE 0 END) AS "DiagCharge",
            SUM(CASE WHEN "SlNo" = 7 THEN "Amount1" ELSE 0 END) AS "ServiceCharge",
            SUM(CASE WHEN "SlNo" = 9 THEN "Amount1" ELSE 0 END) AS "AdvanceReceipt"
          FROM "finalbilldtl"
          WHERE "hospital_id" = $1::integer
          GROUP BY "FinalBillId"
        ) ch ON fb."FinalBillId" = ch."FinalBillId"
        WHERE fb."hospital_id" = $1::integer
          AND CAST(fb."BillDate" AS date) >= $2::date
          AND CAST(fb."BillDate" AS date) <= $3::date${execFilter}
        ORDER BY fb."BillDate" DESC, fb."BillNo" DESC
        LIMIT 10000`,
      ...params
    )

    return NextResponse.json({ success: true, data: rows, fromDate: from, toDate: to, total: rows.length })
  } catch (e) {
    console.error('final bill register report error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}
