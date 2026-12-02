import { jsPDF } from 'jspdf'
import autoTable, { type StylesProps } from 'jspdf-autotable'
import { drawJsPDFHeader, type HospitalPrintSettings } from '@/components/opd-report/print-header'

export type OtherBillRow = {
  OutBillNo?: string | null
  RegistrationId?: string | null
  PatientName?: string | null
  OutBillDate?: string | null
  Amount?: number | null
  PaymentType?: number | null
  BANK?: string | null
  Cheque?: string | null
}

export type OtherBillReceipt = {
  ReceiptNo: string
  RegistrationId: string
  Patient: string
  PVisitDate: string
  PaidAmount: number
  TransNo: string
}

export type OtherBillMode = {
  paymentMode: string
  totalAmount: number
  receipts: OtherBillReceipt[]
}

export type OtherBillReport = {
  modeWise: OtherBillMode[]
  grandTotal: number
  totalReceipts: number
}

/** Legacy `modeMap` keyed by the raw `PaymentType`, plus the null bucket. */
const PAYMENT_MODE_LABELS: Record<string, string> = {
  '0': 'Cash',
  '1': 'Card',
  '2': 'Cheque',
  '3': 'UPI',
  null: 'Others',
}

/**
 * The order the mode sections are printed in. Legacy collected groups in a plain
 * object and read them back with `Object.values`, so JavaScript's own key rules
 * decided the order: the numeric-looking keys ("0".."3") are integer indices and
 * always come first in ascending order, and non-integer keys such as "null" follow
 * in insertion order. That happened to yield Cash, Card, Cheque, UPI, Others, which
 * is the order the summary box reads in anyway, so it is pinned here explicitly
 * instead of being inherited from key-coercion behaviour.
 */
const MODE_ORDER = ['Cash', 'Card', 'Cheque', 'UPI', 'Others'] as const

const MARGIN = { left: 10, right: 10 }

/** A4 portrait is 210mm wide, so 190mm of table sits inside the 10mm margins. */
const COL_WIDTHS: StylesProps['columnStyles'] = {
  0: { cellWidth: 28 },
  1: { cellWidth: 42 },
  2: { cellWidth: 30 },
  3: { cellWidth: 40 },
  4: { cellWidth: 24, halign: 'right' },
  5: { cellWidth: 26 },
}

const TABLE_HEAD = [
  'Bill No',
  'RegistrationId',
  'Date',
  'Patient',
  'Amount',
  'Trans No',
]

