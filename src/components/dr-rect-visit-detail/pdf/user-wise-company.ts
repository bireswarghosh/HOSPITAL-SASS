import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { drawJsPDFHeader } from '@/components/opd-report/print-header'
import { lastTableY } from './helpers'
import type { DrRectRow } from './types'

/**
 * Ported from pdfGenerators/UserWise_AllDoctors_companyWise.js.
 *
 * Faithful port: grouping, columns, totals and footer are unchanged. The only
 * deviation is the dead `headerEndY` variable, which the legacy file assigned
 * but never read; the header is still awaited so it renders identically.
 */
export const generateUserWiseAllDoctorsCompanyWisePDF = async (
  data: DrRectRow[],
  fromDate: string,
  toDate: string
): Promise<jsPDF> => {
  const doc = new jsPDF('p', 'mm', 'a4')
  // `pageWidth` is unused in the legacy source (it only stamps the footer), so it
  // is intentionally not declared here.
  const pageHeight = doc.internal.pageSize.getHeight()
  const currentPage = 1
  const totalPages = 1

  const getUserName = (visit: DrRectRow) => {
    return visit.UserName || visit.UserId || ''
  }

  const addHeader = async (pageNum: number) => {
    await drawJsPDFHeader(
      doc,
      'DATE WISE COMPANY WISE DETAIL',
      `Date: ${fromDate}\nTo: ${toDate}\nPage ${pageNum} of ${totalPages}`,
      'portrait'
    )
  }

  // Group data by company
  const groupedByCompany = data.reduce<Record<string, DrRectRow[]>>((acc, visit) => {
    const companyName = visit.CompanyName || 'CASH'
    if (!acc[companyName]) {
      acc[companyName] = []
    }
    acc[companyName].push(visit)
    return acc
  }, {})

  let grandTotalDoctorCh = 0
  let grandTotalAmount = 0

  await addHeader(currentPage)
  let currentY = lastTableY(doc) + 5

  // Visit Date header
  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.text(`Visit Date : ${fromDate}`, 10, currentY)
  currentY += 5

  for (const [companyName, visits] of Object.entries(groupedByCompany)) {
    // Company header
    doc.setFontSize(8)
    doc.setFont('helvetica', 'bold')
    doc.text(`Company : ${companyName}`, 10, currentY)
    currentY += 5

    const companyData = visits.map((visit) => {
      const doctorCh = visit.Rate || 0
      const amount = visit.TotAmount || 0

      grandTotalDoctorCh += doctorCh
      grandTotalAmount += amount

      return [
        visit.VNo || '',
        visit.PatientName || '',
        visit.DoctorName || '',
        companyName,
        doctorCh.toFixed(2),
        amount.toFixed(2),
        getUserName(visit),
      ]
    })

    autoTable(doc, {
      body: companyData,
      startY: currentY,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2, halign: 'center' },
      columnStyles: {
        0: { cellWidth: 20 },
        1: { cellWidth: 40, halign: 'left' },
        2: { cellWidth: 35, halign: 'left' },
        3: { cellWidth: 30, halign: 'left' },
        4: { cellWidth: 20 },
        5: { cellWidth: 20 },
        6: { cellWidth: 25 },
      },
      margin: { left: 5, right: 5 },
    })

    currentY = lastTableY(doc) + 2

    const companyTotalDoctorCh = visits.reduce((sum, v) => sum + (v.Rate || 0), 0)
    const companyTotalAmount = visits.reduce((sum, v) => sum + (v.TotAmount || 0), 0)

    // Company Total
    autoTable(doc, {
      body: [
        [
          { content: 'Company Total :', colSpan: 4, styles: { fontStyle: 'bold', halign: 'right' } },
          {
            content: companyTotalDoctorCh.toFixed(2),
            styles: { fontStyle: 'bold', halign: 'center' },
          },
          {
            content: companyTotalAmount.toFixed(2),
            styles: { fontStyle: 'bold', halign: 'center' },
          },
          '',
        ],
      ],
      startY: currentY,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2, lineColor: [0, 0, 0], lineWidth: 0.5 },
      columnStyles: {
        0: { cellWidth: 20 },
        1: { cellWidth: 40 },
        2: { cellWidth: 35 },
        3: { cellWidth: 30 },
        4: { cellWidth: 20 },
        5: { cellWidth: 20 },
        6: { cellWidth: 25 },
      },
      margin: { left: 5, right: 5 },
    })

    currentY = lastTableY(doc) + 8
  }

  // Grand Total
  autoTable(doc, {
    body: [
      [
        {
          content: 'Grand Total :',
          colSpan: 4,
          styles: { fontStyle: 'bold', halign: 'right', fillColor: [255, 255, 255] },
        },
        {
          content: grandTotalDoctorCh.toFixed(2),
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
      0: { cellWidth: 20 },
      1: { cellWidth: 40 },
      2: { cellWidth: 35 },
      3: { cellWidth: 30 },
      4: { cellWidth: 20 },
      5: { cellWidth: 20 },
      6: { cellWidth: 25 },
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

  return doc
}
