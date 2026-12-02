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
 * Discharge patient register (`/discharge-pateint-reg`).
 *
 * Port of the legacy `templates/IPD_REPORT/DischargePatientReg.jsx`, which
 * read `/discert?startDate&endDate` and then fetched every admission (and the
 * doctor list) one by one. Here the certificate, admission, doctor, latest
 * final bill and indoor receipts all come back in three tenant-scoped queries.
 *
 * Legacy printed the financial columns as hard `0.00` and never had receipt
 * rows; the layout is kept, but RecAmt comes from the admission's indoor
 * receipts, Bill/Disc/Due from its latest final bill, and each certificate
 * carries its receipt lines so the nested rows actually render.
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
      `SELECT d."DisCerId", d."DisCerNo", d."DisCerDate",
              d."AdmitionId",
              a."AdmitionNo", a."PatientName", a."AdmitionDate",
              a."oprationdate" AS "OprationDate",
              a."UCDoctor1Id",
              doc."Doctor" AS "DoctorName",
              fb."BillAmt" AS "BillAmt", fb."Discount" AS "Discount",
              fb."ReciptAmt" AS "RecAmt", fb."PatiectPartyAmt" AS "DueAmt"
        FROM "discert" d
        LEFT JOIN "admition" a
          ON a."AdmitionId" = d."AdmitionId" AND a."hospital_id" = d."hospital_id"
        LEFT JOIN "doctormaster" doc
          ON doc."DoctorId" = a."UCDoctor1Id"
        LEFT JOIN LATERAL (
          SELECT f."BillAmt", f."Discount", f."ReciptAmt", f."PatiectPartyAmt"
            FROM "fb" f
            WHERE f."ReffId" = d."AdmitionId" AND f."hospital_id" = d."hospital_id"
            ORDER BY f."BillDate" DESC NULLS LAST, f."FinalBillId" DESC
            LIMIT 1
        ) fb ON true
        WHERE d."hospital_id" = $1::integer
          AND CAST(d."DisCerDate" AS date) >= $2::date
          AND CAST(d."DisCerDate" AS date) <= $3::date
        ORDER BY d."DisCerDate" ASC NULLS LAST, d."DisCerId" ASC
        LIMIT $4::integer`,
      tenant.hospitalId,
      from,
      to,
      limit
    )

    const admIds = [...new Set(rows.map((r) => String(r.AdmitionId ?? '')).filter(Boolean))]
    let receiptsByAdm: Record<string, { receiptNo: string; date: string; amount: number }[]> = {}
    if (admIds.length > 0) {
      const receipts = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT "RefferenceId", "MoneyreeciptNo", "ReceiptDate", "Amount"
           FROM "indoormoneyreecipt"
          WHERE "hospital_id" = $1::integer
            AND "RefferenceId" = ANY($2::text[])
          ORDER BY "ReceiptDate" ASC NULLS LAST, "MoneyreeciptNo" ASC
          LIMIT 20000`,
        tenant.hospitalId,
        admIds
      )
      for (const r of receipts) {
        const key = String(r.RefferenceId ?? '')
        if (!key) continue
        ;(receiptsByAdm[key] ??= []).push({
          receiptNo: String(r.MoneyreeciptNo ?? ''),
          date: String(r.ReceiptDate ?? '').slice(0, 10),
          amount: Number(r.Amount ?? 0) || 0,
        })
      }
    }

    const data = rows.map((r) => ({
      ...r,
      receipts: receiptsByAdm[String(r.AdmitionId ?? '')] ?? [],
    }))

    return NextResponse.json({
      success: true,
      data,
      fromDate: from,
      toDate: to,
      total: rows.length,
    })
  } catch (e) {
    console.error('discharge register report error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}
