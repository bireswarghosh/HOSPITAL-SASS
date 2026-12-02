import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { HospitalPrintSettings } from '@/components/opd-report/print-header'

/**
 * Modern money receipt PDF for the Money Receipt screen (per-row Print/PDF).
 *
 * Matches the approved receipt design: deep-green top bar, circular logo +
 * brand block, receipt-id panel, six patient info cards, service-details
 * table with green head and highlighted total, payment note + settlement
 * summary with a solid-green BALANCE DUE row, and a footer stamp.
 *
 * Data mirrors the legacy `MoneyReceipt.jsx` receipt: letterhead, receipt /
 * case / patient block, test lines (cancelled tests print at 0 with a mark),
 * previous receipts of the same case with running advance/discount, the
 * current payment methods, and the balance due.
 */

export type ReceiptTestLine = {
  TestName?: string | null
  TestId?: string | number | null
  Rate?: string | number | null
  DeliveryDate?: string | null
  CancelTast?: string | null
}

export type ReceiptCaseInfo = {
  CaseId?: string | null
  CaseNo?: string | null
  CaseDate?: string | null
  PatientName?: string | null
  Age?: number | string | null
  AgeType?: string | null
  Sex?: string | null
  Add1?: string | null
  Add2?: string | null
  Add3?: string | null
  Phone?: string | null
  /** `case01` keeps the mobile in either column depending on the entry path. */
  MobileNo?: string | null
  DoctorName?: string | null
  GrossAmt?: number | string | null
  /** Case-level discount (Total − Bill): already adjusted inside Bill Amount. */
  DescAmt?: number | string | null
  /** Case total before the case-level discount (informational). */
  Total?: number | string | null
}

export type ReceiptPrevRow = {
  ReceiptId?: string | null
  ReceiptNo?: string | null
  Amount?: number | string | null
  DiscAmt?: number | string | null
}

export type MoneyReceiptDoc = {
  ReceiptNo?: string | null
  ReceiptId?: string | null
  ReffId?: string | null
  ReceiptDate?: string | null
  ReceiptTime?: string | null
  PatientName?: string | null
  Phone?: string | null
  BillAmount?: number | string | null
  DiscAmt?: number | string | null
  Amount?: number | string | null
  Balance?: number | string | null
  Narration?: string | null
  paymentMethods?: { Method?: string | null; Amount?: number | string | null }[] | null
}

function amount(value: unknown): number {
  const n = Number.parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : 0
}

