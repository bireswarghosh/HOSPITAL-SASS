import { jsPDF } from 'jspdf'
import autoTable, { type StylesProps } from 'jspdf-autotable'
import { drawJsPDFHeader, type HospitalPrintSettings } from '@/components/opd-report/print-header'

/**
 * Ported from legacy
 * `pages/bireswar_pages/outdoor/Other_Charges/AgentWiseSaleReport.jsx`.
 *
 * Legacy computed the same six numbers per case in five separate places (grand
 * totals, the due filter, `filteredTotals`, `agentContributions` and the per-agent
 * subtotal) and each copy was a hand-rolled reduce. They are folded into
 * `caseAmounts` here so the screen and the PDF cannot drift apart.
 */

export type AgentWiseTest = {
  TestId?: string | null
  TestName?: string | null
  Rate?: number | string | null
  CancelTast?: string | null
}

export type AgentWiseCase = {
  CaseId?: string | null
  CaseNo?: string | null
  CaseDate?: string | Date | null
  PatientName?: string | null
  DoctorName?: string | null
  Total?: number | string | null
  DescAmt?: number | string | null
  GrossAmt?: number | string | null
  Advance?: number | string | null
  ReceiptDiscount?: number | string | null
  ReceiptPaid?: number | string | null
  Balance?: number | string | null
  tests?: AgentWiseTest[] | null
}

export type AgentWiseGroup = {
  agentId?: number | null
  agentName?: string | null
  cases?: AgentWiseCase[] | null
}

export type AgentWiseTotals = {
  bill: number
  cancel: number
  disc: number
  net: number
  receipt: number
  balance: number
}

export type DueFilter = 'all' | 'due' | 'nodue'

export type AgentContribution = { name: string; amount: number }

const CANCELLED_FLAG = '1'

/** Legacy `(x) => Number.parseFloat(x || 0)`; NaN would poison every total. */
function amount(value: unknown): number {
  const n = Number.parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : 0
}

export function caseAmounts(c: AgentWiseCase | null | undefined): AgentWiseTotals {
  const tests = c?.tests ?? []
  let cancel = 0
  for (const t of tests) {
    if (String(t?.CancelTast ?? '') === CANCELLED_FLAG) cancel += amount(t?.Rate)
  }
  const bill = amount(c?.Total)
  // Legacy `Math.max(DescAmt, ReceiptDiscount)`: a discount booked on either the
  // bill or the receipt counts, but never both.
  const disc = Math.max(amount(c?.DescAmt), amount(c?.ReceiptDiscount))
  const net = Math.max(0, bill - cancel - disc)
  const receipt = amount(c?.ReceiptPaid)
  return { bill, cancel, disc, net, receipt, balance: Math.max(0, net - receipt) }
}

export function sumCases(cases: AgentWiseCase[] | null | undefined): AgentWiseTotals {
  const total: AgentWiseTotals = { bill: 0, cancel: 0, disc: 0, net: 0, receipt: 0, balance: 0 }
  for (const c of cases ?? []) {
    const a = caseAmounts(c)
    total.bill += a.bill
    total.cancel += a.cancel
    total.disc += a.disc
    total.net += a.net
    total.receipt += a.receipt
    total.balance += a.balance
  }
  return total
}

export function sumGroups(groups: AgentWiseGroup[] | null | undefined): AgentWiseTotals {
  const total: AgentWiseTotals = { bill: 0, cancel: 0, disc: 0, net: 0, receipt: 0, balance: 0 }
  for (const g of groups ?? []) {
    const t = sumCases(g?.cases)
    total.bill += t.bill
    total.cancel += t.cancel
    total.disc += t.disc
    total.net += t.net
    total.receipt += t.receipt
    total.balance += t.balance
  }
  return total
}

export function countCases(groups: AgentWiseGroup[] | null | undefined): number {
  return (groups ?? []).reduce((n, g) => n + (g?.cases?.length ?? 0), 0)
}

/**
 * Legacy's due filter:
 *   `if (cNet === 0) return dueFilter === 'nodue'`
 *   `return dueFilter === 'due' ? cBalance > 0 : cBalance <= 0`
 * so a fully-waived case always reads as "No Due" and never as "Due", even though
 * its balance is 0. That special case is kept.
 */
