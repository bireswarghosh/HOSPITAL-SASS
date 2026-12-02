/**
 * Server-side OT billing invoice PDF, used by the WhatsApp route.
 *
 * Mirrors the client-side layout in `src/components/ot-billing/ot-bill-pdf.ts`
 * (which is the port of the legacy `generateOTBillPDF`) but runs on the server,
 * where there is no canvas to embed the hospital logo from. It uses pdf-lib with
 * the standard 14 fonts, which are WinAnsi encoded, so every string is pushed
 * through `ascii()` first and the rupee sign is written as "Rs.".
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type RGB } from 'pdf-lib'
import type { OtBillPdfData, OtBillPdfDetail, OtBillPdfLookups } from '@/components/ot-billing/ot-bill-pdf'

const A4_W = 595.28
const A4_H = 841.89
const MARGIN = 42
const CONTENT_W = A4_W - MARGIN * 2
const PAGE_BOTTOM = MARGIN + 26

const HEAD_BG = rgb(0.17, 0.24, 0.31)
const HEAD_FG = rgb(1, 1, 1)
const INK = rgb(0.06, 0.09, 0.16)
const MUTED = rgb(0.42, 0.47, 0.55)
const ZEBRA = rgb(0.975, 0.982, 0.99)
const BOX_BG = rgb(0.9, 0.9, 0.9)
const ACCENT = rgb(0.02, 0.6, 0.73)

/** Strip anything WinAnsi cannot encode so pdf-lib does not throw on save. */
function ascii(value: unknown): string {
  return String(value ?? '')
    .replace(/\u20B9/g, 'Rs.')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

const money = (n: unknown) => Number(n ?? 0).toFixed(2)
const dash = (v: unknown) => {
  const s = String(v ?? '').trim()
  return s && s !== '-' ? s : '-'
}

type Column = { head: string; width: number; align: 'left' | 'center' | 'right' }

type Cell = { text: string; align: Column['align'] }

export async function buildOtBillPdfBytes(
  data: OtBillPdfData,
  items: OtBillPdfDetail[],
  lookups: OtBillPdfLookups,
  hospitalName: string
): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const helv = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)

  doc.addPage([A4_W, A4_H])
  let y = A4_H - MARGIN

  const newPage = () => {
    doc.addPage([A4_W, A4_H])
    y = A4_H - MARGIN
  }
  const need = (h: number) => {
    if (y - h < PAGE_BOTTOM) newPage()
  }
  const text = (s: string, x: number, yy: number, size: number, font: PDFFont, color: RGB) => {
    doc.getPage(doc.getPageCount() - 1).drawText(ascii(s), { x, y: yy, size, font, color })
  }
  const rightText = (s: string, size: number, font: PDFFont, color: RGB, yy: number) => {
    const w = font.widthOfTextAtSize(ascii(s), size)
    text(s, A4_W - MARGIN - w, yy, size, font, color)
  }
  const centreText = (s: string, yy: number, size: number, font: PDFFont, color: RGB) => {
    const w = font.widthOfTextAtSize(ascii(s), size)
    text(s, (A4_W - w) / 2, yy, size, font, color)
  }
  const rule = (yy: number, thickness = 0.8) => {
    doc.getPage(doc.getPageCount() - 1).drawLine({
      start: { x: MARGIN, y: yy },
      end: { x: A4_W - MARGIN, y: yy },
      thickness,
    })
  }

  /* ---------------- masthead ---------------- */
  text(hospitalName, MARGIN, y, 15, bold, INK)
  y -= 15
  if (hospitalName.toUpperCase().includes('LORDS')) {
    text('(A Unit of MJJ Enterprises Pvt. Ltd.)', MARGIN, y, 8.5, bold, MUTED)
    y -= 13
  }
  text('13/3, Circular 2nd Bye Lane, Kona Expressway, Shibpur, Howrah - 711 102, W.B.', MARGIN, y, 8.5, helv, MUTED)
  y -= 12
  text('Phone: 8272904444 | Helpline: 7003378414 | Email: patientdesk@lordshealthcare.org', MARGIN, y, 8.5, helv, MUTED)
  y -= 14
  rule(y)
  y -= 22
  centreText('OT BILLING', y, 14, bold, ACCENT)
  y -= 8
  rule(y, 0.5)
  y -= 20

  /* ---------------- identity block ---------------- */
  const identity: [string, string][] = [
    ['OT Bill No:', dash(data.OtBillNo || data.OtBillId)],
    ['Bill Date:', String(data.BillDate ?? '-').slice(0, 10)],
    ['Admission No:', dash(data.AdmitionId)],
    ['Patient Name:', dash(data.PatientName)],
  ]
  const colW = CONTENT_W / 2
  identity.forEach(([k, v], i) => {
    const x = MARGIN + (i % 2) * colW
    const yy = y - Math.floor(i / 2) * 16
    text(k, x, yy, 9.5, bold, MUTED)
    text(v, x + 78, yy, 9.5, helv, INK)
  })
  y -= 48

  /* ---------------- table helper ---------------- */
  const drawTable = (columns: Column[], rows: Cell[][]) => {
    need(30)
    const height = 18
    doc.getPage(doc.getPageCount() - 1).drawRectangle({
      x: MARGIN,
      y: y - height,
      width: CONTENT_W,
      height,
      color: HEAD_BG,
    })
    let hx = MARGIN
    for (const col of columns) {
      const label = ascii(col.head)
      const w = bold.widthOfTextAtSize(label, 8.5)
      const x =
        col.align === 'right'
          ? hx + col.width - w - 6
          : col.align === 'center'
            ? hx + (col.width - w) / 2
            : hx + 6
      text(label, x, y - 13, 8.5, bold, HEAD_FG)
      hx += col.width
    }
    y -= height

    rows.forEach((row, index) => {
      const rowH = 17
      if (y - rowH < PAGE_BOTTOM) {
        newPage()
        doc.getPage(doc.getPageCount() - 1).drawRectangle({
          x: MARGIN,
          y: y - height,
          width: CONTENT_W,
          height,
          color: HEAD_BG,
        })
        let hx2 = MARGIN
        for (const col of columns) {
          const label = ascii(col.head)
          const w = bold.widthOfTextAtSize(label, 8.5)
          const x =
            col.align === 'right'
              ? hx2 + col.width - w - 6
              : col.align === 'center'
                ? hx2 + (col.width - w) / 2
                : hx2 + 6
          text(label, x, y - 13, 8.5, bold, HEAD_FG)
          hx2 += col.width
        }
        y -= height
      }
      if (index % 2 === 1) {
        doc.getPage(doc.getPageCount() - 1).drawRectangle({
          x: MARGIN,
          y: y - rowH,
          width: CONTENT_W,
          height: rowH,
          color: ZEBRA,
        })
      }
      let cx = MARGIN
      row.forEach((cell, ci) => {
        const col = columns[ci]
        const value = ascii(cell.text)
        const w = helv.widthOfTextAtSize(value, 8.5)
        const x =
          cell.align === 'right'
            ? cx + col.width - w - 6
            : cell.align === 'center'
              ? cx + (col.width - w) / 2
              : cx + 6
        text(value, x, y - 12, 8.5, helv, INK)
        cx += col.width
      })
      y -= rowH
      rule(y + 4, 0.4)
    })
    y -= 12
  }

  /* ---------------- doctors ---------------- */
  text('Doctors', MARGIN, y, 11, bold, INK)
  y -= 16
  drawTable(
    [
      { head: 'Role', width: CONTENT_W * 0.3, align: 'left' },
      { head: 'Doctor Name', width: CONTENT_W * 0.4, align: 'left' },
      { head: 'Type', width: CONTENT_W * 0.13, align: 'left' },
      { head: 'Amount (Rs.)', width: CONTENT_W * 0.17, align: 'right' },
    ],
    [
      [
        { text: 'Anesthesia Doctor', align: 'left' },
        { text: lookups.doctorName(data.AnesthesiaDocId), align: 'left' },
        { text: dash(data.anttype), align: 'left' },
        { text: money(data.AnesthesiaAmt), align: 'right' },
      ],
      [
        { text: 'Surgeon Doctor', align: 'left' },
        { text: lookups.doctorName(data.SergonDocId), align: 'left' },
        { text: '-', align: 'left' },
        { text: money(data.SergonDocAmt), align: 'right' },
      ],
      [
        { text: 'Under Care Doctor', align: 'left' },
        { text: lookups.doctorName(data.OthersDocId), align: 'left' },
        { text: '-', align: 'left' },
        { text: money(data.OthersDocAmt), align: 'right' },
      ],
    ]
  )

  /* ---------------- OT charge ---------------- */
  text('OT Charge', MARGIN, y, 11, bold, INK)
  y -= 16
  drawTable(
    [
      { head: 'OT Name', width: CONTENT_W * 0.32, align: 'left' },
      { head: 'OT Type', width: CONTENT_W * 0.26, align: 'left' },
      { head: 'OT Hour', width: CONTENT_W * 0.12, align: 'center' },
      { head: 'OT Minute', width: CONTENT_W * 0.13, align: 'center' },
      { head: 'Amount (Rs.)', width: CONTENT_W * 0.17, align: 'right' },
    ],
    [
      [
        { text: lookups.otMasterName(data.OTId), align: 'left' },
        { text: dash(data.OTType), align: 'left' },
        { text: String(data.OTHr ?? 0), align: 'center' },
        { text: String(data.OTMinit ?? 0), align: 'center' },
        { text: money(data.OTAmt), align: 'right' },
      ],
    ]
  )

  /* ---------------- charge items ---------------- */
  if (items.length > 0) {
    text('Charge Items', MARGIN, y, 11, bold, INK)
    y -= 16
    drawTable(
      [
        { head: '#', width: CONTENT_W * 0.07, align: 'center' },
        { head: 'Item', width: CONTENT_W * 0.36, align: 'left' },
        { head: 'Unit', width: CONTENT_W * 0.15, align: 'left' },
        { head: 'Rate (Rs.)', width: CONTENT_W * 0.15, align: 'right' },
        { head: 'Qty', width: CONTENT_W * 0.1, align: 'center' },
        { head: 'Amount (Rs.)', width: CONTENT_W * 0.17, align: 'right' },
      ],
      items.map((item, index) => [
        { text: String(index + 1), align: 'center' as const },
        { text: dash(item.OtItemName ?? item.OtItem), align: 'left' as const },
        { text: dash(item.Unit), align: 'left' as const },
        { text: money(item.Rate), align: 'right' as const },
        { text: String(item.Qty ?? 1), align: 'center' as const },
        { text: money(item.Amount), align: 'right' as const },
      ])
    )
  }

  /* ---------------- totals ---------------- */
  need(60)
  rule(y + 6)
  y -= 12
  if (Number(data.ServiceCharge)) {
    text('Service Charge:', MARGIN, y, 9.5, bold, MUTED)
    rightText(`Rs. ${money(data.ServiceCharge)}`, 9.5, helv, INK, y)
    y -= 16
  }
  doc.getPage(doc.getPageCount() - 1).drawRectangle({
    x: A4_W - MARGIN - 240,
    y: y - 12,
    width: 240,
    height: 30,
    color: BOX_BG,
    borderColor: INK,
    borderWidth: 0.8,
  })
  text('Total Amount:', A4_W - MARGIN - 230, y + 6, 12, bold, INK)
  rightText(`Rs. ${money(data.TotalAmt)}`, 12, bold, INK, y + 6)

  /* ---------------- footer ---------------- */
  centreText('This is a computer generated bill.', PAGE_BOTTOM + 6, 8, helv, MUTED)

  return doc.save()
}
