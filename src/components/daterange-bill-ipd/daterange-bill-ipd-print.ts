/**
 * Money receipt register (indoor) - grouping + print HTML.
 *
 * Port of the legacy `DiagnosisMaster/report/DateRangeBillIpd.jsx` transform
 * and print. Two migrations were needed on the way over:
 *
 * 1. The legacy `PaymentType` int (0 Cash, 1 Card, 2 Cheque) does not exist in
 *    this database; modes now come from the receipt's `paymentMethods` JSON
 *    array (`[{method, amount}]`), normalised to Cash / Card / Cheque / UPI /
 *    Bank / Others. An empty list means Others, as legacy treated null.
 * 2. The legacy row's `admission` object was never populated by its backend,
 *    so Admition Id / Patient printed as `-`. Here the case join carries the
 *    admission id and patient name, so those columns actually render.
 */

export type IpdReceiptRow = {
  ReceiptId?: string | null
  ReceiptNo?: string | null
  ReceiptDate?: string | null
  Amount?: number | null
  paymentMethods?: unknown
  BankName?: string | null
  ChequeNo?: string | null
  CaseId?: string | null
  CasePatientName?: string | null
  CaseAdmitionId?: string | null
}

export type IpdReceiptLine = {
  receiptId: string
  ReceiptNo: string
  AdmitionId: string
  Patient: string
  PVisitDate: string
  PaidAmount: number
  TransNo: string
}

export type IpdModeGroup = {
  paymentMode: string
  totalAmount: number
  receipts: IpdReceiptLine[]
}

export type IpdBillReport = {
  modeWise: IpdModeGroup[]
  grandTotal: number
  totalReceipts: number
}

const MODE_ORDER = ['Cash', 'Card', 'Cheque', 'UPI', 'Bank', 'Others']

/** First payment method wins; unknown or missing means Others. */
function modeOf(paymentMethods: unknown): string {
  let list: Array<Record<string, unknown>> = []
  if (typeof paymentMethods === 'string') {
    try {
      const parsed: unknown = JSON.parse(paymentMethods)
      if (Array.isArray(parsed)) list = parsed as Array<Record<string, unknown>>
    } catch {
      list = []
    }
  } else if (Array.isArray(paymentMethods)) {
    list = paymentMethods as Array<Record<string, unknown>>
  }
  const raw = String(list[0]?.method ?? list[0]?.Method ?? '').trim().toUpperCase()
  if (raw === 'CASH') return 'Cash'
  if (raw === 'CARD') return 'Card'
  if (raw === 'CHEQUE' || raw === 'CHEQUE ') return 'Cheque'
  if (raw === 'UPI') return 'UPI'
  if (raw === 'BANK') return 'Bank'
  return 'Others'
}

const num = (v: unknown): number => {
  const n = Number(v)
  return v === undefined || v === null || v === '' || Number.isNaN(n) ? 0 : n
}

const dayOf = (v: unknown): string => String(v ?? '').slice(0, 10)

export function groupReceiptsByMode(rows: IpdReceiptRow[]): IpdBillReport {
  const grouped = new Map<string, IpdModeGroup>()
  let grandTotal = 0
  let totalReceipts = 0

  for (const item of rows ?? []) {
    const paymentMode = modeOf(item.paymentMethods)
    const amount = num(item.Amount)
    let g = grouped.get(paymentMode)
    if (!g) {
      g = { paymentMode, totalAmount: 0, receipts: [] }
      grouped.set(paymentMode, g)
    }
    g.totalAmount += amount
    grandTotal += amount
    totalReceipts += 1
    g.receipts.push({
      receiptId: String(item.ReceiptId ?? ''),
      ReceiptNo: String(item.ReceiptNo ?? 'N/A') || 'N/A',
      AdmitionId: String(item.CaseAdmitionId ?? 'N/A') || 'N/A',
      Patient: String(item.CasePatientName ?? 'N/A') || 'N/A',
      PVisitDate: dayOf(item.ReceiptDate) || 'N/A',
      PaidAmount: amount,
      TransNo:
        [item.BankName, item.ChequeNo]
          .map((v) => String(v ?? '').trim())
          .filter(Boolean)
          .join(', ') || 'N/A',
    })
  }

  const rank = (m: string) => {
    const i = MODE_ORDER.indexOf(m)
    return i === -1 ? MODE_ORDER.length : i
  }
  const modeWise = [...grouped.values()].sort((a, b) => rank(a.paymentMode) - rank(b.paymentMode))
  return { modeWise, grandTotal, totalReceipts }
}