export function filterGroupsByDue(
  groups: AgentWiseGroup[] | null | undefined,
  dueFilter: DueFilter
): AgentWiseGroup[] {
  if (dueFilter === 'all') return (groups ?? []).filter((g) => (g?.cases?.length ?? 0) > 0)
  const out: AgentWiseGroup[] = []
  for (const g of groups ?? []) {
    const cases = (g?.cases ?? []).filter((c) => {
      const { net, balance } = caseAmounts(c)
      if (net === 0) return dueFilter === 'nodue'
      return dueFilter === 'due' ? balance > 0 : balance <= 0
    })
    if (cases.length > 0) out.push({ ...g, cases })
  }
  return out
}

/** Net per agent, zero-share groups dropped, biggest first - drives the share bar. */
export function agentContributions(
  groups: AgentWiseGroup[] | null | undefined
): AgentContribution[] {
  return (groups ?? [])
    .map((g) => ({ name: g?.agentName || 'Unknown', amount: sumCases(g?.cases).net }))
    .filter((a) => a.amount > 0)
    .sort((a, b) => b.amount - a.amount)
}

/** Legacy's `fmt`: dd/mm/yyyy, and an empty string for a missing date. */
export function formatReportDate(value: unknown): string {
  if (!value) return ''
  const d = value instanceof Date ? value : new Date(String(value))
  if (Number.isNaN(d.getTime())) return ''
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()}`
}

export function money(value: unknown): string {
  return amount(value).toFixed(2)
}

const MARGIN = { left: 10, right: 10 }

/** Landscape A4 leaves 277mm inside the margins; legacy's column percentages. */
const COL_WIDTHS: StylesProps['columnStyles'] = {
  0: { cellWidth: 30.5 },
  1: { cellWidth: 25 },
  2: { cellWidth: 88.6 },
  3: { cellWidth: 22.15, halign: 'right' },
  4: { cellWidth: 22.15, halign: 'right' },
  5: { cellWidth: 22.15, halign: 'right' },
  6: { cellWidth: 22.15, halign: 'right' },
  7: { cellWidth: 22.15, halign: 'right' },
  8: { cellWidth: 22.15, halign: 'right' },
}

const TABLE_HEAD = [
  'Case No',
  'Date',
  'Patient / Doctor / Tests',
  'Bill Amt',
  'Cancel Amt',
  'Discount',
  'NetAmt',
  'Receipt',
  'Balance',
]

/** Test list for one case, as a multi-line cell. */
function testsCell(c: AgentWiseCase): string[] {
  const lines: string[] = []
  for (const t of c.tests ?? []) {
    const rate = money(t?.Rate)
    const name = t?.TestName || t?.TestId || ''
    const cancelled = String(t?.CancelTast ?? '') === CANCELLED_FLAG
    lines.push(cancelled ? `- ${name}  [CANCELLED: ${rate}]` : `- ${name}  (${rate})`)
  }
  return lines
}

function patientCell(c: AgentWiseCase): string[] {
  const lines: string[] = [c?.PatientName || '-', `Dr. ${c?.DoctorName || 'SELF'}`]
  lines.push(...testsCell(c))
  return lines
}

function lastTableY(doc: jsPDF) {
  return (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 0
}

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
    const stamp = `Print Date & Time : ${formatReportDate(now)} ${now.toLocaleTimeString('en-IN', {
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

/**
 * Legacy printed by cloning `printRef.innerHTML` into a `window.open()` window and
 * calling `window.print()`. That window only carried the print stylesheet - none of
 * Bootstrap or the page's own `<style>` block - so the copied markup rendered
 * unstyled, and every `d-none`/`d-print-block` pair leaked both halves of the
 * agent card into the output. It also hard-coded "Page 1 of 1".
 *
 * The PDF below prints the content the page intended: hospital header, one table
 * per agent with its SUB TOTAL and Agent Given box, the Grand Total row and the
 * Grand Total Agent Given box, with real pagination. The screen-only chrome
 * (agent card header bar, per-agent "Summary for X" strip, stat cards, share bar)
 * is not part of the print area in legacy either and stays off the page.
 */
export async function generateAgentWiseSalePDF(
  groups: AgentWiseGroup[],
  fromDisplay: string,
  toDisplay: string,
  settings: HospitalPrintSettings = {}
): Promise<jsPDF> {
  const doc = new jsPDF('l', 'mm', 'a4')
  const pageHeight = doc.internal.pageSize.getHeight()
  const pageWidth = doc.internal.pageSize.getWidth()

  const title = 'AGENT WISE SALE REPORT (DETAIL)'
  const metaText = `As On : ${formatReportDate(new Date())}\nFrom : ${fromDisplay}\nTo : ${toDisplay}`
  let y = await drawJsPDFHeader(doc, title, metaText, 'landscape', settings)

  for (const group of groups) {
    const cases = group.cases ?? []
    if (cases.length === 0) continue

    if (y > pageHeight - 45) {
      doc.addPage()
      y = 20
    }

    // ---- agent title
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(139, 0, 0)
    doc.text(`AGENT NAME : ${(group.agentName || 'Unknown').toUpperCase()}`, MARGIN.left, y)
    const titleY = y + 1.5
    doc.setDrawColor(203, 213, 225)
    doc.setLineWidth(0.6)
    doc.line(MARGIN.left, titleY, pageWidth - MARGIN.right, titleY)
    y = titleY + 4

    // ---- case rows
    autoTable(doc, {
      head: [TABLE_HEAD],
      body: cases.map((c) => {
        const a = caseAmounts(c)
        return [
          c?.CaseNo || '-',
          formatReportDate(c?.CaseDate),
          { content: patientCell(c), styles: { halign: 'left' } },
          money(a.bill),
          money(a.cancel),
          money(a.disc),
          money(a.net),
          money(a.receipt),
          money(a.balance),
        ]
      }),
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
      margin: { ...MARGIN, bottom: 8 },
    })
    y = lastTableY(doc) + 2

    // ---- SUB TOTAL
    const sub = sumCases(cases)
    autoTable(doc, {
      body: [
        [
          { content: 'SUB TOTAL :', colSpan: 3, styles: { fontStyle: 'bold', halign: 'right' } },
          money(sub.bill),
          money(sub.cancel),
          money(sub.disc),
          money(sub.net),
          money(sub.receipt),
          money(sub.balance),
        ],
      ],
      startY: y,
      theme: 'grid',
      styles: {
        fontSize: 8,
        cellPadding: 2,
        fontStyle: 'bold',
        textColor: [29, 78, 216],
        fillColor: [248, 250, 252],
        lineColor: [148, 163, 184],
        lineWidth: { top: 0.4, bottom: 0.4 },
      },
      columnStyles: COL_WIDTHS,
      margin: MARGIN,
    })
    y = lastTableY(doc) + 3

    // ---- Agent Given box, right floated
    if (y > pageHeight - 30) {
      doc.addPage()
      y = 20
    }
    const boxW = 62
    const boxH = 7.5
    const boxX = pageWidth - MARGIN.right - boxW
    doc.setFillColor(255, 251, 235)
    doc.setDrawColor(253, 230, 138)
    doc.setLineWidth(0.4)
    doc.roundedRect(boxX, y, boxW, boxH, 1.2, 1.2, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(180, 83, 9)
    doc.text(`Agent Given: ${money(sub.disc)}`, boxX + boxW / 2, y + 4.9, { align: 'center' })
    y += boxH + 5
  }

  // ---- Grand Total
  const grand = sumGroups(groups)
  if (y > pageHeight - 40) {
    doc.addPage()
    y = 20
  }
  autoTable(doc, {
    body: [
      [
        { content: 'Grand Total :', colSpan: 3, styles: { fontStyle: 'bold', halign: 'right' } },
        money(grand.bill),
        money(grand.cancel),
        money(grand.disc),
        money(grand.net),
        money(grand.receipt),
        money(grand.balance),
      ],
    ],
    startY: y,
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 2.5,
      fontStyle: 'bold',
      textColor: [185, 28, 28],
      fillColor: [254, 242, 242],
      lineColor: [185, 28, 28],
      lineWidth: 0.6,
    },
    columnStyles: COL_WIDTHS,
    margin: MARGIN,
  })
  y = lastTableY(doc) + 6

  // ---- Grand Total Agent Given box
  const gW = 82
  const gH = 9
  const gX = pageWidth - MARGIN.right - gW
  doc.setFillColor(240, 253, 244)
  doc.setDrawColor(167, 243, 208)
  doc.setLineWidth(0.4)
  doc.roundedRect(gX, y, gW, gH, 1.2, 1.2, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(21, 128, 61)
  doc.text(`Grand Total Agent Given: ${money(grand.disc)}`, gX + gW / 2, y + 5.9, {
    align: 'center',
  })

  stampFooters(doc, fromDisplay, toDisplay)
  return doc
}
