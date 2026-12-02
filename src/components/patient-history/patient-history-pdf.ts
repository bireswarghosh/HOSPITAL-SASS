import { jsPDF } from 'jspdf'
import { drawJsPDFHeader, type HospitalPrintSettings } from '@/components/opd-report/print-header'

/**
 * Ported from the legacy `PatientHistory/patientHistoryPDF.js`.
 *
 * One difference: the shared `drawJsPDFHeader` in this app is async (it awaits the
 * hospital logo), so the header call is awaited here. Everything else — the y
 * cursor arithmetic, the section labels, the bullet glyphs, the page-break
 * thresholds and the per-page footer — is unchanged.
 */

export type PatientHistoryRegistration = {
  RegistrationNo: string | null
  RegistrationDate: string | Date | null
  RegistrationTime: string | null
  PPr: string | null
  PatientName: string | null
  Age: number | string | null
  AgeType: string | null
  Sex: string | null
  MStatus: string | null
  Add1: string | null
  PhoneNo: string | null
}

export type PatientHistoryReligion = { Religion: string | null } | null

export type PatientHistoryVisit = {
  PVisitId: number
  VNo: string | null
  PVisitDate: string | Date
  vTime: string | null
  DoctorName: string | null
  SpecialityName: string | null
  VisitTypeName: string | null
  BpMax: number | string | null
  BpMin: number | string | null
  Weight: number | string | null
  Remarks: string | null
}

type EmrItem = { VisitId: number | null }
type Complaint = EmrItem & { chief: string | null }
type PastHistory = EmrItem & { pasthistory: string | null }
type Diagnosis = EmrItem & { diagonisis: string | null }
type Investigation = EmrItem & { Invest: string | null }
type Medicine = EmrItem & { Medicine: string | null }
type AdviceMedicine = EmrItem & {
  advmed: string | null
  dose: string | null
  dunit: string | null
  nodays: string | null
}

export type PatientHistoryData = {
  registration: PatientHistoryRegistration
  religion: PatientHistoryReligion
  visits: PatientHistoryVisit[] | null
  emr: {
    complaints?: Complaint[] | null
    pastHistory?: PastHistory[] | null
    diagnosis?: Diagnosis[] | null
    investigations?: Investigation[] | null
    medicine?: Medicine[] | null
    adviceMedicine?: AdviceMedicine[] | null
  } | null
}

/** `en-GB` date formatting, matching the legacy `toLocaleDateString('en-GB')`. */
function formatDate(value: string | Date | null): string {
  if (!value) return ''
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-GB')
}

