import { jsPDF } from 'jspdf'
import autoTable, { type StylesProps } from 'jspdf-autotable'
import { drawJsPDFHeader, type HospitalPrintSettings } from '@/components/opd-report/print-header'

/** One payment taken against a receipt, as stored in `moneyreceipt01.paymentMethods`. */
export type ReceiptPaymentMethod = {
  method?: string | null
  amount?: string | number | null
}

/** Shape returned by `/api/money-receipts/payment-mode-report`. */
export type MonthlyBillRow = {
  ReceiptNo?: string | null
  CaseNo?: string | null
  CaseDate?: string | null
  PatientName?: string | null
  Phone?: string | null
  ReceiptDate?: string | null
  ReceiptTime?: string | null
  BillAmount?: number | null
  PaidAmount?: number | null
  DiscAmt?: number | null
  Remarks?: string | null
}

export type MonthlyBillMode = {
  paymentMode: string
  totalAmount: number
  transactionCount?: number
  receipts: MonthlyBillRow[]
}

export type MonthlyBillReport = {
  modeWise: MonthlyBillMode[]
  grandTotal: number
  totalReceipts: number
}

export type MonthlyBillModeGroup = {
  paymentMode: 'CASH' | 'CARD' | 'BANK'
  receipts: MonthlyBillRow[]
  totalAmount: number
}

export type MonthlyBillTotals = {
  modeWise: MonthlyBillModeGroup[]
  cashTotal: number
  cardTotal: number
  bankTotal: number
  totalNonCash: number
  grandTotal: number
}

const MARGIN = { left: 10, right: 10 }

/** A4 portrait leaves 190mm inside the 10mm margins; legacy's 20/15/25/12/12/16 split. */
const CONTENT_WIDTH = 190
const COL_WIDTHS: StylesProps['columnStyles'] = {
  0: { cellWidth: CONTENT_WIDTH * 0.2 }, // 38.0
  1: { cellWidth: CONTENT_WIDTH * 0.15 }, // 28.5
  2: { cellWidth: CONTENT_WIDTH * 0.25 }, // 47.5
  3: { cellWidth: CONTENT_WIDTH * 0.12, halign: 'right' }, // 22.8
  4: { cellWidth: CONTENT_WIDTH * 0.12, halign: 'right' }, // 22.8
  5: { cellWidth: CONTENT_WIDTH * 0.16 }, // 30.4
}

const TABLE_HEAD = ['Receipt / Date', 'Case No', 'Patient Name', 'Bill', 'Income', 'Remarks']