function lastTableY(doc: jsPDF) {
  return (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 0
}

function text(value: unknown, fallback = '-'): string {
  const raw = value === null || value === undefined ? '' : String(value)
  return raw.trim() ? raw : fallback
}

/**
 * Legacy grouped receipts by `PaymentType` and fell back to "Others" for any value
 * it did not recognise. The same fallback is kept, but an `undefined`
 * `PaymentType` is treated as null instead of throwing on `.toString()` the way
 * the legacy key expression did.
 */
function modeKeyFor(paymentType: number | null | undefined): string {
  return paymentType === null || paymentType === undefined ? 'null' : String(paymentType)
}

function transNoFor(row: OtherBillRow): string {
  const parts = [row.BANK, row.Cheque]
    .map((value) => (value === null || value === undefined ? '' : String(value).trim()))
    .filter((value) => value.length > 0)
  return parts.length ? parts.join(', ') : '-'
}

export function groupOtherChargesByMode(rows: OtherBillRow[]): OtherBillReport {
  const groups = new Map<string, OtherBillMode>()
  let grandTotal = 0
  let totalReceipts = 0

  for (const row of rows ?? []) {
    const key = modeKeyFor(row.PaymentType)
    let group = groups.get(key)
    if (!group) {
      group = {
        paymentMode: PAYMENT_MODE_LABELS[key] ?? 'Others',
        totalAmount: 0,
        receipts: [],
      }
      groups.set(key, group)
    }

    const amount = Number(row.Amount || 0)
    group.totalAmount += amount
    grandTotal += amount
    totalReceipts += 1

    group.receipts.push({
      ReceiptNo: text(row.OutBillNo),
      RegistrationId: text(row.RegistrationId),
      Patient: text(row.PatientName),
      // Legacy printed the raw ISO day (`OutBillDate.split('T')[0]`), not a
      // formatted date, so the column is reproduced as it was.
      PVisitDate: text(row.OutBillDate ? String(row.OutBillDate).split('T')[0] : ''),
      PaidAmount: amount,
      TransNo: transNoFor(row),
    })
  }

  const rank = (mode: string) => {
    const index = (MODE_ORDER as readonly string[]).indexOf(mode)
    return index === -1 ? MODE_ORDER.length : index
  }

  return {
    modeWise: [...groups.values()].sort((a, b) => rank(a.paymentMode) - rank(b.paymentMode)),
    grandTotal,
    totalReceipts,
  }
}

export async function generateOtherBillPDF(
  report: OtherBillReport,
  fromDisplay: string,
  toDisplay: string,
  settings: HospitalPrintSettings = {}
): Promise<jsPDF> {
  const doc = new jsPDF('p', 'mm', 'a4')
  const pageHeight = doc.internal.pageSize.getHeight()
  const pageWidth = doc.internal.pageSize.getWidth()

  const title = 'Other Charges Bill-OUTDOOR'
  // Legacy passed the two dates and the print time as separate <br/>-separated
  // lines. The shared header lays the meta text out in a narrow fixed column, so
  // a single line is clipped mid-date; one line per field keeps both dates whole.
  const metaText = `Date From: ${fromDisplay}\nDate To: ${toDisplay}`
  let currentY = await drawJsPDFHeader(doc, title, metaText, 'portrait', settings)

  const { modeWise, grandTotal } = report

  const totalFor = (mode: string) =>
    modeWise.find((entry) => entry.paymentMode.toLowerCase() === mode.toLowerCase())?.totalAmount ?? 0

  const summaryRows: Array<[string, number, boolean]> = [
    ['Total Receipt', grandTotal, true],
    ['Cash', totalFor('Cash'), false],
    ['Card', totalFor('Card'), false],
    ['Cheque', totalFor('Cheque'), false],
    ['UPI', totalFor('UPI'), false],
    ['Others', totalFor('Others'), false],
  ]

  for (const mode of modeWise) {
    // A mode section needs room for its own title bar, at least one receipt and
    // the TOTAL row; start a fresh page rather than let the heading be orphaned.
    if (currentY > pageHeight - 55) {
      doc.addPage()
      currentY = 20
    }

    doc.setFillColor(230, 230, 230)
    doc.rect(MARGIN.left, currentY - 4.5, 3, 6, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(0, 0, 0)
    doc.text(mode.paymentMode.toUpperCase(), MARGIN.left + 5, currentY)
    currentY += 4

    autoTable(doc, {
      head: [TABLE_HEAD],
      body: mode.receipts.map((receipt) => [
        receipt.ReceiptNo,
        receipt.RegistrationId,
        receipt.PVisitDate,
        receipt.Patient,
        receipt.PaidAmount.toFixed(2),
        receipt.TransNo,
      ]),
      startY: currentY,
      theme: 'grid',
      headStyles: {
        fillColor: [242, 242, 242],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
        fontSize: 9,
        halign: 'center',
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
            content: 'TOTAL',
            colSpan: 4,
            styles: { fontStyle: 'bold', halign: 'right' },
          },
          {
            content: mode.totalAmount.toFixed(2),
            styles: { fontStyle: 'bold', halign: 'right' },
          },
          '',
        ],
      ],
      startY: currentY,
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.5 },
      columnStyles: COL_WIDTHS,
      margin: MARGIN,
    })
    currentY = lastTableY(doc) + 8
  }

  if (currentY > pageHeight - 70) {
    doc.addPage()
    currentY = 20
  }

  // Summary box, right aligned, as in the legacy print stylesheet.
  const boxWidth = 92
  const boxX = pageWidth - MARGIN.right - boxWidth
  const rowHeight = 7
  const boxHeight = 8 + summaryRows.length * rowHeight + 4
  const boxY = currentY + 5

  doc.setDrawColor(0, 0, 0)
  doc.setLineWidth(0.5)
  doc.rect(boxX, boxY, boxWidth, boxHeight)

  summaryRows.forEach(([label, value, isBold], index) => {
    const rowY = boxY + 6 + index * rowHeight
    if (isBold) {
      doc.setLineWidth(0.5)
      doc.line(boxX, rowY - 4, boxX + boxWidth, rowY - 4)
    }
    doc.setFont('helvetica', isBold ? 'bold' : 'normal')
    doc.setFontSize(9)
    doc.setTextColor(0, 0, 0)
    doc.text(label, boxX + 5, rowY)
    doc.text(value.toFixed(2), boxX + boxWidth - 5, rowY, { align: 'right' })
  })

  const now = new Date()
  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(0, 0, 0)
  doc.text(
    `Print Date & Time : ${now.toLocaleDateString('en-GB')} ${now.toLocaleTimeString('en-GB', {
      hour12: false,
    })}`,
    MARGIN.left,
    pageHeight - 10
  )

  return doc
}
