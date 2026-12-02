import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

/**
 * Ported from the legacy `PatientActionsPDF.js`.
 *
 * Daily Manager Activity register: one landscape table with the same
 * columns as the screen (SL No, Patient Name, Age, Phone, Bed No, Case
 * Details, Date), a title block with the selected range, and a page footer.
 */

export type PatientActionRow = {
  admin_action_no: number
  patient_name: string | null
  age: number | null
  phone: string | null
  bed_number: string | null
  case_details: string | null
  created_at: string | Date | null
}

function fmtDate(value: string | Date | null): string {
  if (!value) return ''
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-GB')
}

export function generatePatientActionsPDF(
  rows: PatientActionRow[],
  fromDate: string,
  toDate: string
): jsPDF {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt' })
  const pageWidth = doc.internal.pageSize.getWidth()

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('Daily Manager Activity Report', pageWidth / 2, 40, { align: 'center' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(100)
  doc.text(
    `Period: ${fromDate || 'All'} to ${toDate || 'All'}  •  Records: ${rows.length}  •  Generated: ${new Date().toLocaleString('en-GB')}`,
    pageWidth / 2,
    58,
    { align: 'center' }
  )
  doc.setTextColor(0)

  autoTable(doc, {
    startY: 75,
    head: [['SL No', 'Patient Name', 'Age', 'Phone', 'Bed No', 'Case Details', 'Date']],
    body: rows.map((r, i) => [
      String(i + 1),
      r.patient_name ?? '',
      r.age === null || r.age === undefined ? '' : String(r.age),
      r.phone ?? '',
      r.bed_number ?? 'N/A',
      r.case_details ?? '',
      fmtDate(r.created_at),
    ]),
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [10, 23, 53], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 247, 250] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 50 },
      2: { halign: 'center', cellWidth: 45 },
      6: { halign: 'center', cellWidth: 80 },
    },
    didDrawPage: () => {
      const page = doc.internal.pageSize.getHeight()
      doc.setFontSize(8)
      doc.setTextColor(140)
      doc.text(
        `Page ${doc.getNumberOfPages()}`,
        pageWidth - 40,
        page - 20,
        { align: 'right' }
      )
      doc.setTextColor(0)
    },
  })

  return doc
}
