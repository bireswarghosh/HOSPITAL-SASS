import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { drawJsPDFHeader, type HospitalPrintSettings } from '@/components/opd-report/print-header'
import type { CaseWithTests } from '@/app/api/case-dtl-01/cases-with-tests/route'

/**
 * Single-patient lab sheet for the Patient ID Report popup ("View / Download").
 *
 * Same data as the popup list: one row per test line (Sl, Test, Rate, Status
 * derived from the `CancelTast` flag exactly like the on-screen pills), then a
 * totals row. Portrait A4, since a single patient rarely needs the landscape
 * width the multi-patient register uses.
 */

function amount(value: unknown): number {
  const n = Number.parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : 0
}

function rs(value: unknown): string {
  return `Rs.${amount(value).toFixed(2)}`
}

function statusLabel(cancel: string | null | undefined): string {
  const v = (cancel ?? '').trim().toUpperCase()
  if (v === '1' || v === 'Y') return 'Cancelled'
  if (v === '2') return 'Pending'
  return 'Reported'
}

/** A report is ready when every test line is out of pending. */
export function isReportReady(p: Pick<CaseWithTests, 'tests'>): boolean {
  return p.tests.length > 0 && p.tests.every((t) => (t.Cancel ?? '').trim() !== '2')
}

function formatDate(value: string | null): string {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()}`
}

const MARGIN = { left: 12, right: 12 }

function stampFooters(doc: jsPDF) {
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
    const stamp = `Generated : ${formatDate(now.toISOString())} ${now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })}`
    doc.text(stamp, MARGIN.left, pageHeight - 8)
    doc.text(`Page ${page} of ${pageCount}`, pageWidth - MARGIN.right, pageHeight - 8, {
      align: 'right',
    })
  }
}

export async function generatePatientLabPDF(
  p: CaseWithTests,
  settings: HospitalPrintSettings = {}
): Promise<jsPDF> {
  const doc = new jsPDF('p', 'mm', 'a4')
  const ready = isReportReady(p)
  const total = p.tests.reduce((s, t) => s + amount(t.Rate), 0)

  const y = await drawJsPDFHeader(
    doc,
    'PATIENT LAB REPORT',
    [
      `Patient : ${p.PatientName || '-'}`,
      `Patient ID : ${p.PatientId || '-'}    Date : ${formatDate(p.CaseDate)}`,
      `Age/Sex : ${p.Age ?? '-'}/${p.Sex ?? '-'}    Status : ${ready ? 'READY' : 'PENDING'}`,
    ].join('\n'),
    'portrait',
    settings
  )

  autoTable(doc, {
    head: [['#', 'Test', 'Rate', 'Status']],
    body: p.tests.map((t, i) => [
      String(i + 1),
      t.TestName || '-',
      rs(t.Rate),
      statusLabel(t.Cancel),
    ]),
    startY: y,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    styles: { fontSize: 8.5, cellPadding: 2.5, overflow: 'linebreak', textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      2: { cellWidth: 30, halign: 'right' },
      3: { cellWidth: 28, halign: 'center' },
    },
    foot: [
      [
        { content: 'TOTAL:', colSpan: 2, styles: { halign: 'right' } },
        { content: rs(total), styles: { halign: 'right' } },
        { content: `${p.tests.length} test${p.tests.length === 1 ? '' : 's'}`, styles: { halign: 'center' } },
      ],
    ],
    footStyles: {
      fillColor: [219, 234, 254],
      textColor: [30, 58, 138],
      fontStyle: 'bold',
      fontSize: 9,
    },
    didDrawPage: () => {
      stampFooters(doc)
    },
    margin: { ...MARGIN, bottom: 15 },
  })

  stampFooters(doc)

  return doc
}