export type IpdHospital = {
  name: string
  address: string
  email: string
  website: string
  phone: string
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

/** A4 print sheet, same layout as the legacy iframe print. */
export function buildIpdBillPrintHtml(
  report: IpdBillReport,
  fromDisplay: string,
  toDisplay: string,
  hospital: IpdHospital
): string {
  const { modeWise, grandTotal, totalReceipts } = report
  const getTotal = (type: string) =>
    modeWise.find((m) => m.paymentMode.toLowerCase() === type.toLowerCase())?.totalAmount ?? 0
  const money = (n: number) =>
    n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  const unitLine = hospital.name.toUpperCase().includes('LORDS')
    ? '<div style="font-size: 11px; font-weight: bold; margin: 3px 0 0 0; color: #555;">(A Unit of MJJ Enterprises Pvt. Ltd.)</div>'
    : ''

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
@page { size: A4; margin: 10mm; }
body { font-family: 'Segoe UI', Arial; font-size: 10pt; color: #000; }
.header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 12px; }
.header h3 { margin: 0; font-size: 16pt; }
table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
th { border-bottom: 1px solid #000; padding: 6px 4px; background: #f2f2f2; text-align: left; }
td { padding: 5px 4px; border-bottom: 0.5px solid #ddd; }
thead { display: table-header-group; }
tr { page-break-inside: avoid; }
.mode-title { font-weight: bold; background: #e6e6e6; padding: 6px; margin: 12px 0 5px 0; border-left: 4px solid #000; }
.total-row td { font-weight: bold; border-top: 1px solid #000; }
.summary { display: flex; justify-content: flex-end; margin-top: 25px; }
.box { border: 1px solid #000; padding: 10px; width: 280px; }
.row { display: flex; justify-content: space-between; margin-bottom: 4px; }
.bold { font-weight: bold; border-top: 1px solid #000; padding-top: 5px; }
.meta { text-align: right; font-size: 10px; margin-top: 12px; }
</style>
</head>
<body>

<div class="header">
  <div style="font-size: 20px; font-weight: 800; text-transform: uppercase;">${esc(hospital.name)}</div>
  ${unitLine}
  <div style="font-size: 11px; line-height: 1.4; margin-top: 5px;">${esc(hospital.address).split('\n').join('<br/>')}<br/>
  Email: ${esc(hospital.email)} | Website: ${esc(hospital.website)}<br/>Phone: ${esc(hospital.phone)}</div>
  <div style="font-size: 13px; color: red; text-transform: uppercase; margin-top: 6px; font-weight: 800;">Money Receipt Register-Indoor</div>
  <div style="font-size: 10px; margin-top: 4px;">Date From: ${esc(fromDisplay)}<br/>Date To: ${esc(toDisplay)}</div>
</div>

${modeWise
  .map(
    (mode) => `
<div class="mode-title">${esc(mode.paymentMode.toUpperCase())}</div>
<table>
  <thead>
    <tr>
      <th style="width:15%">Receipt No</th>
      <th style="width:20%">Admition Id</th>
      <th style="width:15%">Date</th>
      <th style="width:25%">Patient</th>
      <th style="width:12%; text-align:right;">Amount</th>
      <th style="width:13%">Trans No</th>
    </tr>
  </thead>
  <tbody>
    ${mode.receipts
      .map(
        (r) => `
    <tr>
      <td>${esc(r.ReceiptNo)}</td>
      <td>${esc(r.AdmitionId)}</td>
      <td>${esc(r.PVisitDate)}</td>
      <td>${esc(r.Patient)}</td>
      <td style="text-align:right;">${money(r.PaidAmount)}</td>
      <td>${esc(r.TransNo)}</td>
    </tr>`
      )
      .join('')}
    <tr class="total-row">
      <td colspan="4" style="text-align:right;">TOTAL</td>
      <td style="text-align:right;">${money(mode.totalAmount)}</td>
      <td></td>
    </tr>
  </tbody>
</table>`
  )
  .join('')}

<div class="summary">
  <div class="box">
    <div class="row bold"><span>Total Receipt (${totalReceipts}):</span><span>${money(grandTotal)}</span></div>
    ${MODE_ORDER.map((m) =>
      getTotal(m) ? `<div class="row"><span>${m}:</span><span>${money(getTotal(m))}</span></div>` : ''
    ).join('')}
  </div>
</div>

<div class="meta">Print Time: ${esc(new Date().toLocaleString('en-IN'))}</div>

</body>
</html>`
}