export async function generatePatientHistoryPDF(
  data: PatientHistoryData,
  settings: HospitalPrintSettings = {}
): Promise<jsPDF> {
  const doc = new jsPDF('p', 'mm', 'a4')
  const pageWidth = doc.internal.pageSize.getWidth()
  const { registration, visits, emr, religion } = data

  // Header
  const title = 'PATIENT HISTORY REPORT'
  const headerEndY = await drawJsPDFHeader(doc, title, '', 'portrait', settings)

  // Patient Information Section
  let yPos = headerEndY + 5
  doc.setFillColor(240, 240, 240)
  doc.rect(15, yPos - 5, pageWidth - 30, 8, 'F')
  doc.setFontSize(11)
  doc.setFont('helvetica', 'bold')
  doc.text('PATIENT INFORMATION', 20, yPos)

  yPos += 10
  doc.setFontSize(9)

  // Row 1
  doc.setFont('helvetica', 'bold')
  doc.text('Registration No:', 20, yPos)
  doc.setFont('helvetica', 'normal')
  doc.text(registration.RegistrationNo || '', 55, yPos)

  doc.setFont('helvetica', 'bold')
  doc.text('Reg. Date:', 110, yPos)
  doc.setFont('helvetica', 'normal')
  doc.text(formatDate(registration.RegistrationDate), 135, yPos)

  doc.setFont('helvetica', 'bold')
  doc.text('Time:', 165, yPos)
  doc.setFont('helvetica', 'normal')
  doc.text(registration.RegistrationTime || '', 180, yPos)

  // Row 2
  yPos += 6
  doc.setFont('helvetica', 'bold')
  doc.text('Patient Name:', 20, yPos)
  doc.setFont('helvetica', 'normal')
  doc.text(`${registration.PPr || ''} ${registration.PatientName || ''}`, 55, yPos)

  doc.setFont('helvetica', 'bold')
  doc.text('Age/Sex:', 110, yPos)
  doc.setFont('helvetica', 'normal')
  doc.text(`${registration.Age} ${registration.AgeType} / ${registration.Sex}`, 135, yPos)

  doc.setFont('helvetica', 'bold')
  doc.text('M.Status:', 165, yPos)
  doc.setFont('helvetica', 'normal')
  doc.text(registration.MStatus || '', 180, yPos)

  // Row 3
  yPos += 6
  doc.setFont('helvetica', 'bold')
  doc.text('Address:', 20, yPos)
  doc.setFont('helvetica', 'normal')
  doc.text(registration.Add1 || '', 55, yPos)

  doc.setFont('helvetica', 'bold')
  doc.text('Phone:', 110, yPos)
  doc.setFont('helvetica', 'normal')
  doc.text(registration.PhoneNo || '', 135, yPos)

  doc.setFont('helvetica', 'bold')
  doc.text('Religion:', 165, yPos)
  doc.setFont('helvetica', 'normal')
  doc.text(religion?.Religion || '', 180, yPos)

  // Visits
  yPos += 15
  visits?.forEach((visit, index) => {
    if (yPos > 250) {
      doc.addPage()
      yPos = 20
    }

    // Visit Header
    doc.setFillColor(230, 240, 255)
    doc.rect(15, yPos - 5, pageWidth - 30, 8, 'F')
    doc.setFontSize(10)
    doc.setFont('helvetica', 'bold')
    doc.text(`VISIT #${index + 1} - ${visit.VNo || ''}`, 20, yPos)

    yPos += 10
    doc.setFontSize(9)

    // Visit Details
    doc.setFont('helvetica', 'bold')
    doc.text('Visit Date:', 20, yPos)
    doc.setFont('helvetica', 'normal')
    doc.text(`${formatDate(visit.PVisitDate)} ${visit.vTime ?? ''}`.trim(), 50, yPos)

    doc.setFont('helvetica', 'bold')
    doc.text('Doctor:', 110, yPos)
    doc.setFont('helvetica', 'normal')
    doc.text(visit.DoctorName || '', 135, yPos)

    yPos += 6
    doc.setFont('helvetica', 'bold')
    doc.text('Speciality:', 20, yPos)
    doc.setFont('helvetica', 'normal')
    doc.text(visit.SpecialityName || '', 50, yPos)

    doc.setFont('helvetica', 'bold')
    doc.text('Visit Type:', 110, yPos)
    doc.setFont('helvetica', 'normal')
    doc.text(visit.VisitTypeName || '', 135, yPos)

    yPos += 6
    doc.setFont('helvetica', 'bold')
    doc.text('Vitals:', 20, yPos)
    doc.setFont('helvetica', 'normal')
    doc.text(`BP: ${visit.BpMax}/${visit.BpMin} mmHg, Weight: ${visit.Weight} kg`, 50, yPos)

    if (visit.Remarks) {
      yPos += 6
      doc.setFont('helvetica', 'bold')
      doc.text('Remarks:', 20, yPos)
      doc.setFont('helvetica', 'normal')
      const remarkLines = doc.splitTextToSize(visit.Remarks, 145)
      doc.text(remarkLines, 50, yPos)
      yPos += remarkLines.length * 5
    }

    // EMR Data, scoped to this visit
    const visitEmr = {
      complaints: emr?.complaints?.filter((c) => c.VisitId === visit.PVisitId) || [],
      pastHistory: emr?.pastHistory?.filter((p) => p.VisitId === visit.PVisitId) || [],
      diagnosis: emr?.diagnosis?.filter((d) => d.VisitId === visit.PVisitId) || [],
      investigations: emr?.investigations?.filter((i) => i.VisitId === visit.PVisitId) || [],
      medicine: emr?.medicine?.filter((m) => m.VisitId === visit.PVisitId) || [],
      adviceMedicine: emr?.adviceMedicine?.filter((a) => a.VisitId === visit.PVisitId) || [],
    }

    /** Draws a bold section label followed by bulleted lines. */
    const drawEmrSection = (label: string, lines: string[]) => {
      if (lines.length === 0) return
      yPos += 8
      doc.setFont('helvetica', 'bold')
      doc.text(label, 20, yPos)
      yPos += 5
      doc.setFont('helvetica', 'normal')
      lines.forEach((line) => {
        if (yPos > 270) {
          doc.addPage()
          yPos = 20
        }
        doc.text(`• ${line}`, 25, yPos)
        yPos += 5
      })
    }

    drawEmrSection(
      'Chief Complaints:',
      visitEmr.complaints.map((c) => c.chief || '')
    )

    yPos += 3
    drawEmrSection(
      'Past History:',
      visitEmr.pastHistory.map((p) => p.pasthistory || '')
    )

    yPos += 3
    drawEmrSection(
      'Diagnosis:',
      visitEmr.diagnosis.map((d) => d.diagonisis || '')
    )

    yPos += 3
    drawEmrSection(
      'Investigations:',
      visitEmr.investigations.map((i) => i.Invest || '')
    )

    yPos += 3
    drawEmrSection(
      'Medicine:',
      visitEmr.medicine.map((m) => m.Medicine || '')
    )

    yPos += 3
    drawEmrSection(
      'Prescribed Medicine:',
      visitEmr.adviceMedicine.map((a) => `${a.advmed} - ${a.dose} ${a.dunit} for ${a.nodays} days`)
    )

    yPos += 5
    doc.setLineWidth(0.5)
    doc.line(15, yPos, pageWidth - 15, yPos)
    yPos += 10
  })

  // Footer
  const pageCount = doc.getNumberOfPages()
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.setFont('helvetica', 'normal')
    doc.text(`Generated on: ${new Date().toLocaleString('en-GB')}`, pageWidth - 20, 287, {
      align: 'right',
    })
  }

  return doc
}