function lastTableY(doc: jsPDF) {
  return (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 0
}

function text(value: unknown, fallback = '-'): string {
  const raw = value === null || value === undefined ? '' : String(value)
  return raw.trim() ? raw : fallback
}

function money(value: number | null | undefined): string {
  return Number(value ?? 0).toFixed(2)
}

/**
 * Legacy collapsed the backend's per-method buckets into exactly three groups:
 * `cash` -> CASH, `card`/`cheque` -> CARD, `bank`/`upi` -> BANK, and **everything
 * else fell through to BANK** as a catch-all. Reproduced, because a mode this
 * deployment invents later (Paytm, Google Pay, ...) belongs in BANK either way -
 * that is where the money actually lands.
 *
 * Legacy also dropped any group left with no receipts, so a day with only cash
 * payments printed a single CASH section and a one-item summary grid.
 */
export function groupReceiptsIntoModes(report: MonthlyBillReport): MonthlyBillTotals {
  const grouped: Record<'cash' | 'card' | 'bank', MonthlyBillModeGroup> = {
    cash: { paymentMode: 'CASH', receipts: [], totalAmount: 0 },
    card: { paymentMode: 'CARD', receipts: [], totalAmount: 0 },
    bank: { paymentMode: 'BANK', receipts: [], totalAmount: 0 },
  }

  for (const mode of report.modeWise ?? []) {
    const key = String(mode.paymentMode ?? '').trim().toLowerCase()
    let target: keyof typeof grouped
    if (key === 'cash') target = 'cash'
    else if (key === 'card' || key === 'cheque') target = 'card'
    else if (key === 'bank' || key === 'upi') target = 'bank'
    else target = 'bank'

    grouped[target].receipts.push(...(mode.receipts ?? []))
    grouped[target].totalAmount += mode.totalAmount ?? 0
  }

  const modeWise = (['cash', 'card', 'bank'] as const)
    .map((key) => grouped[key])
    .filter((group) => group.receipts.length > 0)

  return {
    modeWise,
    cashTotal: grouped.cash.totalAmount,
    cardTotal: grouped.card.totalAmount,
    bankTotal: grouped.bank.totalAmount,
    // Legacy's "non cash" is Card + Bank, i.e. everything that is not cash.
    totalNonCash: grouped.card.totalAmount + grouped.bank.totalAmount,
    grandTotal: report.grandTotal ?? 0,
  }
}

/**
 * Legacy ordered each section by the first run of digits in the receipt number,
 * read off `ReceiptNo` (e.g. `M-000123/26-27` -> 123) - not by receipt date. The
 * match is guarded here, because legacy called `.match` on a possibly-null
 * `ReceiptNo` and a single null blanked the whole report.
 */
function receiptNumberSortKey(receipt: MonthlyBillRow): number {
  const match = String(receipt.ReceiptNo ?? '').match(/\d+/)
  return match ? Number.parseInt(match[0], 10) || 0 : 0
}

/** `dd/mm/yyyy`, matching the legacy `toLocaleDateString('en-GB')` sub-line. */
function formatReceiptDate(value: unknown): string {
  if (!value) return ''
  const d = new Date(String(value))
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

export async function generateMonthlyBillPDF(
  report: MonthlyBillReport,
  fromDisplay: string,
  toDisplay: string,
  settings: HospitalPrintSettings = {}
): Promise<jsPDF> {
  const totals = groupReceiptsIntoModes(report)

  const doc = new jsPDF('p', 'mm', 'a4')
  const pageHeight = doc.internal.pageSize.getHeight()

  const now = new Date()
  const printStamp = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}/${now.getFullYear()} ${now.toLocaleTimeString('en-GB', { hour12: false })}`

  // One line per field: the shared header lays meta text out in a narrow column,
  // so a single line is clipped mid-date.
  const metaText = `Date From: ${fromDisplay}\nDate To: ${toDisplay}\nPrint: ${printStamp}`
  let currentY = await drawJsPDFHeader(doc, 'CASH REGISTER REPORT', metaText, 'portrait', settings)

  for (const mode of totals.modeWise) {
    if (currentY > pageHeight - 55) {
      doc.addPage()
      currentY = 20
    }

    // Legacy's `.mode-section-title`: grey band with a heavy left rule.
    doc.setFillColor(224, 224, 224)
    doc.rect(MARGIN.left, currentY - 4.5, CONTENT_WIDTH, 7, 'F')
    doc.setFillColor(0, 0, 0)
    doc.rect(MARGIN.left, currentY - 4.5, 2, 7, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(0, 0, 0)
    doc.text(`${mode.paymentMode} [DIAGNOSTIC]`, MARGIN.left + 4, currentY)
    currentY += 5

    // A copy, so sorting does not mutate the caller's array (legacy sorted in place).
    const ordered = [...mode.receipts].sort(
      (a, b) => receiptNumberSortKey(a) - receiptNumberSortKey(b)
    )

    autoTable(doc, {
      head: [TABLE_HEAD],
      body: ordered.map((receipt) => [
        `${text(receipt.ReceiptNo)}\n${formatReceiptDate(receipt.ReceiptDate)}`,
        text(receipt.CaseNo),
        text(receipt.PatientName),
        money(receipt.BillAmount),
        money(receipt.PaidAmount),
        text(receipt.Remarks),
      ]),
      startY: currentY,
      theme: 'grid',
      headStyles: {
        fillColor: [242, 242, 242],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
        fontSize: 9,
      },
      styles: { fontSize: 9, cellPadding: 2 },
      columnStyles: COL_WIDTHS,
      margin: MARGIN,
    })
    currentY = lastTableY(doc) + 2

    autoTable(doc, {
      body: [
        [
          {
            content: `${mode.paymentMode} TOTAL:`,
            colSpan: 4,
            styles: { fontStyle: 'bold', halign: 'right' },
          },
          { content: money(mode.totalAmount), styles: { fontStyle: 'bold', halign: 'right' } },
          '',
        ],
      ],
      startY: currentY,
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.5 },
      columnStyles: COL_WIDTHS,
      margin: MARGIN,
    })
    currentY = lastTableY(doc) + 10
  }

  if (currentY > pageHeight - 70) {
    doc.addPage()
    currentY = 20
  }

  // ---------------- summary: ledger on the left, mode grid on the right ----------------
  // Legacy's `.summary-wrapper` put a 1.5px rule across the full width above both
  // blocks, then padded 15px down to the first row.
  const summaryTop = currentY + 10
  doc.setLineWidth(1.5)
  doc.setDrawColor(0, 0, 0)
  doc.line(MARGIN.left, currentY, MARGIN.left + CONTENT_WIDTH, currentY)

  const ledgerRows: Array<[string, string, boolean]> = [
    ['TOTAL Receipt:', money(totals.grandTotal), false],
    ['LESS TOTAL NON-CASH Receipt:', money(totals.totalNonCash), false],
    ['NET CASH Receipt:', money(totals.cashTotal), true],
    // Legacy hard-coded 0.00 - there is no expenses feed on this report.
    ['LESS TOTAL EXPENSES:', '0.00', false],
    ['NET CASH BALANCE:', money(totals.cashTotal), true],
  ]

  const ledgerWidth = CONTENT_WIDTH * 0.5
  const ledgerRowHeight = 7
  const ledgerHeight = 2 + ledgerRows.length * ledgerRowHeight

  doc.setLineWidth(0.5)
  doc.rect(MARGIN.left, summaryTop, ledgerWidth, ledgerHeight)

  ledgerRows.forEach(([label, value, isBold], index) => {
    const rowTop = summaryTop + 1 + index * ledgerRowHeight
    const baseline = rowTop + 4.5

    // The final row carried a `#f9f9f9` wash in legacy.
    if (index === ledgerRows.length - 1) {
      doc.setFillColor(249, 249, 249)
      doc.rect(MARGIN.left + 0.5, rowTop, ledgerWidth - 1, ledgerRowHeight, 'F')
    }

    doc.setFont('helvetica', isBold ? 'bold' : 'normal')
    doc.setFontSize(9)
    doc.setTextColor(0, 0, 0)
    doc.text(label, MARGIN.left + 4, baseline)
    doc.text(value, MARGIN.left + ledgerWidth - 4, baseline, { align: 'right' })

    // `.calc-row` drew a hairline under every row; `.main-bold` overrode it with
    // a heavy rule, so the line belongs *below* the text, not above it.
    doc.setLineWidth(isBold ? 1.5 : 0.3)
    doc.setDrawColor(0, 0, 0)
    doc.line(
      MARGIN.left + 1,
      rowTop + ledgerRowHeight,
      MARGIN.left + ledgerWidth - 1,
      rowTop + ledgerRowHeight
    )
  })

  // Mode grid: 2 columns, one cell per collapsed mode, top-aligned with the
  // ledger (legacy's flex row left the two boxes at their natural heights).
  const gridWidth = CONTENT_WIDTH * 0.45
  const gridX = MARGIN.left + CONTENT_WIDTH - gridWidth
  const gridColGap = 6
  const gridCellWidth = (gridWidth - gridColGap - 8) / 2
  const gridRowHeight = 9
  const gridRows = Math.max(1, Math.ceil(totals.modeWise.length / 2))
  const gridHeight = 6 + gridRows * gridRowHeight + 3

  doc.setDrawColor(0, 0, 0)
  doc.setLineWidth(0.5)
  doc.rect(gridX, summaryTop, gridWidth, gridHeight)

  totals.modeWise.forEach((mode, index) => {
    const col = index % 2
    const row = Math.floor(index / 2)
    const x = gridX + 4 + col * (gridCellWidth + gridColGap)
    const y = summaryTop + 7 + row * gridRowHeight

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(51, 51, 51)
    // Legacy title-cased the mode for the grid only: "Total Cash:".
    const pretty = mode.paymentMode.charAt(0) + mode.paymentMode.slice(1).toLowerCase()
    doc.text(`Total ${pretty}:`, x, y)
    doc.setTextColor(0, 0, 0)
    doc.text(money(mode.totalAmount), x + gridCellWidth, y, { align: 'right' })

    // `.grid-item` underlined each cell with a dashed hairline.
    doc.setLineDashPattern([0.6, 0.6], 0)
    doc.setLineWidth(0.3)
    doc.setDrawColor(170, 170, 170)
    doc.line(x, y + 1.5, x + gridCellWidth, y + 1.5)
    doc.setLineDashPattern([], 0)
  })

  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(0, 0, 0)
  doc.text(`Print Date & Time : ${printStamp}`, MARGIN.left, pageHeight - 10)

  return doc
}
