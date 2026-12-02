import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { drawJsPDFHeader } from '@/components/opd-report/print-header'
import { lastTableY } from './helpers'
import type { DrRectRow } from './types'

/** `RegNo` is not a column on patientvisit/patientregistration; the legacy code
 *  reads it purely as a fallback. Kept as a local cast so the shared row type
 *  stays an exact mirror of the API response. */
type LegacyRegNo = { RegNo?: string | null }
const regNoOf = (visit: DrRectRow): string =>
  visit.RegistrationNo || (visit as unknown as LegacyRegNo).RegNo || `S-${visit.VNo}/23-24`

/**
 * Ported from pdfGenerators/UserWise_AllDoctors_registrationNoWise.js.
 *
 * Faithful port, with one structural note: the legacy file's first pass builds a
 * `visitData` array that is never rendered - only its accumulation of the grand
 * totals matters. That pass is kept as a plain `forEach` so the totals are
 * identical without carrying a dead array.
 */
export const generateUserWiseAllDoctorsRegistrationNoWisePDF = async (
  data: DrRectRow[],
  fromDate: string,
  toDate: string
): Promise<jsPDF> => {
  const doc = new jsPDF('p', 'mm', 'a4')
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const currentPage = 1
  let totalPages = 1

  const formatValue = (value: number) => {
    return value === 0 ? '' : value.toFixed(2)
  }

  const getUserName = (visit: DrRectRow) => {
    return visit.UserName || visit.UserId || ''
  }

  const addHeader = async (pageNum: number) => {
    await drawJsPDFHeader(
      doc,
      'DATE WISE VISIT TYPE WISE DETAIL',
      `Date: ${fromDate}\nTo: ${toDate}\nPage ${pageNum} of ${totalPages}`,
      'portrait'
    )
  }

  let grandTotalDoctorCh = 0
  let grandTotalScCharge = 0
  let grandTotalRate = 0
  let grandTotalAdvAmt = 0
  let grandTotalDiscount = 0
  let grandTotalAmount = 0

  await addHeader(currentPage)
  let currentY = lastTableY(doc) + 5

  // Grand-total accumulation pass (the legacy `visitData` map is never rendered).
  data.forEach((visit) => {
    grandTotalDoctorCh += visit.Rate || 0
    grandTotalScCharge += visit.ServiceCh || 0
    grandTotalRate += (visit.Rate || 0) + (visit.ServiceCh || 0)
    grandTotalAdvAmt += visit.AdvAmt || 0
    grandTotalDiscount += visit.Discount || 0
    grandTotalAmount += visit.TotAmount || 0
  })

  // Add registration number headers and visit details
  for (const visit of data) {
    const regNo = regNoOf(visit)
    const doctorCh = visit.Rate || 0
    const scCharge = visit.ServiceCh || 0
    const rate = doctorCh + (scCharge || 0)
    const advAmt = visit.AdvAmt || 0
    const discount = visit.Discount || 0
    const amount = visit.TotAmount || 0

    // Registration number header
    autoTable(doc, {
      body: [
        [
          {
            content: `Regn No : ${regNo}`,
            colSpan: 10,
            styles: { fontStyle: 'bold', halign: 'left', fillColor: [240, 240, 240] },
          },
        ],
      ],
      startY: currentY,
      theme: 'grid',
      styles: { fontSize: 7, cellPadding: 1 },
      columnStyles: {
        0: { cellWidth: 15 },
        1: { cellWidth: 40 },
        2: { cellWidth: 35 },
        3: { cellWidth: 15 },
        4: { cellWidth: 15 },
        5: { cellWidth: 15 },
        6: { cellWidth: 15 },
        7: { cellWidth: 15 },
        8: { cellWidth: 15 },
        9: { cellWidth: 15 },
      },
      margin: { left: 5, right: 5 },
    })

    currentY = lastTableY(doc)

    // Visit details row
    autoTable(doc, {
      body: [
        [
          visit.VNo || '',
          visit.PatientName || '',
          visit.DoctorName || '',
          formatValue(doctorCh),
          formatValue(scCharge),
          formatValue(rate),
          formatValue(advAmt),
          formatValue(discount),
          formatValue(amount),
          getUserName(visit),
        ],
      ],
      startY: currentY,
      theme: 'grid',
      styles: { fontSize: 7, cellPadding: 1, halign: 'center' },
      columnStyles: {
        0: { cellWidth: 15 },
        1: { cellWidth: 30, halign: 'left' },
        2: { cellWidth: 30, halign: 'left' },
        3: { cellWidth: 18 },
        4: { cellWidth: 18 },
        5: { cellWidth: 18 },
        6: { cellWidth: 18 },
        7: { cellWidth: 18 },
        8: { cellWidth: 18 },
        9: { cellWidth: 17 },
      },
      margin: { left: 5, right: 5 },
    })

    currentY = lastTableY(doc) + 1
  }

  // Grand Total
  autoTable(doc, {
    body: [
      [
        {
          content: 'Grand Total :',
          colSpan: 3,
          styles: { fontStyle: 'bold', halign: 'right', fillColor: [255, 255, 255] },
        },
        {
          content: formatValue(grandTotalDoctorCh),
          styles: { fontStyle: 'bold', halign: 'center', fillColor: [255, 255, 255] },
        },
        {
          content: formatValue(grandTotalScCharge),
          styles: { fontStyle: 'bold', halign: 'center', fillColor: [255, 255, 255] },
        },
        {
          content: formatValue(grandTotalRate),
          styles: { fontStyle: 'bold', halign: 'center', fillColor: [255, 255, 255] },
        },
        {
          content: formatValue(grandTotalAdvAmt),
          styles: { fontStyle: 'bold', halign: 'center', fillColor: [255, 255, 255] },
        },
        {
          content: formatValue(grandTotalDiscount),
          styles: { fontStyle: 'bold', halign: 'center', fillColor: [255, 255, 255] },
        },
        {
          content: formatValue(grandTotalAmount),
          styles: { fontStyle: 'bold', halign: 'center', fillColor: [255, 255, 255] },
        },
        '',
      ],
    ],
    startY: currentY,
    theme: 'grid',
    styles: { fontSize: 7, cellPadding: 1, lineColor: [255, 0, 0], lineWidth: 1 },
    columnStyles: {
      0: { cellWidth: 15 },
      1: { cellWidth: 30, halign: 'left' },
      2: { cellWidth: 30, halign: 'left' },
      3: { cellWidth: 18 },
      4: { cellWidth: 18 },
      5: { cellWidth: 18 },
      6: { cellWidth: 18 },
      7: { cellWidth: 18 },
      8: { cellWidth: 18 },
      9: { cellWidth: 17 },
    },
    margin: { left: 5, right: 5 },
  })

  // Print Date & Time
  const now = new Date()
  const printDate = now.toLocaleDateString('en-GB')
  const printTime = now.toLocaleTimeString('en-GB', { hour12: false })

  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(0, 0, 0)
  doc.text(`Print Date & Time : ${printDate} ${printTime}`, 10, pageHeight - 10)

  // Update page numbers
  totalPages = currentPage
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    doc.setFontSize(9)
    doc.setTextColor(0, 0, 0)
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 30, 40)
  }

  return doc
}