function rs(value: unknown): string {
  return amount(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function isCancelled(cancel: unknown): boolean {
  return String(cancel ?? '').trim() === '1'
}

function formatDate(value: unknown): string {
  if (!value) return '-'
  const d = new Date(String(value))
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()}`
}

/** 23-09-2026 style delivery dates, like the approved design. */
function formatDelivery(value: unknown): string {
  if (!value) return '-'
  const s = String(value).slice(0, 10)
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}-${m[2]}-${m[1]}`
  return s
}

/** "23 SEP 2026" style receipt date, like the approved design. */
function formatStampDate(value: unknown): string {
  if (!value) return '-'
  const d = new Date(String(value))
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10)
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
  return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`
}

function fitText(doc: jsPDF, text: string, maxWidth: number, fontSize: number): string {
  doc.setFontSize(fontSize)
  if (doc.getTextWidth(text) <= maxWidth) return text
  let out = text
  while (out.length > 4 && doc.getTextWidth(`${out}…`) > maxWidth) {
    out = out.slice(0, -1)
  }
  return `${out}…`
}

// Palette sampled from the approved design.
const GREEN: [number, number, number] = [0, 107, 87]
const MINT_BG: [number, number, number] = [240, 250, 247]
const MINT_BAND: [number, number, number] = [241, 248, 246]
const MINT_TOTAL: [number, number, number] = [233, 246, 241]
const RING: [number, number, number] = [215, 238, 231]
const CARD_BORDER: [number, number, number] = [211, 228, 223]
const INK: [number, number, number] = [32, 54, 48]
const MUTED: [number, number, number] = [92, 116, 109]

const MARGIN = 7

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch('/assets/lords.png')
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise<string | null>((resolve) => {
      const fr = new FileReader()
      fr.onload = () => resolve(typeof fr.result === 'string' ? fr.result : null)
      fr.onerror = () => resolve(null)
      fr.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

export type ReceiptPrintData = {
  receipt: MoneyReceiptDoc
  caseInfo: ReceiptCaseInfo | null
  tests: ReceiptTestLine[]
  previous: ReceiptPrevRow[]
}

export async function generateMoneyReceiptPDF(
  data: ReceiptPrintData,
  settings: HospitalPrintSettings = {},
  pageSize: 'a4' | 'half' = 'a4'
): Promise<jsPDF> {
  // 'half' = 6-inch landscape sheet (210 x 152.4 mm, 8.27in x 6in), matching
  // the approved receipt design. jsPDF orients custom sizes, so landscape
  // orientation is required to keep 210mm as the width.
  const doc = new jsPDF(pageSize === 'half' ? 'l' : 'p', 'mm', pageSize === 'half' ? [210, 152.4] : 'a4')
  const pageWidth = doc.internal.pageSize.getWidth()
  const { receipt, caseInfo, tests, previous } = data

  const hospitalName = (settings.hospitalName || 'LORDS HEALTH CARE (NURSING HOME)').toUpperCase()
  const isLords = hospitalName.includes('LORDS')

  const priorPaid = previous.reduce((s, r) => s + amount(r.Amount), 0)
  const priorDisc = previous.reduce((s, r) => s + amount(r.DiscAmt), 0)
  const testTotal = tests.reduce((s, t) => s + (isCancelled(t.CancelTast) ? 0 : amount(t.Rate)), 0)
  const methods: { Method?: string | null; Amount?: number | string | null }[] = Array.isArray(
    receipt.paymentMethods
  )
    ? receipt.paymentMethods
    : []
  const paidVia = methods.length > 0 ? String(methods[0]?.Method || 'CASH').toUpperCase() : 'CASH'

  const logo = await loadLogoDataUrl()
  const logoFormat = 'PNG'

  let y = 0

  // ---- Top bar (full bleed) ----
  doc.setFillColor(...GREEN)
  doc.rect(0, y, pageWidth, 4, 'F')
  y += 6

  // ---- Header: logo | brand | receipt-id ----
  const logoCx = MARGIN + 10
  const logoCy = y + 10
  const logoR = 10
  doc.setFillColor(237, 248, 244)
  doc.circle(logoCx, logoCy, logoR, 'F')
  if (logo) {
    try {
      // Inscribed square so the artwork stays inside the ring.
      const side = (logoR * 2) / Math.SQRT2
      doc.addImage(logo, logoFormat, logoCx - side / 2, logoCy - side / 2, side, side)
    } catch {
      /* fall through to the monogram */
    }
  }
  if (!logo) {
    doc.setTextColor(...GREEN)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(14)
    doc.text('L', logoCx, logoCy + 4.5, { align: 'center' })
  }
  doc.setDrawColor(...RING)
  doc.setLineWidth(1)
  doc.circle(logoCx, logoCy, logoR, 'S')

  const brandX = MARGIN + 22
  doc.setTextColor(...GREEN)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  const brandName = fitText(doc, hospitalName, 100, 15)
  doc.text(brandName, brandX, y + 5)
  doc.setFontSize(8)
  doc.text(isLords ? 'NURSING HOME' : 'RECEIPT', brandX, y + 9.5)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.3)
  doc.setTextColor(...MUTED)
  let by = y + 13
  if (isLords) {
    doc.setFont('helvetica', 'bold')
    doc.text('(A UNIT OF MJJ ENTERPRISES PVT. LTD.)', brandX, by)
    doc.setFont('helvetica', 'normal')
    by += 3.4
  }
  const addrLines = doc.splitTextToSize(
    settings.address ||
      '13/3, Circular 2nd Bye Lane, Kona Expressway, (Near Jumanabala Balika Vidyalaya) Shibpur, Howrah-711 102, W.B.',
    100
  ) as string[]
  addrLines.slice(0, 2).forEach((line) => {
    doc.text(line, brandX, by)
    by += 3.2
  })
  doc.text(
    fitText(
      doc,
      `${settings.email || 'patientdesk@lordshealthcare.org'}  |  ${settings.website || 'www.lordshealthcare.org'}  |  ${settings.phone || '8272904444'}`,
      100,
      6.3
    ),
    brandX,
    by
  )

  // Receipt-id panel
  const panelX = pageWidth - MARGIN - 62
  const panelW = 62
  const panelH = 24
  doc.setFillColor(...MINT_BG)
  doc.roundedRect(panelX, y, panelW, panelH, 2.5, 2.5, 'F')
  doc.setFillColor(...GREEN)
  doc.rect(panelX, y + 2.5, 2.5, panelH - 5, 'F')
  doc.setTextColor(...GREEN)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('MONEY RECEIPT', panelX + 6, y + 8)
  doc.setFontSize(8)
  doc.text(fitText(doc, receipt.ReceiptNo || receipt.ReceiptId || '-', panelW - 10, 8), panelX + 6, y + 14)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.8)
  doc.setTextColor(...MUTED)
  doc.text(
    `${formatStampDate(receipt.ReceiptDate)}  •  ${receipt.ReceiptTime || ''}`.trim(),
    panelX + 6,
    y + 19
  )

  y += 28
  doc.setDrawColor(...CARD_BORDER)
  doc.setLineWidth(0.3)
  doc.line(MARGIN, y, pageWidth - MARGIN, y)
  y += 4

  // ---- Patient cards (3 x 2 grid) ----
  const cards: Array<[string, string]> = [
    ['PATIENT', receipt.PatientName || caseInfo?.PatientName || '-'],
    ['CASE NO', receipt.ReffId || caseInfo?.CaseNo || '-'],
    ['AGE / SEX', `${caseInfo?.Age ?? '-'} / ${caseInfo?.Sex ?? '-'}`],
    ['PHONE', receipt.Phone || caseInfo?.Phone || '-'],
    ['CASE DATE', formatDate(caseInfo?.CaseDate)],
    ['DOCTOR', caseInfo?.DoctorName ? `Dr. ${caseInfo.DoctorName}` : '-'],
  ]
  const gap = 2
  const cardW = (pageWidth - MARGIN * 2 - gap * 2) / 3
  const cardH = 12
  doc.setFont('helvetica', 'bold')
  cards.forEach(([label, value], i) => {
    const col = i % 3
    const row = Math.floor(i / 3)
    const cx = MARGIN + col * (cardW + gap)
    const cy = y + row * (cardH + gap)
    doc.setDrawColor(...CARD_BORDER)
    doc.setLineWidth(0.3)
    doc.roundedRect(cx, cy, cardW, cardH, 1.6, 1.6, 'D')
    doc.setFillColor(...MINT_BAND)
    doc.rect(cx + 0.3, cy + 0.3, cardW - 0.6, 3.6, 'F')
    doc.setFontSize(6)
    doc.setTextColor(...MUTED)
    doc.text(label, cx + 2, cy + 3)
    doc.setFontSize(7.5)
    doc.setTextColor(...INK)
    doc.text(fitText(doc, value, cardW - 4, 7.5), cx + 2, cy + 8.6)
  })
  y += cardH * 2 + gap + 4

  // ---- Section divider ----
  const sectionTitle = 'SERVICE DETAILS'
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7)
  doc.setTextColor(...GREEN)
  const titleW = doc.getTextWidth(sectionTitle) + 8
  const midX = pageWidth / 2
  doc.setDrawColor(...CARD_BORDER)
  doc.setLineWidth(0.3)
  doc.line(MARGIN, y, midX - titleW / 2, y)
  doc.line(midX + titleW / 2, y, pageWidth - MARGIN, y)
  doc.text(sectionTitle, midX, y + 1.2, { align: 'center' })
  y += 4

  // ---- Items table ----
  autoTable(doc, {
    head: [['SL', 'TEST / SERVICE', 'DELIVERY', 'AMOUNT']],
    body:
      tests.length > 0
        ? tests.map((t, i) => [
            String(i + 1),
            `${t.TestName || t.TestId || '-'}${isCancelled(t.CancelTast) ? ' (Cancel)' : ''}`,
            formatDelivery(t.DeliveryDate),
            rs(isCancelled(t.CancelTast) ? 0 : t.Rate),
          ])
        : [['', 'No test lines on this case', '', '']],
    startY: y,
    theme: 'grid',
    headStyles: {
      fillColor: [...GREEN],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7,
    },
    styles: {
      fontSize: 7,
      cellPadding: 1.6,
      textColor: [...INK],
      lineColor: [...CARD_BORDER],
      lineWidth: 0.25,
    },
    alternateRowStyles: { fillColor: [247, 251, 250] },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      2: { cellWidth: 30, halign: 'center' },
      3: { cellWidth: 32, halign: 'right', fontStyle: 'bold' },
    },
    foot: [
      [
        { content: 'TEST TOTAL', colSpan: 3, styles: { halign: 'right' } },
        { content: rs(testTotal), styles: { halign: 'right' } },
      ],
    ],
    footStyles: {
      fillColor: [...MINT_TOTAL],
      textColor: [...GREEN],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    margin: { left: MARGIN, right: MARGIN, bottom: 12 },
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let cursor = (doc as any).lastAutoTable?.finalY ?? y + 10
  cursor += 4

  // ---- Bottom: note + summary ----
  const noteW = 104
  const sumX = MARGIN + noteW + 4
  const sumW = pageWidth - MARGIN - sumX

  const noteLines = doc.splitTextToSize(
    receipt.Narration
      ? `Payment Information: ${receipt.Narration}`
      : `Payment Information: Payment received in ${paidVia}. Please retain this receipt for your records. For queries, contact the patient desk.`,
    noteW - 6
  ) as string[]
  const noteH = Math.max(24, 6 + noteLines.length * 3.4)
  doc.setDrawColor(...CARD_BORDER)
  doc.setLineWidth(0.3)
  doc.roundedRect(MARGIN, cursor, noteW, noteH, 1.8, 1.8, 'D')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.5)
  doc.setTextColor(...INK)
  let ny = cursor + 4.5
  noteLines.slice(0, 8).forEach((line) => {
    doc.setFont('helvetica', ny === cursor + 4.5 ? 'bold' : 'normal')
    doc.setTextColor(...(ny === cursor + 4.5 ? INK : MUTED))
    doc.text(line, MARGIN + 3, ny)
    ny += 3.4
  })

  const summary: Array<[string, string, boolean, boolean]> = [
    ['Bill Amount', rs(receipt.BillAmount), false, false],
    ['Case Discount', rs(caseInfo?.DescAmt), false, false],
    [`Previous Advance (${previous.length})`, rs(priorPaid), false, false],
    ['Previous Discount', rs(priorDisc), false, false],
    ['Current Discount', rs(receipt.DiscAmt), false, false],
    [`Paid Now (${paidVia})`, rs(receipt.Amount), true, false],
    ['BALANCE DUE', rs(receipt.Balance), true, true],
  ]
  const rowH = 6
  doc.setFontSize(6.8)
  summary.forEach(([label, value, bold, due], i) => {
    const ry = cursor + i * rowH
    if (due) {
      doc.setFillColor(...GREEN)
      doc.roundedRect(sumX, ry, sumW, rowH, 1.5, 1.5, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFont('helvetica', 'bold')
    } else {
      if (i > 0) {
        doc.setDrawColor(225, 236, 233)
        doc.setLineWidth(0.25)
        doc.line(sumX, ry, sumX + sumW, ry)
      }
      doc.setTextColor(...(bold ? GREEN : INK))
      doc.setFont('helvetica', bold ? 'bold' : 'normal')
    }
    doc.text(label, sumX + 3, ry + 4)
    doc.text(value, sumX + sumW - 3, ry + 4, { align: 'right' })
  })
  doc.setDrawColor(...CARD_BORDER)
  doc.setLineWidth(0.3)
  doc.roundedRect(sumX, cursor, sumW, rowH * summary.length, 1.8, 1.8, 'D')

  // ---- Footer stamp ----
  const pageCount = doc.getNumberOfPages()
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page)
    const pageHeight = doc.internal.pageSize.getHeight()
    doc.setDrawColor(...CARD_BORDER)
    doc.setLineWidth(0.25)
    doc.line(MARGIN, pageHeight - 10, pageWidth - MARGIN, pageHeight - 10)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6)
    doc.setTextColor(...MUTED)
    const now = new Date()
    doc.text(
      `Generated on: ${now.toLocaleString('en-IN')}`,
      MARGIN,
      pageHeight - 6.5
    )
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...INK)
    doc.text(hospitalName, pageWidth - MARGIN, pageHeight - 6.5, { align: 'right' })
  }

  return doc
}
