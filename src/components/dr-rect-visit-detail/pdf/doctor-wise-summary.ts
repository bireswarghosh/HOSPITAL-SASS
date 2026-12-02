import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { drawJsPDFHeader } from '@/components/opd-report/print-header'
import { lastTableY } from './helpers'
import type { DrRectRow } from './types'

/**
 * Ported from pdfGenerators/DoctorWise_AllDoctors_summary.js.
 *
 * Near-identical to user-wise-summary.ts, but kept as its own module because the
 * legacy sources differ in two ways that are preserved here: the x-coordinates of
 * the dashed "Doctor Total" values (95/135/160/185 here vs 5/125/150/175 there),
 * and the absence of any page-number stamping.
 */
export const generateDoctorWiseAllDoctorsSummaryPDF = async (
  data: DrRectRow[],
  fromDate: string,
  toDate: string
): Promise<jsPDF> => {
  const doc = new jsPDF('p', 'mm', 'a4')
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  let currentPage = 1
  const totalPages = 1

  // Get user name from API response
  const getUserName = (visit: DrRectRow) => {
    return visit.UserName || visit.UserId || ''
  }

  const addHeader = async (pageNum: number) => {
    await drawJsPDFHeader(
      doc,
      "DATE WISE DOCTOR WISE VISIT (DOCTORS' DETAIL)",
      `Date: ${fromDate}\nTo: ${toDate}\nPage ${pageNum} of ${totalPages}`,
      'portrait'
    )
  }

  // Group data by doctor
  const groupedByDoctor = data.reduce<Record<string, DrRectRow[]>>((acc, visit) => {
    const doctorName = visit.DoctorName || 'Unknown Doctor'
    if (!acc[doctorName]) {
      acc[doctorName] = []
    }
    acc[doctorName].push(visit)
    return acc
  }, {})

  let grandTotalDoctorCh = 0
  let grandTotalDiscount = 0
  let grandTotalAmount = 0

  await addHeader(currentPage)
  let currentY = lastTableY(doc) + 5

  for (const [doctorName, visits] of Object.entries(groupedByDoctor)) {
    if (currentY > pageHeight - 80) {
      doc.addPage()
      currentPage++
      await addHeader(currentPage)
      currentY = lastTableY(doc) + 5
    }

    // Visit Date
    doc.setFontSize(8)
    doc.setFont('helvetica', 'normal')
    doc.text(`Visit Date : ${fromDate}`, 10, currentY)
    currentY += 5

    // Consultant name
    doc.setFont('helvetica', 'bold')
    doc.text(`Consultant ${doctorName}`, 10, currentY)
    currentY += 5

    const patientData = visits.map((visit) => [
      visit.VNo || '',
      visit.PatientName || '',
      (visit.Rate || 0).toFixed(2),
      (visit.Discount || 0).toFixed(2),
      (visit.TotAmount || 0).toFixed(2),
      getUserName(visit),
    ])

    autoTable(doc, {
      body: patientData,
      startY: currentY,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2, halign: 'center' },
      columnStyles: {
        0: { cellWidth: 30 },
        1: { cellWidth: 50, halign: 'left' },
        2: { cellWidth: 25 },
        3: { cellWidth: 25 },
        4: { cellWidth: 25 },
        5: { cellWidth: 35 },
      },
      margin: { left: 10, right: 10 },
    })

    currentY = lastTableY(doc) + 2

    const doctorTotalCh = visits.reduce((sum, v) => sum + (v.Rate || 0), 0)
    const doctorTotalDiscount = visits.reduce((sum, v) => sum + (v.Discount || 0), 0)
    const doctorTotalAmount = visits.reduce((sum, v) => sum + (v.TotAmount || 0), 0)

    grandTotalDoctorCh += doctorTotalCh
    grandTotalDiscount += doctorTotalDiscount
    grandTotalAmount += doctorTotalAmount

    // Doctor Total with dashed border
    doc.setLineDashPattern([2, 2], 0)
    doc.setDrawColor(0, 0, 0)
    doc.setLineWidth(0.5)
    doc.rect(10, currentY, pageWidth - 20, 8)
    doc.setLineDashPattern([], 0)

    // Doctor Total values inside dashed box
    doc.setFontSize(8)
    doc.setFont('helvetica', 'bold')
    doc.text('Doctor Total :', 95, currentY + 5)
    doc.text(doctorTotalCh.toFixed(2), 135, currentY + 5)
    doc.text(doctorTotalDiscount.toFixed(2), 160, currentY + 5)
    doc.text(doctorTotalAmount.toFixed(2), 185, currentY + 5)

    currentY += 15
  }

  // Day Total
  if (currentY > pageHeight - 60) {
    doc.addPage()
    currentPage++
    await addHeader(currentPage)
    currentY = lastTableY(doc) + 5
  }

  // Day Total
  autoTable(doc, {
    body: [
      [
        {
          content: 'Day Total :',
          colSpan: 2,
          styles: { fontStyle: 'bold', halign: 'right', fillColor: [255, 255, 255] },
        },
        {
          content: grandTotalDoctorCh.toFixed(2),
          styles: { fontStyle: 'bold', halign: 'center', fillColor: [255, 255, 255] },
        },
        {
          content: grandTotalDiscount.toFixed(2),
          styles: { fontStyle: 'bold', halign: 'center', fillColor: [255, 255, 255] },
        },
        {
          content: grandTotalAmount.toFixed(2),
          styles: { fontStyle: 'bold', halign: 'center', fillColor: [255, 255, 255] },
        },
        '',
      ],
    ],
    startY: currentY,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 4, lineColor: [0, 0, 0], lineWidth: 0.5 },
    columnStyles: {
      0: { cellWidth: 30 },
      1: { cellWidth: 50 },
      2: { cellWidth: 25 },
      3: { cellWidth: 25 },
      4: { cellWidth: 25 },
      5: { cellWidth: 35 },
    },
    margin: { left: 10, right: 10 },
  })

  currentY = lastTableY(doc) + 2

  // Grand Total
  autoTable(doc, {
    body: [
      [
        {
          content: 'Grand Total :',
          colSpan: 2,
          styles: { fontStyle: 'bold', halign: 'right', fillColor: [255, 255, 255] },
        },
        {
          content: grandTotalDoctorCh.toFixed(2),
          styles: { fontStyle: 'bold', halign: 'center', fillColor: [255, 255, 255] },
        },
        {
          content: grandTotalDiscount.toFixed(2),
          styles: { fontStyle: 'bold', halign: 'center', fillColor: [255, 255, 255] },
        },
        {
          content: grandTotalAmount.toFixed(2),
          styles: { fontStyle: 'bold', halign: 'center', fillColor: [255, 255, 255] },
        },
        '',
      ],
    ],
    startY: currentY,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2, lineColor: [255, 0, 0], lineWidth: 1 },
    columnStyles: {
      0: { cellWidth: 30 },
      1: { cellWidth: 50 },
      2: { cellWidth: 25 },
      3: { cellWidth: 25 },
      4: { cellWidth: 25 },
      5: { cellWidth: 35 },
    },
    margin: { left: 10, right: 10 },
  })

  // Print Date & Time
  const now = new Date()
  const printDate = now.toLocaleDateString('en-GB')
  const printTime = now.toLocaleTimeString('en-GB', { hour12: false })

  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(0, 0, 0)
  doc.text(`Print Date & Time : ${printDate} ${printTime}`, 10, pageHeight - 10)

  return doc
}
