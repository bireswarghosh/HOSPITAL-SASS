import { jsPDF } from 'jspdf'
import autoTable, { type StylesProps } from 'jspdf-autotable'
import { drawJsPDFHeader, type HospitalPrintSettings } from '@/components/opd-report/print-header'

/**
 * Ported from legacy
 * `templates/DiagnosisMaster/report/CancelTest.jsx`
 * (route `/CancelTest`, permission `diagReport_cancelTest`).
 *
 * Legacy built the printed copy by cloning `printRef.current.innerHTML` - a
 * `display:none` div holding an eight-column table plus a `tfoot` total row -
 * into a `window.open()` window, then calling `window.print()` after a blind
 * `setTimeout(..., 400)`. The same content is generated here directly, with
 * real pagination, so a long register cannot come out blank or split badly.
 *
 * Landscape A4 rather than legacy's portrait. The printed table carries eight
 * columns, two of them free text (`Narration`, and `Cancelled By` from a name
 * pool) plus a `Patient Name` that is 50 characters wide. In portrait A4 that
 * is ~190mm for six columns of content, which forces a 5-6pt font to stay
 * legible. Landscape gives 277mm. Same document, readable.
 */

export type CancelledTestRow = {
  CaseId?: string | null
  PatientName?: string | null
  Phone?: string | null
  CaseDate?: string | Date | null
  CancelledBy?: string | null
  Narration?: string | null
  TestId?: string | null
  TestName?: string | null
  Amount?: string | number | null
  CancelTast?: string | null
}

/**
 * Legacy summed with `parseFloat(t.Amount || 0)`, which yields `NaN` for
 * anything unparseable and then poisons the whole accumulator - one blank or
 * malformed `Rate` blanked the running total *and* the `Total Count` line was
 * already safe, so the two cards disagreed. Each row is parsed independently
 * and a non-finite value is treated as 0.
 */
export function cancelledAmount(value: unknown): number {
  const n = Number.parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : 0
}

export function money(value: unknown): string {
  return cancelledAmount(value).toFixed(2)
}

/**
 * The card and the print footer both need the same two numbers, and legacy
 * derived them independently (`testsList.length` and a `reduce` over the rows).
 * Deriving them together here keeps the two summary cards and the printed
 * `tfoot` from ever disagreeing.
 */
export function cancelledTotals(rows: CancelledTestRow[] | null | undefined): {
  totalCancelledCount: number
  totalCancelledAmount: number
} {
  let totalCancelledAmount = 0
  for (const row of rows ?? []) {
    totalCancelledAmount += cancelledAmount(row?.Amount)
  }
  return { totalCancelledCount: (rows ?? []).length, totalCancelledAmount }
}

/** `en-IN` currency, as the two summary cards render it. */
export function formatInr(value: unknown): string {
  return `₹${cancelledAmount(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/**
 * Legacy printed `new Date(test.CaseDate).toLocaleDateString('en-IN')`, which
 * yields `dd/mm/yyyy` for `en-IN`. The same format is produced here explicitly
 * so the on-screen table, the print table and the PDF cannot drift apart with
 * the host locale, and a missing or unparseable date renders as `-` rather than
 * `Invalid Date`.
 */
export function formatCaseDate(value: unknown): string {
  if (!value) return '-'
  const d = value instanceof Date ? value : new Date(String(value))
  if (Number.isNaN(d.getTime())) return '-'
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()}`
}

/**
 * PDF currency prefix. jsPDF's built-in fonts are WinAnsi-encoded with no glyph
 * for U+20B9, so the real rupee sign is not dropped - jsPDF falls back and emits
 * the run spaced out (`¹ 9 6 0 0 . 0 0`). `Rs.` is what the sibling
 * `opd-report-pdf.ts` and `deptwise-test-report-pdf.ts` already use for the same
 * reason. The on-screen cards keep the real `₹`.
 */
function rs(value: unknown): string {
  return `Rs.${money(value)}`
}

const MARGIN = { left: 10, right: 10 }

