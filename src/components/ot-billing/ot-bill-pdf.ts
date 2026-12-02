import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { loadLogoDataUrl, type HospitalPrintSettings } from '@/components/opd-report/print-header'

/**
 * OT billing invoice PDF, ported from the legacy `generateOTBillPDF` in
 * `templates/OTBillingIpd.jsx`: logo + hospital letterhead, the "OT BILLING"
 * title rule, the bill/admission identity block, then the Doctors, OT Charge and
 * Charge Items tables, a service-charge line and the boxed grand total.
 *
 * Client-side only (it embeds the logo through a canvas). The WhatsApp route
 * builds its own server-side copy via `src/lib/ot-bill-pdf.ts`.
 */

export type OtBillPdfDetail = {
  OtItemId?: number | null
  OtItem?: string | null
  OtItemName?: string | null
  Unit?: string | null
  Rate?: number | null
  Qty?: number | null
  Amount?: number | null
  Package?: string | null
}

export type OtBillPdfData = {
  OtBillId?: string | null
  OtBillNo?: string | null
  BillDate?: string | null
  AdmitionId?: string | null
  PatientName?: string | null
  anttype?: string | null
  AnesthesiaDocId?: number | null
  AnesthesiaAmt?: number | null
  SergonDocId?: number | null
  SergonDocAmt?: number | null
  OthersDocId?: number | null
  OthersDocAmt?: number | null
  OTId?: number | null
  OTType?: string | null
  OTAmt?: number | null
  OTHr?: number | null
  OTMinit?: number | null
  Remarks?: string | null
  ServiceCharge?: number | null
  TotalAmt?: number | null
}

export type OtBillPdfLookups = {
  doctorName: (id: number | null | undefined) => string
  otMasterName: (id: number | null | undefined) => string
}

const MARGIN = 15
const money = (n: unknown) => Number(n ?? 0).toFixed(2)
const dash = (v: unknown) => {
  const s = String(v ?? '').trim()
  return s && s !== '-' ? s : '-'
}

