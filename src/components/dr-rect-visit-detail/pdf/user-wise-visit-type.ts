import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { drawJsPDFHeader } from '@/components/opd-report/print-header'
import { lastTableY } from './helpers'
import type { DrRectRow } from './types'

export const generateUserWiseAllDoctorsVisitTypeWisePDF = async (
  visits: DrRectRow[],
  fromDateInput: string,
  toDateInput: string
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

  const getVisitTypeName = (visit: DrRectRow) => {
    return visit.VisitTypeName || visit.VisitTypeId || 'UNKNOWN'
  }

  await drawJsPDFHeader(
    doc,
    'DATE WISE VISIT TYPE WISE DETAIL',
    `Date: ${fromDateInput}\nTo: ${toDateInput}\nPage ${currentPage} of ${totalPages}`,
    'portrait'
  )

  // Group data by visit type
  const groupedData = visits.reduce<Record<string, DrRectRow[]>>(
    (acc, visit) => {
      const visitType = getVisitTypeName(visit)
      if (!acc[visitType]) {
        acc[visitType] = []
      }
      acc[visitType].push(visit)
      return acc
    },
    {}
  )

  let grandTotalDoctorCh = 0
  let grandTotalScCharge = 0
  let grandTotalRate = 0
  let grandTotalAdvAmt = 0
  let grandTotalDiscount = 0
  let grandTotalAmount = 0

  let currentY = lastTableY(doc) + 5

  // Visit Date header
  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.text(`Visit Date : ${fromDateInput}`, 10, currentY)
  currentY += 5

  Object.keys(groupedData).forEach((visitType) => {
    // Visit Type header
    doc.setFontSize(8)
    doc.setFont('helvetica', 'bold')
    doc.text(`Visit Type : ${visitType}`, 10, currentY)
    currentY += 5

    const visitTypeData = groupedData[visitType].map((visit) => {
      const doctorCh = visit.Rate || 0
      const scCharge = visit.ServiceCh || 0
      const rate = doctorCh + scCharge
      const advAmt = visit.AdvAmt || 0
      const discount = visit.Discount || 0
      const amount = visit.TotAmount || 0

      grandTotalDoctorCh += doctorCh
      grandTotalScCharge += scCharge
      grandTotalRate += rate
      grandTotalAdvAmt += advAmt
      grandTotalDiscount += discount
      grandTotalAmount += amount

      return [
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
      ]
    })

    autoTable(doc, {
      body: visitTypeData,
      startY: currentY,
      theme: 'grid',
      styles: { fontSize: 7, cellPadding: 1, halign: 'center' },
      columnStyles: {
        0: { cellWidth: 18, halign: 'left' },
        1: { cellWidth: 30, halign: 'left' },
        2: { cellWidth: 28, halign: 'left' },
        3: { cellWidth: 18 },
        4: { cellWidth: 18 },
        5: { cellWidth: 18 },
        6: { cellWidth: 18 },
        7: { cellWidth: 18 },
        8: { cellWidth: 18 },
        9: { cellWidth: 18 },
      },
      margin: { left: 5, right: 5 },
    })

    currentY = lastTableY(doc) + 3
  })

  // Day Total
  autoTable(doc, {
    body: [
      [
        {
          content: 'Day Total :',
          colSpan: 3,
          styles: {
            fontStyle: 'bold',
            halign: 'right',
            fillColor: [255, 255, 255],
          },
        },
        {
          content: formatValue(grandTotalDoctorCh),
          styles: {
            fontStyle: 'bold',
            halign: 'center',
            fillColor: [255, 255, 255],
          },
        },
        {
          content: formatValue(grandTotalScCharge),
          styles: {
            fontStyle: 'bold',
            halign: 'center',
            fillColor: [255, 255, 255],
          },
        },
        {
          content: formatValue(grandTotalRate),
          styles: {
            fontStyle: 'bold',
            halign: 'center',
            fillColor: [255, 255, 255],
          },
        },
        {
          content: formatValue(grandTotalAdvAmt),
          styles: {
            fontStyle: 'bold',
            halign: 'center',
            fillColor: [255, 255, 255],
          },
        },
        {
          content: formatValue(grandTotalDiscount),
          styles: {
            fontStyle: 'bold',
            halign: 'center',
            fillColor: [255, 255, 255],
          },
        },
        {
          content: formatValue(grandTotalAmount),
          styles: {
            fontStyle: 'bold',
            halign: 'center',
            fillColor: [255, 255, 255],
          },
        },
        '',
      ],
    ],
    startY: currentY,
    theme: 'grid',
    styles: {
      fontSize: 7,
      cellPadding: 1,
      lineColor: [0, 0, 0],
      lineWidth: 0.5,
    },
    columnStyles: {
      0: { cellWidth: 18 },
      1: { cellWidth: 30 },
      2: { cellWidth: 28 },
      3: { cellWidth: 18 },
      4: { cellWidth: 18 },
      5: { cellWidth: 18 },
      6: { cellWidth: 18 },
      7: { cellWidth: 18 },
      8: { cellWidth: 18 },
      9: { cellWidth: 18 },
    },
    margin: { left: 5, right: 5 },
  })

  currentY = lastTableY(doc) + 2

  // Grand Total
  autoTable(doc, {
    body: [
      [
        {
          content: 'Grand Total :',
          colSpan: 3,
          styles: {
            fontStyle: 'bold',
            halign: 'right',
            fillColor: [255, 255, 255],
          },
        },
        {
          content: formatValue(grandTotalDoctorCh),
          styles: {
            fontStyle: 'bold',
            halign: 'center',
            fillColor: [255, 255, 255],
          },
        },
        {
          content: formatValue(grandTotalScCharge),
          styles: {
            fontStyle: 'bold',
            halign: 'center',
            fillColor: [255, 255, 255],
          },
        },
        {
          content: formatValue(grandTotalRate),
          styles: {
            fontStyle: 'bold',
            halign: 'center',
            fillColor: [255, 255, 255],
          },
        },
        {
          content: formatValue(grandTotalAdvAmt),
          styles: {
            fontStyle: 'bold',
            halign: 'center',
            fillColor: [255, 255, 255],
          },
        },
        {
          content: formatValue(grandTotalDiscount),
          styles: {
            fontStyle: 'bold',
            halign: 'center',
            fillColor: [255, 255, 255],
          },
        },
        {
          content: formatValue(grandTotalAmount),
          styles: {
            fontStyle: 'bold',
            halign: 'center',
            fillColor: [255, 255, 255],
          },
        },
        '',
      ],
    ],
    startY: currentY,
    theme: 'grid',
    styles: {
      fontSize: 7,
      cellPadding: 1,
      lineColor: [255, 0, 0],
      lineWidth: 1,
    },
    columnStyles: {
      0: { cellWidth: 18 },
      1: { cellWidth: 30 },
      2: { cellWidth: 28 },
      3: { cellWidth: 18 },
      4: { cellWidth: 18 },
      5: { cellWidth: 18 },
      6: { cellWidth: 18 },
      7: { cellWidth: 18 },
      8: { cellWidth: 18 },
      9: { cellWidth: 18 },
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
