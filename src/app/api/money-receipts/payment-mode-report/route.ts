import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * Backs the Monthly Bill Register (`/MonthlyBill`).
 *
 * Ported from the legacy `GET /money-receipt01/payment-mode-report`
 * (`moneyReceipt01.model.js` -> `paymentModeWiseReport`), which the legacy SPA
 * called from `DiagnosisMaster/report/MonthlyBill.jsx`.
 *
 * Legacy ran it in two steps: read the receipts with no join, collect the distinct
 * `ReffId`s, then fetch those `Case01` rows in a second `IN (...)` query and key
 * them into a map. That map is only ever read (`caseMap[row.ReffId]`), so the join
 * below is equivalent and does it in one round trip.
 *
 * The grouping into `modeWise` is *not* done here, on purpose. Legacy's key was
 * the raw `paymentMethods[].method` string, but the report on top collapsed those
 * keys into exactly CASH / CARD / BANK. Keeping the raw per-method buckets in the
 * response and doing the collapse in the PDF module keeps the report's own rules
 * in one readable place, matching how the OPD and Other-charges ports work.
 */
type ReceiptRow = {
  ReceiptId: string
  ReceiptNo: string | null
  ReffId: string | null
  ReceiptDate: Date | string | null
  ReceiptTime: string | null
  BillAmount: number | null
  Amount: number | null
  DiscAmt: number | null
  BalanceAmt: number | null
  Remarks: string | null
  BankName: string | null
  ChequeNo: string | null
  TypeofReceipt: number | null
  paymentMethods: string | null
  PatientName: string | null
  Phone: string | null
  CaseDate: Date | string | null
}

type PaymentMethod = {
  method?: string | null
  Method?: string | null
  amount?: string | number | null
  Amount?: string | number | null
}

function toISODateString(value: unknown): string {
  const s = String(value ?? '')
  return s.length >= 10 ? s.slice(0, 10) : s
}

/** Legacy wrapped this in try/catch and fell back to an empty array. */
function parsePaymentMethods(raw: string | null): PaymentMethod[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PaymentMethod[]) : []
  } catch {
    return []
  }
}

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const startDate = toISODateString(searchParams.get('startDate'))
  const endDate = toISODateString(searchParams.get('endDate'))

  if (!startDate || !endDate) {
    return NextResponse.json(
      { success: false, message: 'startDate and endDate are required' },
      { status: 400 }
    )
  }

  const rows = await prisma.$queryRawUnsafe<ReceiptRow[]>(
    `SELECT m."ReceiptId", m."ReceiptNo", m."ReffId", m."ReceiptDate", m."ReceiptTime",
            m."BillAmount", m."Amount", m."DiscAmt", m."BalanceAmt", m."Remarks",
            m."BankName", m."ChequeNo", m."TypeofReceipt", m."paymentMethods",
            c."PatientName", c."Phone", c."CaseDate"
     FROM "moneyreceipt01" m
     LEFT JOIN "case01" c ON m."ReffId" = c."CaseId" AND c."hospital_id" = m."hospital_id"
     WHERE m."hospital_id" = $1::integer
       AND m."ReceiptDate" >= $2::timestamp
       AND m."ReceiptDate" < ($3::date + INTERVAL '1 day')
     ORDER BY m."ReceiptDate" DESC, m."ReceiptTime" DESC`,
    tenant.hospitalId,
    `${startDate} 00:00:00`,
    endDate
  )

  const modeMap: Record<string, { totalAmount: number; receipts: unknown[] }> = {}
  let grandTotal = 0

  for (const row of rows) {
    let methods = parsePaymentMethods(row.paymentMethods)
    // Legacy fallback when paymentMethods JSON is null/empty
    if (methods.length === 0) {
      const fbMode =
        row.TypeofReceipt === 1
          ? 'Card'
          : row.TypeofReceipt === 2
            ? 'Cheque'
            : row.BankName || row.ChequeNo
              ? 'Bank'
              : 'Cash'
      methods = [{ method: fbMode, amount: Number(row.Amount ?? 0) }]
    }
    for (const pm of methods) {
      // Legacy: `(pm.method || 'Unknown').trim()`. Accept both lowercase legacy `{method, amount}`
      // and uppercase SaaS `{Method, Amount}` rows.
      const mode = String(pm.method ?? pm.Method ?? 'Unknown').trim() || 'Unknown'
      const amt = Number.parseFloat(String(pm.amount ?? pm.Amount ?? '')) || 0
      if (!modeMap[mode]) modeMap[mode] = { totalAmount: 0, receipts: [] }
      modeMap[mode].totalAmount += amt
      grandTotal += amt
      modeMap[mode].receipts.push({
        ReceiptNo: row.ReceiptNo,
        CaseNo: row.ReffId,
        CaseDate: row.CaseDate ?? null,
        PatientName: row.PatientName ?? null,
        Phone: row.Phone ?? null,
        ReceiptDate: row.ReceiptDate,
        ReceiptTime: row.ReceiptTime,
        BillAmount: row.BillAmount,
        PaidAmount: amt,
        DiscAmt: row.DiscAmt || 0,
        Remarks: row.Remarks,
      })
    }
  }

  const modeWise = Object.entries(modeMap).map(([paymentMode, entry]) => ({
    paymentMode,
    totalAmount: Number.parseFloat(entry.totalAmount.toFixed(2)),
    transactionCount: entry.receipts.length,
    receipts: entry.receipts,
  }))

  return NextResponse.json({
    success: true,
    data: {
      modeWise,
      grandTotal: Number.parseFloat(grandTotal.toFixed(2)),
      // Legacy counted receipt *rows*, not payment lines, so a receipt split
      // across two modes counted once. Reproduced.
      totalReceipts: rows.length,
    },
    dateRange: { startDate, endDate },
  })
}