export async function buildOtBillPdf(
  data: OtBillPdfData,
  items: OtBillPdfDetail[],
  lookups: OtBillPdfLookups,
  settings: HospitalPrintSettings = {},
  printedBy = 'Admin'
): Promise<jsPDF> {
  const doc = new jsPDF('p', 'mm', 'a4')
  const pageWidth = doc.internal.pageSize.getWidth()

  const printCentered = (
    text: string,
    y: number,
    fontSize: number,
    fontStyle: 'normal' | 'bold' = 'normal',
    maxW = 120
  ) => {
    doc.setFontSize(fontSize)
    doc.setFont('helvetica', fontStyle)
    const lines = doc.splitTextToSize(String(text ?? '').trim(), maxW) as string[]
    let currentY = y
    for (const line of lines) {
      doc.text(line, pageWidth / 2, currentY, { align: 'center' })
      currentY += fontSize * 0.45
    }
    return currentY
  }

  /* ---------------- letterhead ---------------- */
  const logoDataUrl = await loadLogoDataUrl(settings.logoUrl)
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', MARGIN, 10, 22, 22)
    } catch {
      // A missing logo must never break the invoice
    }
  }

  const hospitalName = settings.hospitalName || 'LORDS HEALTH CARE (NURSING HOME)'
  const address =
    settings.address ||
    '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.'
  const phone = settings.phone || '8272904444 | HELPLINE-7003378414 | Toll Free No:-1800-309-0895'

  let y = 12
  y = printCentered(hospitalName, y, 13, 'bold')
  y += 1.5
  if (hospitalName.toUpperCase().includes('LORDS')) {
    y = printCentered('(A Unit of MJJ Enterprises Pvt. Ltd.)', y, 8, 'bold')
    y += 1.5
  }
  for (const line of address.split('\n')) {
    if (!line.trim()) continue
    y = printCentered(line.trim(), y, 8)
    y += 1.5
  }
  /*
   * The E-mail line that used to sit here was removed at the user's request.
   *
   * It was also breaking the layout: the letterhead is drawn from a running `y`,
   * but the divider below is a hardcoded `dividerY = 38`. With E-mail in place
   * the running `y` had reached ~41.75mm, so the Phone line was being drawn
   * *underneath* the divider rule and crowded against "OT BILLING". Dropping
   * E-mail puts Phone back at ~34.65mm, above the rule, with the `y += 1.5`
   * from the last address line still providing the gap.
   */
  printCentered(`Phone: ${phone}`, y, 8)

  const dividerY = 38
  /*
   * Both rules bracketing the "OT BILLING" title are 0.3mm. The upper one used
   * to be 0.5mm, which is ~1.7x the stroke of the rule sitting directly beneath
   * the title - the pair read as a mistake rather than a deliberate frame.
   * 0.3mm is kept in a named constant so the two calls cannot drift apart again.
   */
  const titleRuleWidth = 0.3
  doc.setLineWidth(titleRuleWidth)
  doc.line(MARGIN, dividerY, pageWidth - MARGIN, dividerY)
  doc.setFontSize(13)
  doc.setFont('helvetica', 'bold')
  doc.text('OT BILLING', pageWidth / 2, dividerY + 6, { align: 'center' })
  doc.setLineWidth(titleRuleWidth)
  doc.line(MARGIN, dividerY + 9, pageWidth - MARGIN, dividerY + 9)

  /* ---------------- identity block ---------------- */
  y = dividerY + 16
  doc.setFontSize(10)
  const label = (text: string, x: number, at: number) => {
    doc.setFont('helvetica', 'bold')
    doc.text(text, x, at)
  }
  const value = (text: string, x: number, at: number) => {
    doc.setFont('helvetica', 'normal')
    doc.text(text, x, at)
  }

  label('OT Bill No:', MARGIN, y)
  value(dash(data.OtBillNo || data.OtBillId), MARGIN + 28, y)
  label('Bill Date:', 105, y)
  value(String(data.BillDate ?? '-').slice(0, 10), 129, y)
  y += 6
  label('Admission No:', MARGIN, y)
  value(dash(data.AdmitionId), MARGIN + 34, y)
  label('Patient Name:', 105, y)
  value(dash(data.PatientName), 137, y)

  /* ---------------- doctors ---------------- */
  y += 12
  doc.setFontSize(11)
  doc.setFont('helvetica', 'bold')
  doc.text('Doctors', MARGIN, y)
  y += 2

  autoTable(doc, {
    startY: y,
    head: [['Role', 'Doctor Name', 'Type', 'Amount (Rs.)']],
    body: [
      [
        'Anesthesia Doctor',
        lookups.doctorName(data.AnesthesiaDocId),
        dash(data.anttype),
        money(data.AnesthesiaAmt),
      ],
      ['Surgeon Doctor', lookups.doctorName(data.SergonDocId), '-', money(data.SergonDocAmt)],
      ['Under Care Doctor', lookups.doctorName(data.OthersDocId), '-', money(data.OthersDocAmt)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [44, 62, 80], fontSize: 9, halign: 'center' },
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: { 3: { halign: 'right' } },
    margin: { left: MARGIN, right: MARGIN },
  })
  y = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y
  y += 8

  /* ---------------- OT charge ---------------- */
  doc.setFontSize(11)
  doc.setFont('helvetica', 'bold')
  doc.text('OT Charge', MARGIN, y)
  y += 2

  autoTable(doc, {
    startY: y,
    head: [['OT Name', 'OT Type', 'OT Hour', 'OT Minute', 'Amount (Rs.)']],
    body: [
      [
        lookups.otMasterName(data.OTId),
        dash(data.OTType),
        String(data.OTHr ?? 0),
        String(data.OTMinit ?? 0),
        money(data.OTAmt),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [44, 62, 80], fontSize: 9, halign: 'center' },
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: {
      2: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'right' },
    },
    margin: { left: MARGIN, right: MARGIN },
  })
  y = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y
  y += 8

  /* ---------------- charge items ---------------- */
  if (items.length > 0) {
    doc.setFontSize(11)
    doc.setFont('helvetica', 'bold')
    doc.text('Charge Items', MARGIN, y)
    y += 2

    autoTable(doc, {
      startY: y,
      head: [['#', 'Item', 'Unit', 'Rate (Rs.)', 'Qty', 'Amount (Rs.)']],
      body: items.map((item, index) => [
        String(index + 1),
        dash(item.OtItemName ?? item.OtItem),
        dash(item.Unit),
        money(item.Rate),
        String(item.Qty ?? 1),
        money(item.Amount),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [44, 62, 80], fontSize: 9, halign: 'center' },
      styles: { fontSize: 9, cellPadding: 3 },
      columnStyles: {
        0: { halign: 'center' },
        3: { halign: 'right' },
        4: { halign: 'center' },
        5: { halign: 'right' },
      },
      margin: { left: MARGIN, right: MARGIN },
    })
    y = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y
    y += 8
  }

  /* ---------------- totals ---------------- */
  doc.setLineWidth(0.5)
  doc.line(MARGIN, y, pageWidth - MARGIN, y)
  y += 8

  doc.setFontSize(10)
  if (Number(data.ServiceCharge)) {
    label('Service Charge:', pageWidth - 85, y)
    value(`Rs. ${money(data.ServiceCharge)}`, pageWidth - MARGIN, y)
    y += 8
  }

  /*
   * The total box runs from `totalBoxLeft` to `pageWidth - MARGIN` (95mm wide).
   * "Total Amount:" is inset 5mm from the left edge, so the amount is inset 5mm
   * from the right to match. It used to be right-aligned on `pageWidth - MARGIN`,
   * which *is* the box's right border - the number was drawn flush against the
   * frame with zero padding. Positions are derived from `totalBoxLeft` rather
   * than hardcoded, so the padding stays symmetric if the box is ever moved.
   */
  const totalBoxLeft = pageWidth - 110
  const totalBoxWidth = 95
  const totalBoxPad = 5
  doc.setFillColor(230, 230, 230)
  doc.rect(totalBoxLeft, y - 5, totalBoxWidth, 14, 'F')
  doc.setDrawColor(0)
  doc.rect(totalBoxLeft, y - 5, totalBoxWidth, 14, 'S')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('Total Amount:', totalBoxLeft + totalBoxPad, y + 3)
  doc.text(`Rs. ${money(data.TotalAmt)}`, totalBoxLeft + totalBoxWidth - totalBoxPad, y + 3, {
    align: 'right',
  })

  /* ---------------- footer ---------------- */
  y += 30
  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.text('This is a computer generated bill.', pageWidth / 2, y, { align: 'center' })
  y += 5
  doc.text(
    `Printed By: ${printedBy}   |   Print Date & Time: ${new Date().toLocaleString('en-IN', { hour12: true })}`,
    pageWidth / 2,
    y,
    { align: 'center' }
  )

  return doc
}
