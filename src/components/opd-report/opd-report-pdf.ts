import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { drawJsPDFHeader, type HospitalPrintSettings } from './print-header'
import { chargeName, performGrouping } from './grouping'
import { formatPaymentDisplay, PAYMENT_LABELS, type ReportRow, type ReportSummary, type TabId } from './types'

function fmt(v: unknown) {
  return v != null ? Number(v).toFixed(2) : '0.00'
}

function formatDate(d: unknown) {
  return d ? new Date(String(d)).toLocaleDateString('en-IN') : '-'
}

function payLabel(v: unknown, r?: ReportRow, tab: TabId = 'visit') {
  if (r) return formatPaymentDisplay(r as unknown as Record<string, unknown>, tab)
  return PAYMENT_LABELS[String(v)] || 'Cash'
}

function lastTableY(doc: jsPDF) {
  return (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 0
}

function openPdf(doc: jsPDF) {
  const url = doc.output('bloburl')
  window.open(url as unknown as string, '_blank')
}

function drawFooter(doc: jsPDF, W: number, H: number, pageNumber: number, hospitalName?: string) {
  doc.setFillColor(15, 23, 42)
  doc.rect(0, H - 8, W, 8, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(7)
  doc.text(`${hospitalName?.trim() || 'Hospital Management System'} - OPD Report System`, 14, H - 3)
  doc.text(`Page ${pageNumber}`, W - 14, H - 3, { align: 'right' })
}

export async function generateOpdReportPDF(
  data: ReportRow[],
  activeTab: TabId,
  fromDate: string,
  toDate: string,
  summary: ReportSummary,
  groupBy = '',
  subGroupBy = '',
  settings: HospitalPrintSettings = {}
) {
  if (groupBy && activeTab !== 'cardReport') {
    await generateGroupedPortraitPDF(data, fromDate, toDate, groupBy, subGroupBy, activeTab, settings)
    return
  }

  const doc = new jsPDF('l', 'mm', 'a4')
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()

  let title = 'OPD VISIT ENTRY REPORT'
  if (activeTab === 'otherCharges') title = 'OPD OTHER CHARGES REPORT'
  if (activeTab === 'tableData') title = 'PATIENT REGISTRATION REPORT'
  if (activeTab === 'cardReport') title = 'CARDS & LOYALTY PRIVILEGES REPORT'

  const metaText = `Date Range: ${formatDate(fromDate)} to ${formatDate(toDate)}
Generated: ${new Date().toLocaleString('en-IN')}
Total Records: ${data.length}`

  const headerEndY = await drawJsPDFHeader(doc, title, metaText, 'landscape', settings)

  const barY = headerEndY + 1
  doc.setFillColor(245, 247, 255)
  doc.roundedRect(10, barY, W - 20, 12, 3, 3, 'F')
  doc.setTextColor(15, 23, 42)
  doc.setFontSize(8)
  doc.setFont('helvetica', 'bold')

  if (activeTab === 'visit') {
    const items = [
      `Total: ₹${fmt(summary.totalAmount)}`,
      `RegCh: ₹${fmt(summary.totalRegCh)}`,
      `ServiceCh: ₹${fmt(summary.totalServiceCh)}`,
      `Discount: ₹${fmt(summary.totalDiscount)}`,
      `Received: ₹${fmt(summary.totalRecAmt)}`,
      `Due: ₹${fmt(summary.totalDue)}`,
    ]
    doc.text(items.join('   |   '), 16, barY + 7.5)
  } else if (activeTab === 'otherCharges') {
    const items = [
      `Bills: ${data.length}`,
      `Amount: Rs.${fmt(summary.totalAmount)}`,
      `G.Total: Rs.${fmt(summary.totalGTotal)}`,
      `Paid: Rs.${fmt(summary.totalPaid)}`,
      `Due: Rs.${fmt(summary.totalDue)}`,
      `Discount: Rs.${fmt(summary.totalDisc)}`,
    ]
    doc.text(items.join('   |   '), 16, barY + 7.5)
  } else if (activeTab === 'cardReport') {
    const items = [
      `Privileges: ${data.length}`,
      `Original: Rs.${fmt(summary.totalOriginal)}`,
      `Health Card Disc: Rs.${fmt(summary.totalHealthCardDisc)}`,
      `Loyalty Disc: Rs.${fmt(summary.totalLoyaltyDisc)}`,
      `Net Paid: Rs.${fmt(summary.totalPaid)}`,
    ]
    doc.text(items.join('   |   '), 16, barY + 7.5)
  } else {
    doc.text(`Total Patients: ${data.length}`, 16, barY + 7.5)
  }

  if (activeTab === 'otherCharges') {
    const columns = [
      '#', 'Bill No', 'Reg ID', 'Patient', 'Phone', 'Age/Sex', 'Date', 'Payment Mode',
      'Charge Items', 'Amount', 'Disc', 'G.Total', 'Paid', 'Due',
    ]
    const rows = data.map((r, i) => {
      const itemsText =
        r.items && r.items.length > 0
          ? r.items
              .map((it) => {
                const qty = Number(it.Qty) || 1
                const amt = Number(it.Amount || 0)
                const rate = qty > 0 && amt > 0 ? amt / qty : Number(it.Rate) || 0
                const name = it.ChargeName || it.OtherCharge || '-'
                return `${name}${qty > 1 ? ` (${qty} × Rs.${fmt(rate)})` : ''} = Rs.${fmt(amt)}`
              })
              .join('\n')
          : '-'
      return [
        i + 1,
        r.OutBillNo || '',
        r.RegistrationId || '',
        r.PatientName || '',
        r.PhoneNo || '',
        `${r.Age || '-'}/${r.Sex || '-'}`,
        formatDate(r.OutBillDate),
        payLabel(r.PaymentType, r, 'otherCharges'),
        itemsText,
        fmt(r.Amount),
        fmt(r.DiscAmt),
        fmt(r.GTotal),
        fmt(r.paidamt),
        fmt(r.dueamt),
      ]
    })

    autoTable(doc, {
      head: [columns],
      body: rows,
      startY: barY + 16,
      styles: { fontSize: 7, cellPadding: 2.5, lineColor: [220, 220, 240], lineWidth: 0.1, overflow: 'linebreak' },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold', fontSize: 7, halign: 'center' },
      alternateRowStyles: { fillColor: [248, 249, 255] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { cellWidth: 14 },
        2: { cellWidth: 20 },
        3: { cellWidth: 24 },
        4: { cellWidth: 20 },
        5: { cellWidth: 14, halign: 'center' },
        6: { cellWidth: 16, halign: 'center' },
        7: { cellWidth: 18, halign: 'center' },
        8: { cellWidth: 54 },
        9: { halign: 'right', cellWidth: 15 },
        10: { halign: 'right', cellWidth: 13 },
        11: { halign: 'right', cellWidth: 15, fontStyle: 'bold' },
        12: { halign: 'right', cellWidth: 15 },
        13: { halign: 'right', cellWidth: 13 },
      },
      margin: { left: 10, right: 10 },
      didDrawPage: (d) => drawFooter(doc, W, H, d.pageNumber, settings?.hospitalName ?? undefined),
    })

    const finalY = lastTableY(doc) + 5
    if (finalY < H - 30) {
      doc.setFillColor(15, 23, 42)
      doc.roundedRect(10, finalY, W - 20, 10, 2, 2, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFontSize(8)
      doc.setFont('helvetica', 'bold')
      doc.text(
        `GRAND TOTAL:  Amount: Rs.${fmt(summary.totalAmount)}  |  Discount: Rs.${fmt(summary.totalDisc)}  |  G.Total: Rs.${fmt(summary.totalGTotal)}  |  Paid: Rs.${fmt(summary.totalPaid)}  |  Due: Rs.${fmt(summary.totalDue)}`,
        16,
        finalY + 6.5
      )
    }
  } else if (activeTab === 'visit') {
    const columns = [
      '#', 'Reg ID', 'Patient', 'Phone', 'Doctor', 'Visit Type', 'Date', 'Payment',
      'Rate', 'RegCh', 'SrvCh', 'Disc', 'Total', 'Rec', 'Due', 'User',
    ]
    const rows = data.map((r, i) => [
      i + 1,
      r.RegistrationId || '',
      r.PatientName || '',
      r.PhoneNo || '',
      r.DoctorName || '',
      r.VisitTypeName || '',
      formatDate(r.PVisitDate),
      payLabel(r.PaymentType, r, 'visit'),
      fmt(r.Rate),
      fmt(r.RegCh),
      fmt(r.ServiceCh),
      fmt(r.Discount),
      fmt(r.TotAmount),
      fmt(r.RecAmt),
      fmt(r.DueAmt),
      r.UserName || '',
    ])

    autoTable(doc, {
      head: [columns],
      body: rows,
      startY: barY + 16,
      styles: { fontSize: 7, cellPadding: 2.5, lineColor: [220, 220, 240], lineWidth: 0.1 },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold', fontSize: 7, halign: 'center' },
      alternateRowStyles: { fillColor: [248, 249, 255] },
      columnStyles: { 0: { halign: 'center', cellWidth: 8 } },
      margin: { left: 10, right: 10 },
      didDrawPage: (d) => drawFooter(doc, W, H, d.pageNumber, settings?.hospitalName ?? undefined),
    })
  } else if (activeTab === 'cardReport') {
    const columns = [
      '#', 'Date & Time', 'Bill No', 'Patient', 'Phone', 'Type', 'Card No', 'Plan / Tier',
      'Source', 'Original', 'Disc', 'Net Paid', 'Served By',
    ]
    const rows = data.map((r, i) => [
      i + 1,
      r.date
        ? new Date(r.date).toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          })
        : '-',
      r.bill_no || '-',
      r.patient_name || '-',
      r.phone_no || '-',
      r.type === 'HEALTH_CARD' ? 'Health Card' : 'Loyalty Points',
      r.card_number || '-',
      r.plan_name || '-',
      r.department || '-',
      fmt(r.original_amount),
      fmt(r.discount_amount),
      fmt(r.payable_amount),
      r.served_by || '-',
    ])

    autoTable(doc, {
      head: [columns],
      body: rows,
      startY: barY + 16,
      styles: { fontSize: 7, cellPadding: 2.5, lineColor: [220, 220, 240], lineWidth: 0.1 },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold', fontSize: 7, halign: 'center' },
      alternateRowStyles: { fillColor: [248, 249, 255] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { cellWidth: 30 },
        2: { cellWidth: 16 },
        3: { cellWidth: 30 },
        4: { cellWidth: 22 },
        5: { cellWidth: 20 },
        6: { cellWidth: 22 },
        7: { cellWidth: 30 },
        8: { cellWidth: 18, halign: 'center' },
        9: { cellWidth: 17, halign: 'right' },
        10: { cellWidth: 17, halign: 'right' },
        11: { cellWidth: 17, halign: 'right', fontStyle: 'bold' },
      },
      margin: { left: 10, right: 10 },
      didDrawPage: (d) => drawFooter(doc, W, H, d.pageNumber, settings?.hospitalName ?? undefined),
    })
  } else {
    const columns = ['#', 'Reg ID', 'Patient', 'Phone', 'Age', 'Sex', 'Address', 'Reg Date', 'Bills']
    const rows = data.map((r, i) => [
      i + 1,
      r.RegistrationId || '',
      r.PatientName || '',
      r.PhoneNo || '',
      r.Age || '',
      r.Sex === 'M' ? 'Male' : r.Sex === 'F' ? 'Female' : r.Sex || '',
      r.Add1 || '',
      formatDate(r.RegDate || r.RegistrationDate),
      r.billCount || 0,
    ])

    autoTable(doc, {
      head: [columns],
      body: rows,
      startY: barY + 16,
      styles: { fontSize: 7, cellPadding: 2.5, lineColor: [220, 220, 240], lineWidth: 0.1 },
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold', fontSize: 7, halign: 'center' },
      alternateRowStyles: { fillColor: [248, 249, 255] },
      columnStyles: { 0: { halign: 'center', cellWidth: 8 } },
      margin: { left: 10, right: 10 },
      didDrawPage: (d) => drawFooter(doc, W, H, d.pageNumber, settings?.hospitalName ?? undefined),
    })
  }

  openPdf(doc)
}

async function generateGroupedPortraitPDF(
  data: ReportRow[],
  fromDate: string,
  toDate: string,
  groupBy: string,
  subGroupBy: string,
  activeTab: TabId,
  settings: HospitalPrintSettings
) {
  const doc = new jsPDF('p', 'mm', 'a4')
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const m = 10

  let title = 'OPD VISIT ENTRY REPORT (GROUPED)'
  if (activeTab === 'otherCharges') title = 'OPD OTHER CHARGES REPORT (GROUPED)'
  if (activeTab === 'tableData') title = 'PATIENT REGISTRATION REPORT (GROUPED)'

  const metaText = `Date From: ${formatDate(fromDate)}
Date To: ${formatDate(toDate)}
Print Time: ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}`

  const headerEndY = await drawJsPDFHeader(doc, title, metaText, 'portrait', settings)

  const primaryGroups = performGrouping(data, groupBy)

  let columns: string[] = []
  let getRowData: (r: ReportRow) => (string | number)[] = () => []
  let colStyles: Record<number, Record<string, unknown>> = {}

  if (activeTab === 'visit') {
    columns = ['Reg Id', 'Date', 'Patient', 'Paid', 'Trans Num']
    getRowData = (r) => [
      r.RegistrationId || '-',
      r.PVisitDate ? String(r.PVisitDate).split('T')[0] : '-',
      r.PatientName || '-',
      Number(r.RecAmt || 0).toFixed(2),
      r.Cheque || '-',
    ]
    colStyles = {
      0: { cellWidth: 35 },
      1: { cellWidth: 28 },
      2: { cellWidth: 65 },
      3: { cellWidth: 25, halign: 'right' },
      4: { cellWidth: 33, halign: 'center' },
    }
  } else if (activeTab === 'otherCharges') {
    columns = ['Bill No', 'Date', 'Payment', 'Patient', 'Paid', 'Due']
    getRowData = (r) => [
      r.OutBillNo || '-',
      r.OutBillDate ? String(r.OutBillDate).split('T')[0] : '-',
      payLabel(r.PaymentType, r, activeTab),
      r.PatientName || '-',
      Number(r.paidamt || 0).toFixed(2),
      Number(r.dueamt || 0).toFixed(2),
    ]
    colStyles = {
      0: { cellWidth: 32 },
      1: { cellWidth: 24 },
      2: { cellWidth: 20, halign: 'center' },
      3: { cellWidth: 50 },
      4: { cellWidth: 28, halign: 'right' },
      5: { cellWidth: 28, halign: 'right' },
    }
  } else {
    columns = ['Reg Id', 'Date', 'Patient', 'Gender', 'Phone']
    getRowData = (r) => [
      r.RegistrationId || '-',
      r.RegDate ? String(r.RegDate).split('T')[0] : '-',
      r.PatientName || '-',
      r.Sex === 'M' ? 'Male' : r.Sex === 'F' ? 'Female' : r.Sex || '-',
      r.PhoneNo || '-',
    ]
    colStyles = {
      0: { cellWidth: 40 },
      1: { cellWidth: 30 },
      2: { cellWidth: 65 },
      3: { cellWidth: 22, halign: 'center' },
      4: { cellWidth: 29, halign: 'center' },
    }
  }

  const chargeSubtotal = (rows: ReportRow[], groupName: string) =>
    rows.reduce((sum, x) => {
      return (
        sum +
        (x.items || []).reduce((s, item) => {
          return chargeName(item).toUpperCase() === groupName.trim().toUpperCase()
            ? s + Number(item.Amount || 0)
            : s
        }, 0)
      )
    }, 0)

  let y = headerEndY

  if (subGroupBy) {
    Object.entries(primaryGroups).forEach(([primaryName, primaryItems]) => {
      const subGroups = performGrouping(primaryItems, subGroupBy)
      if (Object.keys(subGroups).length === 0) return

      if (y > H - 35) {
        doc.addPage()
        y = 15
      }

      doc.setFillColor(180, 185, 200)
      doc.rect(m, y, W - m * 2, 6.5, 'F')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9)
      doc.setTextColor(0, 0, 0)
      doc.text(`📁 PRIMARY GROUP: ${primaryName.toUpperCase()}`, m + 2.5, y + 4.5)
      y += 8.5

      let primaryTotalPaid = 0

      Object.entries(subGroups).forEach(([secondaryName, items]) => {
        if (items.length === 0) return

        if (y > H - 35) {
          doc.addPage()
          y = 15
        }

        doc.setFillColor(235, 235, 235)
        doc.rect(m, y, W - m * 2, 5.5, 'F')
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(8)
        doc.setTextColor(50, 50, 50)
        doc.text(`↳ SUB-GROUP: ${secondaryName} (${items.length} records)`, m + 4, y + 3.8)
        y += 7.5

        const rows = items.map(getRowData)
        const subgroupTotalPaid =
          subGroupBy === 'charge'
            ? chargeSubtotal(items, secondaryName)
            : groupBy === 'charge'
              ? chargeSubtotal(items, primaryName)
              : items.reduce((s, x) => s + Number(x.RecAmt || x.paidamt || 0), 0)
        primaryTotalPaid += subgroupTotalPaid

        autoTable(doc, {
          head: [columns],
          body: rows,
          startY: y,
          theme: 'plain',
          styles: { fontSize: 7.5, cellPadding: 2, textColor: [0, 0, 0], fontStyle: 'normal' },
          headStyles: {
            fontStyle: 'bold',
            cellPadding: 2,
            lineWidth: { top: 0, right: 0, bottom: 0.3, left: 0 },
            lineColor: 0,
            textColor: 0,
          },
          columnStyles: colStyles,
          margin: { left: m, right: m },
        })

        y = lastTableY(doc) + 1.5

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(7.5)
        doc.text('SUB-TOTAL', W - m - 45, y + 2.5, { align: 'right' })
        doc.text(subgroupTotalPaid.toFixed(2), W - m - 33, y + 2.5, { align: 'right' })
        y += 6.5
      })

      if (y > H - 20) {
        doc.addPage()
        y = 15
      }
      doc.setLineWidth(0.2)
      doc.line(m, y, W - m, y)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      doc.text(`TOTAL FOR ${primaryName}`, m + 5, y + 4.5)
      doc.text(primaryTotalPaid.toFixed(2), W - m - 33, y + 4.5, { align: 'right' })
      y += 8.5
      doc.line(m, y - 2, W - m, y - 2)
      y += 4
    })
  } else {
    Object.entries(primaryGroups).forEach(([groupName, items]) => {
      if (items.length === 0 && groupBy !== 'payment' && groupBy !== 'sex') return

      if (y > H - 35) {
        doc.addPage()
        y = 15
      }

      doc.setFillColor(230, 230, 230)
      doc.rect(m, y, W - m * 2, 6, 'F')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      doc.setTextColor(0, 0, 0)
      doc.text(groupName, m + 2.5, y + 4.2)
      y += 8

      const rows = items.map(getRowData)
      const subtotal =
        groupBy === 'charge'
          ? chargeSubtotal(items, groupName)
          : items.reduce((s, x) => s + Number(x.RecAmt || x.paidamt || 0), 0)

      autoTable(doc, {
        head: [columns],
        body: rows,
        startY: y,
        theme: 'plain',
        styles: { fontSize: 7.5, cellPadding: 2, textColor: [0, 0, 0], fontStyle: 'normal' },
        headStyles: {
            fontStyle: 'bold',
            cellPadding: 2,
            lineWidth: { top: 0, right: 0, bottom: 0.3, left: 0 },
            lineColor: 0,
            textColor: 0,
          },
        columnStyles: colStyles,
        margin: { left: m, right: m },
      })

      y = lastTableY(doc) + 1.5

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.text('TOTAL', W - m - 45, y + 3, { align: 'right' })
      doc.text(subtotal.toFixed(2), W - m - 33, y + 3, { align: 'right' })
      y += 8
    })
  }

  const grandTotal = data.reduce((s, x) => s + Number(x.RecAmt || x.paidamt || 0), 0)
  const cashCol = data
    .filter((r) => !['1', '2', '3', '4'].includes(String(r.PaymentType)))
    .reduce((s, x) => s + Number(x.RecAmt || x.paidamt || 0), 0)
  const upiCol = data
    .filter((r) => String(r.PaymentType) === '3' || String(r.PaymentType) === '1')
    .reduce((s, x) => s + Number(x.RecAmt || x.paidamt || 0), 0)
  const bankCol = data
    .filter((r) => String(r.PaymentType) === '2' || String(r.PaymentType) === '4')
    .reduce((s, x) => s + Number(x.RecAmt || x.paidamt || 0), 0)
  const otherCol = grandTotal - (cashCol + upiCol + bankCol)

  if (activeTab === 'visit' || activeTab === 'otherCharges') {
    if (y > H - 55) {
      doc.addPage()
      y = 20
    } else {
      y = H - 50
    }

    const boxW = 85
    const boxH = 34
    const boxX = W - m - boxW
    const boxY = y

    doc.setFillColor(255, 255, 255)
    doc.setDrawColor(0)
    doc.rect(boxX, boxY, boxW, boxH, 'S')

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)

    const lbl = (t: string, val: string, offset: number) => {
      doc.setFont('helvetica', t === 'Total:' ? 'bold' : 'normal')
      doc.text(t, boxX + 4, boxY + offset)
      doc.text(val, boxX + boxW - 4, boxY + offset, { align: 'right' })
    }

    lbl('Total:', grandTotal.toFixed(2), 6)
    doc.line(boxX, boxY + 8, boxX + boxW, boxY + 8)
    lbl('Cash:', cashCol.toFixed(2), 13)
    lbl('Bank:', bankCol.toFixed(2), 19)
    lbl('UPI:', upiCol.toFixed(2), 25)
    doc.line(boxX, boxY + 28, boxX + boxW, boxY + 28)
    doc.setFont('helvetica', 'bold')
    lbl('Others:', otherCol.toFixed(2), 32)
  } else {
    if (y > H - 25) {
      doc.addPage()
      y = 20
    } else {
      y = H - 20
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.text(`GRAND TOTAL PATIENT REGISTRATIONS: ${data.length}`, m + 5, y + 5)
  }

  openPdf(doc)
}
