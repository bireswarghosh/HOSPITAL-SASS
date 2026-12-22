import 'server-only'

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { prisma } from '@/lib/prisma'
import { dispatchRolePush } from '@/lib/push-notifications'
import { uploadBuffer } from '@/lib/cloudinary'

export type PrescriptionMedicine = {
  name: string
  dosage?: string
  frequency?: string
  duration?: string
  instructions?: string
}

export type StructuredPrescriptionRecord = {
  id: number
  appointment_id: number
  hospital_id: number
  doctor_id: number
  patient_id: number
  diagnosis: string | null
  consultation_notes: string | null
  follow_up_date: string | null
  medicines: PrescriptionMedicine[]
  advice: string | null
  pdf_url: string
  prescription_file_url: string | null
  created_at: string | null
  updated_at: string | null
  hospital_name: string
  hospital_address: string
  hospital_phone: string
  doctor_name: string
  doctor_qualification: string
  patient_name: string
  patient_phone: string
  patient_gender: string
  patient_age: number | null
  appointment_date: string | null
  appointment_time: string | null
  appointment_type: string | null
}

let rxSchemaEnsured = false

export async function ensurePrescriptionsTable() {
  if (rxSchemaEnsured) return
  const stmts = [
    `CREATE TABLE IF NOT EXISTS "doctor_prescriptions" (
      "id" SERIAL PRIMARY KEY,
      "appointment_id" INTEGER NOT NULL UNIQUE,
      "hospital_id" INTEGER NOT NULL,
      "doctor_id" INTEGER NOT NULL,
      "patient_id" INTEGER NOT NULL,
      "diagnosis" TEXT,
      "consultation_notes" TEXT,
      "follow_up_date" DATE,
      "medicines" JSONB NOT NULL DEFAULT '[]'::jsonb,
      "advice" TEXT,
      "pdf_url" VARCHAR(500),
      "prescription_file_url" VARCHAR(1000),
      "created_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `ALTER TABLE "doctor_prescriptions" ADD COLUMN IF NOT EXISTS "prescription_file_url" VARCHAR(1000)`,
    `CREATE INDEX IF NOT EXISTS "idx_doctor_prescriptions_hospital_created" ON "doctor_prescriptions" ("hospital_id", "created_at" DESC)`,
    `CREATE INDEX IF NOT EXISTS "idx_doctor_prescriptions_patient" ON "doctor_prescriptions" ("hospital_id", "patient_id", "created_at" DESC)`,
  ]
  for (const s of stmts) {
    await prisma.$executeRawUnsafe(s).catch(() => {})
  }
  rxSchemaEnsured = true
}

export function normalizeMedicines(raw: unknown): PrescriptionMedicine[] {
  if (!Array.isArray(raw)) return []
  const out: PrescriptionMedicine[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const o = item as Record<string, unknown>
    const name = typeof o.name === 'string' ? o.name.trim() : typeof o.medicine === 'string' ? o.medicine.trim() : ''
    if (!name) continue
    out.push({
      name,
      dosage: typeof o.dosage === 'string' ? o.dosage.trim() : undefined,
      frequency: typeof o.frequency === 'string' ? o.frequency.trim() : undefined,
      duration: typeof o.duration === 'string' ? o.duration.trim() : undefined,
      instructions: typeof o.instructions === 'string' ? o.instructions.trim() : undefined,
    })
  }
  return out
}

function formatPrescriptionSummaryText(input: {
  diagnosis?: string | null
  medicines: PrescriptionMedicine[]
  consultationNotes?: string | null
  advice?: string | null
  followUpDate?: string | null
  plainText?: string | null
}): string {
  if (input.plainText?.trim() && !input.diagnosis && input.medicines.length === 0) {
    return input.plainText.trim()
  }
  const lines: string[] = []
  if (input.diagnosis?.trim()) lines.push(`Diagnosis: ${input.diagnosis.trim()}`)
  if (input.medicines.length > 0) {
    lines.push('Rx:')
    input.medicines.forEach((m, i) => {
      const parts = [m.name, m.dosage, m.frequency, m.duration, m.instructions].filter(Boolean)
      lines.push(`${i + 1}. ${parts.join(' - ')}`)
    })
  }
  if (input.consultationNotes?.trim()) lines.push(`Notes: ${input.consultationNotes.trim()}`)
  if (input.advice?.trim()) lines.push(`Advice: ${input.advice.trim()}`)
  if (input.followUpDate?.trim()) lines.push(`Follow-up: ${input.followUpDate.trim()}`)
  if (lines.length === 0 && input.plainText?.trim()) return input.plainText.trim()
  return lines.join('\n')
}

export function extractUploadedUrl(raw: string | null | undefined): string | null {
  const s = (raw ?? '').trim()
  if (!s) return null
  if (s.startsWith('http://') || s.startsWith('https://')) return s
  if (s.startsWith('/uploads/') || s.startsWith('uploads/')) return s.startsWith('/') ? s : `/${s}`
  return null
}

const ALLOWED_RX_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
])
const ALLOWED_RX_EXTS = /\.(jpe?g|png|webp|pdf)$/i

export async function uploadPrescriptionFile(
  file: File,
  hospitalId: number,
  appointmentId: number
): Promise<string> {
  const mime = (file.type || '').toLowerCase()
  const name = file.name || ''
  if (!ALLOWED_RX_MIMES.has(mime) && !ALLOWED_RX_EXTS.test(name)) {
    throw new Error('Only JPG, JPEG, PNG, WebP, or PDF files are allowed for prescription_file')
  }
  if (file.size <= 0) {
    throw new Error('Uploaded prescription_file is empty')
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Prescription file must be 10 MB or smaller')
  }
  const buffer = Buffer.from(await file.arrayBuffer())
  const uploaded = await uploadBuffer(
    buffer,
    'doctor_prescriptions',
    `rx_${hospitalId}_${appointmentId}_${Date.now()}`,
    hospitalId
  )
  if (!uploaded?.secure_url) {
    throw new Error('Failed to upload prescription file to storage')
  }
  return String(uploaded.secure_url)
}

export async function saveOrUpdateDoctorPrescription(input: {
  appointmentId: number
  hospitalId: number
  doctorId: number
  diagnosis?: string | null
  consultationNotes?: string | null
  followUpDate?: string | null
  medicines?: PrescriptionMedicine[]
  advice?: string | null
  prescriptionText?: string | null
  prescriptionFileUrl?: string | null
}): Promise<StructuredPrescriptionRecord> {
  await ensurePrescriptionsTable()

  const appt = await prisma.appointment_booking_app_appointments.findFirst({
    where: {
      id: input.appointmentId,
      hospital_id: input.hospitalId,
      doctor_id: input.doctorId,
    },
    select: { id: true, patient_id: true, hospital_id: true, doctor_id: true },
  })
  if (!appt) {
    throw new Error('Appointment not found for this doctor in this hospital')
  }

  const medicines = input.medicines ?? []
  const diagnosis = input.diagnosis?.trim() || null
  const consultationNotes = input.consultationNotes?.trim() || input.prescriptionText?.trim() || null
  const advice = input.advice?.trim() || null
  const prescriptionFileUrl = input.prescriptionFileUrl?.trim() || null
  const followUpIso =
    input.followUpDate && /^\d{4}-\d{2}-\d{2}/.test(input.followUpDate.trim())
      ? input.followUpDate.trim().slice(0, 10)
      : null

  const upserted = await prisma.$queryRawUnsafe<Array<{ id: number }>>(
    `INSERT INTO doctor_prescriptions (
        appointment_id, hospital_id, doctor_id, patient_id,
        diagnosis, consultation_notes, follow_up_date, medicines, advice, prescription_file_url, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8::jsonb, $9, $10, NOW())
      ON CONFLICT (appointment_id) DO UPDATE SET
        diagnosis = COALESCE(EXCLUDED.diagnosis, doctor_prescriptions.diagnosis),
        consultation_notes = COALESCE(EXCLUDED.consultation_notes, doctor_prescriptions.consultation_notes),
        follow_up_date = COALESCE(EXCLUDED.follow_up_date, doctor_prescriptions.follow_up_date),
        medicines = CASE
          WHEN jsonb_array_length(EXCLUDED.medicines) > 0 THEN EXCLUDED.medicines
          ELSE doctor_prescriptions.medicines
        END,
        advice = COALESCE(EXCLUDED.advice, doctor_prescriptions.advice),
        prescription_file_url = COALESCE(EXCLUDED.prescription_file_url, doctor_prescriptions.prescription_file_url),
        updated_at = NOW()
      RETURNING id`,
    input.appointmentId,
    input.hospitalId,
    input.doctorId,
    appt.patient_id,
    diagnosis,
    consultationNotes,
    followUpIso,
    JSON.stringify(medicines),
    advice,
    prescriptionFileUrl
  )

  const rxId = upserted[0].id
  const pdfUrl = `/api/v1/patient/prescriptions/${rxId}/download`
  await prisma.$executeRawUnsafe(
    `UPDATE doctor_prescriptions SET pdf_url = $1, updated_at = NOW() WHERE id = $2`,
    pdfUrl,
    rxId
  )

  const summaryText = formatPrescriptionSummaryText({
    diagnosis,
    medicines,
    consultationNotes,
    advice,
    followUpDate: followUpIso,
    plainText: input.prescriptionText,
  })

  await prisma.appointment_booking_app_appointments.update({
    where: { id: input.appointmentId },
    data: {
      prescription_by_doctor: summaryText || prescriptionFileUrl || null,
      status: 'completed',
      updatedAt: new Date(),
    },
  })

  await dispatchRolePush({
    hospitalId: input.hospitalId,
    userRole: 'patient',
    userId: appt.patient_id,
    title: 'Prescription Available',
    body: 'Your doctor has added your consultation prescription. Tap to view or download.',
    category: 'prescription_available',
    bookingId: input.appointmentId,
    data: {
      type: 'prescription_available',
      appointment_id: String(input.appointmentId),
      prescription_id: String(rxId),
      pdf_url: pdfUrl,
      ...(prescriptionFileUrl ? { prescription_file_url: prescriptionFileUrl } : {}),
    },
  }).catch(() => {})

  const loaded = await getPrescriptionByIdForRole({
    prescriptionId: rxId,
    hospitalId: input.hospitalId,
    userId: input.doctorId,
    role: 'doctor',
  })
  if (!loaded) throw new Error('Failed to reload saved prescription')
  return loaded
}

export async function updatePrescriptionById(input: {
  prescriptionId: number
  hospitalId: number
  doctorId: number
  diagnosis?: string | null
  consultationNotes?: string | null
  followUpDate?: string | null
  medicines?: PrescriptionMedicine[]
  advice?: string | null
}): Promise<StructuredPrescriptionRecord | null> {
  await ensurePrescriptionsTable()
  const existing = await prisma.$queryRawUnsafe<Array<{ id: number; appointment_id: number }>>(
    `SELECT id, appointment_id FROM doctor_prescriptions
      WHERE id = $1 AND hospital_id = $2 AND doctor_id = $3
      LIMIT 1`,
    input.prescriptionId,
    input.hospitalId,
    input.doctorId
  )
  if (existing.length === 0) return null

  return saveOrUpdateDoctorPrescription({
    appointmentId: existing[0].appointment_id,
    hospitalId: input.hospitalId,
    doctorId: input.doctorId,
    diagnosis: input.diagnosis,
    consultationNotes: input.consultationNotes,
    followUpDate: input.followUpDate,
    medicines: input.medicines,
    advice: input.advice,
  })
}

async function hydratePrescriptionRow(row: {
  id: number
  appointment_id: number
  hospital_id: number
  doctor_id: number
  patient_id: number
  diagnosis: string | null
  consultation_notes: string | null
  follow_up_date: Date | null
  medicines: unknown
  advice: string | null
  pdf_url: string | null
  prescription_file_url?: string | null
  created_at: Date | null
  updated_at: Date | null
}): Promise<StructuredPrescriptionRecord> {
  const [hosp, doc, pat, appt] = await Promise.all([
    prisma.hospital.findUnique({
      where: { hospital_id: row.hospital_id },
      select: { hospital_name: true, address: true, phone: true },
    }),
    prisma.doctormaster.findUnique({
      where: { DoctorId: row.doctor_id },
      select: { Doctor: true, Qualification: true },
    }),
    prisma.appointment_booking_app_patient.findUnique({
      where: { id: row.patient_id },
      select: { fullName: true, mobileNo: true, gender: true, age: true },
    }),
    prisma.appointment_booking_app_appointments.findUnique({
      where: { id: row.appointment_id },
      select: { date: true, time: true, appointment_type: true },
    }),
  ])

  return {
    id: row.id,
    appointment_id: row.appointment_id,
    hospital_id: row.hospital_id,
    doctor_id: row.doctor_id,
    patient_id: row.patient_id,
    diagnosis: row.diagnosis,
    consultation_notes: row.consultation_notes,
    follow_up_date: row.follow_up_date ? row.follow_up_date.toISOString().slice(0, 10) : null,
    medicines: normalizeMedicines(row.medicines),
    advice: row.advice,
    pdf_url: row.pdf_url || `/api/v1/patient/prescriptions/${row.id}/download`,
    prescription_file_url: row.prescription_file_url ?? null,
    created_at: row.created_at ? row.created_at.toISOString() : null,
    updated_at: row.updated_at ? row.updated_at.toISOString() : null,
    hospital_name: hosp?.hospital_name ?? 'Hospital',
    hospital_address: hosp?.address ?? '',
    hospital_phone: hosp?.phone ?? '',
    doctor_name: doc?.Doctor ?? 'Doctor',
    doctor_qualification: doc?.Qualification ?? '',
    patient_name: pat?.fullName ?? 'Patient',
    patient_phone: pat?.mobileNo ?? '',
    patient_gender: pat?.gender ?? '',
    patient_age: pat?.age == null ? null : Number(pat.age),
    appointment_date: appt?.date ? appt.date.toISOString().slice(0, 10) : null,
    appointment_time: appt?.time ?? null,
    appointment_type: appt?.appointment_type ?? null,
  }
}

export async function getPrescriptionByIdForRole(input: {
  prescriptionId: number
  hospitalId: number
  userId: number
  role: 'doctor' | 'patient'
}): Promise<StructuredPrescriptionRecord | null> {
  await ensurePrescriptionsTable()
  const ownerCol = input.role === 'doctor' ? 'doctor_id' : 'patient_id'
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      id: number
      appointment_id: number
      hospital_id: number
      doctor_id: number
      patient_id: number
      diagnosis: string | null
      consultation_notes: string | null
      follow_up_date: Date | null
      medicines: unknown
      advice: string | null
      pdf_url: string | null
      created_at: Date | null
      updated_at: Date | null
    }>
  >(
    `SELECT * FROM doctor_prescriptions
      WHERE id = $1 AND hospital_id = $2 AND ${ownerCol} = $3
      LIMIT 1`,
    input.prescriptionId,
    input.hospitalId,
    input.userId
  )
  if (rows.length > 0) {
    return hydratePrescriptionRow(rows[0])
  }

  // Fallback: caller may have passed appointment_id if structured row was saved there or legacy text exists
  const byAppt = await getPrescriptionByAppointmentForRole({
    appointmentId: input.prescriptionId,
    hospitalId: input.hospitalId,
    userId: input.userId,
    role: input.role,
  })
  return byAppt
}

export async function getPrescriptionByAppointmentForRole(input: {
  appointmentId: number
  hospitalId: number
  userId: number
  role: 'doctor' | 'patient'
}): Promise<StructuredPrescriptionRecord | null> {
  await ensurePrescriptionsTable()
  const ownerCol = input.role === 'doctor' ? 'doctor_id' : 'patient_id'
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      id: number
      appointment_id: number
      hospital_id: number
      doctor_id: number
      patient_id: number
      diagnosis: string | null
      consultation_notes: string | null
      follow_up_date: Date | null
      medicines: unknown
      advice: string | null
      pdf_url: string | null
      created_at: Date | null
      updated_at: Date | null
    }>
  >(
    `SELECT * FROM doctor_prescriptions
      WHERE appointment_id = $1 AND hospital_id = $2 AND ${ownerCol} = $3
      LIMIT 1`,
    input.appointmentId,
    input.hospitalId,
    input.userId
  )
  if (rows.length > 0) {
    return hydratePrescriptionRow(rows[0])
  }

  const appt = await prisma.appointment_booking_app_appointments.findFirst({
    where: {
      id: input.appointmentId,
      hospital_id: input.hospitalId,
      ...(input.role === 'doctor' ? { doctor_id: input.userId } : { patient_id: input.userId }),
    },
  })
  if (!appt || !appt.prescription_by_doctor?.trim()) return null

  return hydratePrescriptionRow({
    id: appt.id,
    appointment_id: appt.id,
    hospital_id: appt.hospital_id ?? input.hospitalId,
    doctor_id: appt.doctor_id,
    patient_id: appt.patient_id,
    diagnosis: null,
    consultation_notes: appt.prescription_by_doctor,
    follow_up_date: null,
    medicines: [],
    advice: null,
    pdf_url: `/api/v1/patient/prescriptions/${appt.id}/download`,
    prescription_file_url: extractUploadedUrl(appt.prescription_by_doctor),
    created_at: appt.updatedAt ?? appt.createdAt ?? null,
    updated_at: appt.updatedAt ?? null,
  })
}

function pdfSafe(text: string | null | undefined): string {
  if (!text) return ''
  return text.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim()
}

function wrapText(text: string, maxChars: number): string[] {
  const words = pdfSafe(text).split(' ').filter(Boolean)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars) {
      if (cur) lines.push(cur)
      cur = w
    } else {
      cur = cur ? `${cur} ${w}` : w
    }
  }
  if (cur) lines.push(cur)
  return lines.length > 0 ? lines : ['']
}

export async function buildPrescriptionPdfBuffer(rx: StructuredPrescriptionRecord): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([595.28, 841.89]) // A4
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const { width, height } = page.getSize()

  let y = height - 48
  const left = 42

  // Header
  page.drawText(pdfSafe(rx.hospital_name).toUpperCase(), {
    x: left,
    y,
    size: 15,
    font: bold,
    color: rgb(0.06, 0.25, 0.45),
  })
  y -= 16
  if (rx.hospital_address) {
    page.drawText(pdfSafe(rx.hospital_address).slice(0, 95), { x: left, y, size: 9, font, color: rgb(0.35, 0.35, 0.4) })
    y -= 13
  }
  if (rx.hospital_phone) {
    page.drawText(`Phone: ${pdfSafe(rx.hospital_phone)}`, { x: left, y, size: 9, font, color: rgb(0.35, 0.35, 0.4) })
    y -= 13
  }

  y -= 6
  page.drawLine({ start: { x: left, y }, end: { x: width - left, y }, thickness: 1, color: rgb(0.8, 0.85, 0.9) })
  y -= 20

  // Doctor & Appointment Meta
  page.drawText(`Doctor: ${pdfSafe(rx.doctor_name)}`, { x: left, y, size: 11, font: bold, color: rgb(0.1, 0.1, 0.1) })
  if (rx.doctor_qualification) {
    page.drawText(pdfSafe(rx.doctor_qualification).slice(0, 50), { x: left + 250, y, size: 9, font, color: rgb(0.3, 0.3, 0.35) })
  }
  y -= 16

  page.drawText(
    `Patient: ${pdfSafe(rx.patient_name)}   Age/Gender: ${rx.patient_age ?? '-'} / ${pdfSafe(rx.patient_gender || '-')}`,
    { x: left, y, size: 10, font }
  )
  y -= 14
  page.drawText(
    `Appointment #${rx.appointment_id} (${pdfSafe(rx.appointment_type || 'Consultation')})   Date: ${rx.appointment_date ?? '-'} ${pdfSafe(rx.appointment_time || '')}`,
    { x: left, y, size: 9, font, color: rgb(0.3, 0.3, 0.35) }
  )
  y -= 18
  page.drawLine({ start: { x: left, y }, end: { x: width - left, y }, thickness: 0.75, color: rgb(0.85, 0.85, 0.88) })
  y -= 22

  if (rx.diagnosis) {
    page.drawText('Diagnosis:', { x: left, y, size: 10.5, font: bold })
    y -= 14
    for (const line of wrapText(rx.diagnosis, 88)) {
      page.drawText(line, { x: left + 10, y, size: 10, font })
      y -= 13
    }
    y -= 6
  }

  page.drawText('Rx (Medicines)', { x: left, y, size: 11, font: bold, color: rgb(0.06, 0.25, 0.45) })
  y -= 16
  if (rx.medicines.length === 0) {
    page.drawText('See consultation notes below.', { x: left + 10, y, size: 9.5, font, color: rgb(0.4, 0.4, 0.4) })
    y -= 15
  } else {
    rx.medicines.forEach((m, idx) => {
      const summary = [m.name, m.dosage, m.frequency, m.duration].filter(Boolean).join('  |  ')
      page.drawText(`${idx + 1}. ${pdfSafe(summary).slice(0, 88)}`, { x: left + 8, y, size: 10, font: bold })
      y -= 13
      if (m.instructions) {
        for (const line of wrapText(`Instructions: ${m.instructions}`, 82)) {
          page.drawText(line, { x: left + 22, y, size: 9, font, color: rgb(0.3, 0.3, 0.35) })
          y -= 12
        }
      }
      y -= 4
    })
  }

  if (rx.consultation_notes) {
    y -= 8
    page.drawText('Consultation Notes:', { x: left, y, size: 10.5, font: bold })
    y -= 14
    for (const rawLine of rx.consultation_notes.split('\n')) {
      for (const line of wrapText(rawLine, 88)) {
        if (y < 60) break
        page.drawText(line, { x: left + 10, y, size: 9.5, font })
        y -= 13
      }
    }
  }

  if (rx.advice && y > 80) {
    y -= 8
    page.drawText('Advice:', { x: left, y, size: 10.5, font: bold })
    y -= 14
    for (const line of wrapText(rx.advice, 88)) {
      if (y < 60) break
      page.drawText(line, { x: left + 10, y, size: 9.5, font })
      y -= 13
    }
  }

  if (rx.follow_up_date && y > 60) {
    y -= 8
    page.drawText(`Follow-up Date: ${rx.follow_up_date}`, { x: left, y, size: 10, font: bold, color: rgb(0.06, 0.25, 0.45) })
  }

  page.drawText(`Prescription ID: RX-${rx.id}   Generated electronically by Appstromed SaaS`, {
    x: left,
    y: 28,
    size: 8,
    font,
    color: rgb(0.45, 0.45, 0.5),
  })

  return pdf.save()
}
