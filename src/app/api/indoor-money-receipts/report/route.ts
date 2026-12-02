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
 * Date-wise IPD money receipt register (`/datawise-moneyreceipt`).
 *
 * Port of the legacy `GET /moneyreceipt/search?...&allReceipt=true` behind
 * `templates/IPD_REPORT/DatewiseMoneyReceipt.jsx`: every indoor receipt in the
 * range, oldest first, with the patient / admission / bed / user names already
 * resolved (legacy did one `/bedMaster/:id` per row and one `/auth/users`
 * pull for the whole screen).
 *
 * All rows come back in one response (capped) because the screen prints the
 * whole range, grouped by date and payment mode — legacy only ever fetched
 * `limit=10`, silently cutting the printed register.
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
      `SELECT m."ReceiptDate", m."MoneyreeciptNo", m."Amount", m."TDS",
              m."PaymentType", m."Bank", m."Cheque",
              u."UserName" AS "UserName",
              a."AdmitionId",
              a."PatientName", a."AdmitionNo",
              b."Bed" AS "BedName"
        FROM "indoormoneyreecipt" m
        LEFT JOIN "admition" a
          ON a."AdmitionId" = m."RefferenceId" AND a."hospital_id" = m."hospital_id"
        LEFT JOIN "bedmaster" b
          ON b."BedId" = a."BedId" AND b."hospital_id" = m."hospital_id"
        LEFT JOIN "authentication" u
          ON u."UserId" = m."UserId"
        WHERE m."hospital_id" = $1::integer
          AND CAST(m."ReceiptDate" AS date) >= $2::date
          AND CAST(m."ReceiptDate" AS date) <= $3::date
        ORDER BY m."ReceiptDate" ASC NULLS LAST, m."MoneyreeciptNo" ASC
        LIMIT $4::integer`,
      tenant.hospitalId,
      from,
      to,
      limit
    )

    return NextResponse.json({ success: true, data: rows, fromDate: from, toDate: to, total: rows.length })
  } catch (e) {
    console.error('indoor money receipt report error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}
