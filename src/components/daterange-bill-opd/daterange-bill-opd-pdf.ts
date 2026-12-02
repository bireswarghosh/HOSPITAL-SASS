import { jsPDF } from 'jspdf'
import autoTable, { type StylesProps } from 'jspdf-autotable'
import { drawJsPDFHeader, type HospitalPrintSettings } from '@/components/opd-report/print-header'

/** One payment taken against a visit, as stored in `patientvisit.paymentMethods`. */
export type VisitPayment = {
  type?: string | number | null
  amount?: string | number | null
  utrNumber?: string | null
  chequeNumber?: string | null
}

export type OpdBillRow = {
  PVisitId?: number | string | null
  RegistrationId?: string | null
  PatientName?: string | null
  PVisitDate?: string | null
  paymentMethods?: string | null
}

export type OpdBillReceipt = {
  ReceiptNo: string
  Patient: string
  PVisitDate: string
  PaidAmount: number
  Remarks: string
}

export type OpdBillMode = {
  paymentMode: string
  totalAmount: number
  receipts: OpdBillReceipt[]
}

export type OpdBillReport = {
  modeWise: OpdBillMode[]
  grandTotal: number
  totalReceipts: number
}

/** Legacy `modeMap`, keyed by the backend's grouping bucket. */
const MODE_LABELS = { type0: 'Cash', type1: 'UPI', type2: 'Bank', typeNull: 'Others' } as const

type Bucket = keyof typeof MODE_LABELS

/**
 * The buckets are always emitted, in this order. Legacy iterated `Object.keys`
 * over the object the backend built, which always carried all four keys in
 * literal order, so a range with no UPI receipts still printed an empty UPI
 * table with a 0.00 TOTAL. That is reproduced here rather than silently dropped.
 */
const BUCKETS: Bucket[] = ['type0', 'type1', 'type2', 'typeNull']

const MARGIN = { left: 10, right: 10 }

/** A4 portrait leaves 190mm inside the 10mm margins; five equal columns. */
const COL_WIDTHS: StylesProps['columnStyles'] = {
  0: { cellWidth: 38 },
  1: { cellWidth: 38 },
  2: { cellWidth: 38 },
  3: { cellWidth: 38, halign: 'right' },
  4: { cellWidth: 38 },
}

const TABLE_HEAD = ['Reg Id', 'Date', 'Patient', 'Paid', 'Trans Num']

function lastTableY(doc: jsPDF) {
  return (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 0
}

function text(value: unknown, fallback = '-'): string {
  const raw = value === null || value === undefined ? '' : String(value)
  return raw.trim() ? raw : fallback
}

/**
 * Legacy pushed the visit into `typeNull` whenever `paymentMethods` was falsy,
 * unparseable, or an empty array - and it did so *without* a `payment` key, so
 * the receipt rendered at 0.00 with a `-` transaction reference. All three cases
 * are kept.
 */
function parsePayments(raw: string | null | undefined): VisitPayment[] | null {
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return null
  return parsed as VisitPayment[]
}

function remarksFor(payment: VisitPayment | undefined): string {
  return text(payment?.utrNumber || payment?.chequeNumber)
}

export function groupVisitsByPaymentMode(rows: OpdBillRow[]): OpdBillReport {
  const groups: Record<Bucket, OpdBillMode> = {
    type0: { paymentMode: MODE_LABELS.type0, totalAmount: 0, receipts: [] },
    type1: { paymentMode: MODE_LABELS.type1, totalAmount: 0, receipts: [] },
    type2: { paymentMode: MODE_LABELS.type2, totalAmount: 0, receipts: [] },
    typeNull: { paymentMode: MODE_LABELS.typeNull, totalAmount: 0, receipts: [] },
  }
  let grandTotal = 0
  let totalReceipts = 0

  const push = (bucket: Bucket, row: OpdBillRow, payment?: VisitPayment) => {
    const amount = Number(payment?.amount || 0)
    const group = groups[bucket]
    group.totalAmount += amount
    grandTotal += amount
    totalReceipts += 1
    group.receipts.push({
      ReceiptNo: text(row.RegistrationId),
      Patient: text(row.PatientName),
      // Legacy printed the raw ISO day. Unlike the Other-charges port this one
      // called `.split` unguarded, so a null PVisitDate threw; it is guarded here.
      PVisitDate: text(row.PVisitDate ? String(row.PVisitDate).split('T')[0] : ''),
      PaidAmount: amount,
      Remarks: remarksFor(payment),
    })
  }

  for (const row of rows ?? []) {
    const payments = parsePayments(row.paymentMethods)
    if (!payments) {
      push('typeNull', row)
      continue
    }
    for (const payment of payments) {
      const type = String(payment?.type ?? '')
      if (type === '0') push('type0', row, payment)
      else if (type === '1') push('type1', row, payment)
      else if (type === '2') push('type2', row, payment)
      else push('typeNull', row, payment)
    }
  }

  return {
    modeWise: BUCKETS.map((bucket) => groups[bucket]),
    grandTotal,
    totalReceipts,
  }
}

export async function generateOpdBillPDF(
  report: OpdBillReport,
  fromDisplay: string,
  toDisplay: string,
  settings: HospitalPrintSettings = {}
): Promise<jsPDF> {
  const doc = new jsPDF('p', 'mm', 'a4')
  const pageHeight = doc.internal.pageSize.getHeight()
  const pageWidth = doc.internal.pageSize.getWidth()

  const title = 'CASH REGISTER REPORT-Outdoor'
  // One line per field: the shared header lays meta text out in a narrow column,
  // so a single line is clipped mid-date.
  const metaText = `Date From: ${fromDisplay}\nDate To: ${toDisplay}`
  let currentY = await drawJsPDFHeader(doc, title, metaText, 'portrait', settings)

  const { modeWise, grandTotal } = report

  const totalFor = (mode: string) =>
    modeWise.find((entry) => entry.paymentMode.toLowerCase() === mode.toLowerCase())?.totalAmount ?? 0

  // Legacy emphasised the *last* row (Others) here, unlike the Other-charges
  // report which emphasised its first. Kept as it was.
  const summaryRows: Array<[string, number, boolean]> = [
    ['Total', grandTotal, false],
    ['Cash', totalFor('Cash'), false],
    ['Bank', totalFor('Bank'), false],
    ['UPI', totalFor('UPI'), false],
    ['Others', totalFor('Others'), true],
  ]

  for (const mode of modeWise) {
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
        receipt.PVisitDate,
        receipt.Patient,
        receipt.PaidAmount.toFixed(2),
        receipt.Remarks,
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
          { content: 'TOTAL', colSpan: 3, styles: { fontStyle: 'bold', halign: 'right' } },
          { content: mode.totalAmount.toFixed(2), styles: { fontStyle: 'bold', halign: 'right' } },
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