/** Landscape A4 leaves 277mm inside 10mm margins. */
const COL_WIDTHS: StylesProps['columnStyles'] = {
  0: { cellWidth: 10, halign: 'right' },
  1: { cellWidth: 30 },
  2: { cellWidth: 22 },
  3: { cellWidth: 42 },
  4: { cellWidth: 55 },
  5: { cellWidth: 24, halign: 'right' },
  6: { cellWidth: 58 },
  7: { cellWidth: 36 },
}

const TABLE_HEAD = [
  '#',
  'Case ID',
  'Case Date',
  'Patient Name',
  'Test Name',
  'Amount',
  'Narration',
  'Cancelled By User',
]

function stampFooters(doc: jsPDF, fromDisplay: string, toDisplay: string) {
  const pageCount = doc.getNumberOfPages()
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page)
    const pageHeight = doc.internal.pageSize.getHeight()
    const pageWidth = doc.internal.pageSize.getWidth()

    doc.setDrawColor(203, 213, 225)
    doc.setLineWidth(0.2)
    doc.line(MARGIN.left, pageHeight - 12, pageWidth - MARGIN.right, pageHeight - 12)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(100, 116, 139)

    const now = new Date()
    const stamp = `Print Date & Time : ${formatCaseDate(now)} ${now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })}`
    doc.text(stamp, MARGIN.left, pageHeight - 8)
    doc.text(
      `From : ${fromDisplay}    To : ${toDisplay}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    )
    doc.text(`Page ${page} of ${pageCount}`, pageWidth - MARGIN.right, pageHeight - 8, {
      align: 'right',
    })
  }
}

export async function generateCancelledTestPDF(
  rows: CancelledTestRow[],
  fromDisplay: string,
  toDisplay: string,
  settings: HospitalPrintSettings = {}
): Promise<jsPDF> {
  const doc = new jsPDF('l', 'mm', 'a4')
  const { totalCancelledCount, totalCancelledAmount } = cancelledTotals(rows)

  const y = await drawJsPDFHeader(
    doc,
    'CANCEL TEST REGISTER',
    [
      `As On : ${formatCaseDate(new Date())}`,
      `Period : ${fromDisplay} to ${toDisplay}`,
      `Total Cancelled Tests : ${totalCancelledCount}`,
      `Total Cancelled Amount : ${rs(totalCancelledAmount)}`,
    ].join('\n'),
    'landscape',
    settings
  )

  autoTable(doc, {
    head: [TABLE_HEAD],
    body: (rows ?? []).map((t, i) => [
      String(i + 1),
      t?.CaseId || '-',
      formatCaseDate(t?.CaseDate),
      t?.PatientName || '-',
      t?.TestName || t?.TestId || '-',
      money(t?.Amount),
      t?.Narration || '',
      t?.CancelledBy || '',
    ]),
    startY: y,
    theme: 'grid',
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [30, 41, 59],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center',
    },
    styles: { fontSize: 8, cellPadding: 2, overflow: 'linebreak', textColor: [30, 41, 59] },
    columnStyles: COL_WIDTHS,
    // jspdf-autotable v5 dropped the top-level `halign` cell key; per-cell
    // alignment now goes in `styles`.
    foot: [
      [
        { content: 'TOTAL CANCELLED AMOUNT:', colSpan: 5, styles: { halign: 'right' } },
        { content: rs(totalCancelledAmount), colSpan: 1, styles: { halign: 'right' } },
        { content: `Total Count: ${totalCancelledCount}`, colSpan: 2, styles: { halign: 'right' } },
      ],
    ],
    footStyles: {
      fillColor: [248, 250, 252],
      textColor: [30, 41, 59],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    didDrawPage: () => {
      stampFooters(doc, fromDisplay, toDisplay)
    },
    margin: { ...MARGIN, bottom: 15 },
  })

  // `didDrawPage` runs before the final page exists on the first pass; stamping
  // once more after the table is complete guarantees a footer on every page.
  stampFooters(doc, fromDisplay, toDisplay)

  return doc
}
