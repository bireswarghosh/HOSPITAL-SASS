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
 * Money receipt register (`/daterangebillipd`) - every diagnostic receipt in
 * the range with its case and admission attached.
 *
 * Port of the legacy `DiagnosisMaster/report/DateRangeBillIpd.jsx` data layer
 * (`GET /moneyreceipt/search?...&allReceipt&refund=false`). Two migrations
 * were needed on the way over:
 *
 * - the legacy `PaymentType` int (0 Cash, 1 Card, 2 Cheque) does not exist in
 *   this database; modes now come from the `paymentMethods` JSON array
 *   (`[{method, amount}]`), normalised client-side in
 *   `components/daterange-bill-ipd/daterange-bill-ipd-print.ts`.
 * - the legacy row's `admission` object was never populated by its backend, so
 *   Admition Id / Patient printed as `-`; here the case join carries
 *   `AdmitionId` + `PatientName`, so those columns actually render.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const rawFrom = (searchParams.get('fromDate') ?? '').trim()
  const rawTo = (searchParams.get('toDate') ?? '').trim()
  const fromDate = ISO_DAY.test(rawFrom) ? rawFrom : todayLocal()
  const toDate = ISO_DAY.test(rawTo) ? rawTo : fromDate
  const [from, to] = fromDate <= toDate ? [fromDate, toDate] : [toDate, fromDate]
  const limit = 10000

  try {
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT m."ReceiptId", m."ReceiptNo", m."ReceiptDate", m."Amount", m."paymentMethods",
              m."BankName", m."ChequeNo",
              c."CaseId", c."PatientName" AS "CasePatientName",
              c."AdmitionId" AS "CaseAdmitionId"
        FROM "moneyreceipt01" m
        LEFT JOIN "case01" c ON c."CaseId" = m."ReffId" AND c."hospital_id" = m."hospital_id"
        WHERE m."hospital_id" = $1::integer
          AND CAST(m."ReceiptDate" AS date) >= $2::date
          AND CAST(m."ReceiptDate" AS date) <= $3::date
          AND (m."Amount" IS NULL OR m."Amount" >= 0)
        ORDER BY m."ReceiptDate" ASC NULLS LAST, m."ReceiptNo" ASC
        LIMIT $4::integer`,
      tenant.hospitalId,
      from,
      to,
      limit
    )

    return NextResponse.json({
      success: true,
      data: rows,
      fromDate: from,
      toDate: to,
      total: rows.length,
    })
  } catch (e) {
    console.error('money receipt register report error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}
