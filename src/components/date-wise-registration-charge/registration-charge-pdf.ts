import { jsPDF } from 'jspdf'
import autoTable, { type StylesProps } from 'jspdf-autotable'
import { drawJsPDFHeader, type HospitalPrintSettings } from '@/components/opd-report/print-header'

export type RegistrationChargeRow = {
  VNo?: string | null
  RegistrationNo?: string | null
  PatientName?: string | null
  VisitTypeName?: string | null
  RegistrationDate?: string | null
  RegCh?: number | null
  UserId?: number | null
  UserName?: string | null
}

const COL_WIDTHS: StylesProps['columnStyles'] = {
  0: { cellWidth: 40 },
  1: { cellWidth: 60 },
  2: { cellWidth: 30 },
  3: { cellWidth: 30 },
  4: { cellWidth: 30 },
}
const MARGIN = { left: 10, right: 10 }

function lastTableY(doc: jsPDF) {
  return (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 0
}

/**
 * Groups the registration-date header text. Legacy used the raw `RegistrationDate`
 * value as an object key, which printed as `Tue Sep 23 2026 00:00:00 GMT...`.
 */
function groupDateLabel(value: unknown, fallback: string): string {
  if (!value) return fallback
  const d = new Date(String(value))
  if (Number.isNaN(d.getTime())) return String(value)
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  return `${day}/${month}/${d.getFullYear()}`
}

function entryBy(visit: RegistrationChargeRow): string {
  return String(visit.UserName || visit.UserId || '')
}

export async function generateRegistrationChargePDF(
  data: RegistrationChargeRow[],
  fromDate: string,
  toDate: string,
  settings: HospitalPrintSettings = {}
): Promise<jsPDF> {
  const doc = new jsPDF('p', 'mm', 'a4')
  const pageHeight = doc.internal.pageSize.getHeight()

  const title = 'DATE WISE REGISTRATION CHARGE REGISTER'
  const metaText = `Date: ${fromDate} to ${toDate}`
  const headerEndY = await drawJsPDFHeader(doc, title, metaText, 'portrait', settings)

  autoTable(doc, {
    head: [['Registration No', 'Patient Name', 'VisitId', 'Amount', 'Entry By']],
    body: [],
    startY: headerEndY,
    theme: 'grid',
    headStyles: {
      fillColor: [220, 220, 220],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      fontSize: 9,
      halign: 'center',
    },
    styles: { fontSize: 9, cellPadding: 2 },
    columnStyles: COL_WIDTHS,
    margin: MARGIN,
  })

  let currentY = lastTableY(doc) + 5

  // Group by visit type, then by registration date
  const groupedData = data.reduce<Record<string, Record<string, RegistrationChargeRow[]>>>(
    (acc, visit) => {
      const visitType = visit.VisitTypeName || 'UNKNOWN'
      const regDate = groupDateLabel(visit.RegistrationDate, fromDate)
      if (!acc[visitType]) acc[visitType] = {}
      if (!acc[visitType][regDate]) acc[visitType][regDate] = []
      acc[visitType][regDate].push(visit)
      return acc
    },
    {}
  )

  let grandTotal = 0

  for (const [visitType, dateGroups] of Object.entries(groupedData)) {
    doc.setFontSize(9)
    doc.setFont('helvetica', 'bold')
    doc.text(`Visit Type : ${visitType}`, 10, currentY)
    currentY += 5

    for (const [regDate, visits] of Object.entries(dateGroups)) {
      doc.setFont('helvetica', 'normal')
      doc.text(`Registration Date : ${regDate}`, 10, currentY)
      currentY += 5

      const visitData = visits.map((visit) => {
        const amount = Number(visit.RegCh || 0)
        grandTotal += amount
        return [
          visit.RegistrationNo || '',
          visit.PatientName || '',
          visit.VNo || '',
          amount.toFixed(2),
          entryBy(visit),
        ]
      })

      autoTable(doc, {
        body: visitData,
        startY: currentY,
        theme: 'grid',
        styles: { fontSize: 9, cellPadding: 2, halign: 'center' },
        columnStyles: {
          ...COL_WIDTHS,
          1: { cellWidth: 60, halign: 'left' },
        },
        margin: MARGIN,
      })
      currentY = lastTableY(doc) + 2

      // DAYWISE sub total
      const dayTotal = visits.reduce((sum, v) => sum + Number(v.RegCh || 0), 0)
      autoTable(doc, {
        body: [
          [
            { content: 'DAYWISE Sub Total :', colSpan: 3, styles: { fontStyle: 'bold', halign: 'right' } },
            { content: dayTotal.toFixed(2), styles: { fontStyle: 'bold', halign: 'center' } },
            '',
          ],
        ],
        startY: currentY,
        theme: 'grid',
        styles: { fontSize: 9, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.5 },
        columnStyles: COL_WIDTHS,
        margin: MARGIN,
      })
      currentY = lastTableY(doc) + 5
    }

    // Visit type sub total
    const visitTypeTotal = Object.values(dateGroups)
      .flat()
      .reduce((sum, v) => sum + Number(v.RegCh || 0), 0)
    autoTable(doc, {
      body: [
        [
          {
            content: 'Visit Type Sub Total :',
            colSpan: 3,
            styles: { fontStyle: 'bold', halign: 'right', fillColor: [240, 240, 240] },
          },
          {
            content: visitTypeTotal.toFixed(2),
            styles: { fontStyle: 'bold', halign: 'center', fillColor: [240, 240, 240] },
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

  autoTable(doc, {
    body: [
      [
        {
          content: 'Grand Total :',
          colSpan: 3,
          styles: { fontStyle: 'bold', halign: 'right', fillColor: [255, 255, 255] },
        },
        { content: grandTotal.toFixed(2), styles: { fontStyle: 'bold', halign: 'center' } },
        '',
      ],
    ],
    startY: currentY,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2, lineColor: [255, 0, 0], lineWidth: 1 },
    columnStyles: COL_WIDTHS,
    margin: MARGIN,
  })

  const now = new Date()
  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(0, 0, 0)
  doc.text(
    `Print Date & Time : ${now.toLocaleDateString('en-GB')} ${now.toLocaleTimeString('en-GB', {
      hour12: false,
    })}`,
    10,
    pageHeight - 10
  )

  return doc
}
