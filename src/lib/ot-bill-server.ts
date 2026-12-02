/**
 * Server-side data resolution for the OT billing invoice.
 *
 * Nothing the browser sends is trusted for a document that gets sent to a
 * patient: the bill, its line items, the doctor names and the OT room name are
 * all re-read here for the caller's hospital.
 */
import { prisma } from '@/lib/prisma'
import type { OtBillPdfData, OtBillPdfDetail, OtBillPdfLookups } from '@/components/ot-billing/ot-bill-pdf'

const MAX_PHONE = 20

export type OtBillPdfBundle = {
  data: OtBillPdfData
  items: OtBillPdfDetail[]
  lookups: OtBillPdfLookups
  patientName: string
  phone: string | null
}

export function normalisePhone(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  const trimmed = String(raw).trim()
  if (!trimmed || trimmed.length > MAX_PHONE) return null
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) return null
  return digits
}

/** Keeps a phone recognisable in logs without printing it in full. */
export function maskPhone(raw: string): string {
  if (raw.length <= 4) return '*'.repeat(raw.length)
  return `${'*'.repeat(raw.length - 4)}${raw.slice(-4)}`
}

export function safeFileName(value: string): string {
  return (
    value
      .replace(/[^\w.-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'invoice'
  )
}

export function stamp(date: Date = new Date()): string {
  return date.toLocaleString('en-IN', { hour12: true })
}

export async function loadOtBillForPdf(
  otBillId: string,
  hospitalId: number
): Promise<OtBillPdfBundle | null> {
  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT b."OtBillId", b."OtBillNo", b."BillDate", b."AdmitionId", b."TotalAmt",
            b."anttype", b."AnesthesiaDocId", b."AnesthesiaAmt",
            b."SergonDocId", b."SergonDocAmt", b."OthersDocId", b."OthersDocAmt",
            b."OTId", b."OTType", b."OTAmt", b."OTHr", b."OTMinit",
            b."Findings" AS "Remarks",
            a."PatientName", a."PhoneNo" AS "Phone"
     FROM "otbill" b
     LEFT JOIN "admition" a ON a."AdmitionId" = b."AdmitionId" AND a."hospital_id" = b."hospital_id"
     WHERE b."OtBillId" = $1 AND b."hospital_id" = $2::integer
     LIMIT 1`,
    otBillId,
    hospitalId
  )
  if (rows.length === 0) return null

  const bill = rows[0]
  const data = bill as unknown as OtBillPdfData & { Phone?: string | null }
  const patientName = String(bill.PatientName ?? '').trim() || 'Patient'

  const [items, doctors, otMasters] = await Promise.all([
    prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT d."OtItemId", d."Rate", d."Unit", d."Qty", d."Amount", d."Package",
              oi."OtItem" AS "OtItemName"
       FROM "otbilldtl" d
       LEFT JOIN "otitem" oi ON oi."OtItemId" = d."OtItemId"
       WHERE d."OtBillId" = $1 AND d."hospital_id" = $2::integer
       ORDER BY d."SlNo" ASC NULLS LAST`,
      otBillId,
      hospitalId
    ),
    prisma.doctormaster.findMany({
      where: { hospital_id: hospitalId },
      select: { DoctorId: true, Doctor: true },
    }),
    prisma.otmaster.findMany({ select: { OtMasterId: true, OtMaster: true } }),
  ])

  const doctorMap = new Map(doctors.map((d) => [d.DoctorId, d.Doctor]))
  const otMasterMap = new Map(otMasters.map((o) => [o.OtMasterId, o.OtMaster]))

  return {
    data,
    items: items as unknown as OtBillPdfDetail[],
    lookups: {
      doctorName: (id) => (id ? (doctorMap.get(Number(id)) ?? '-') : '-'),
      otMasterName: (id) => (id ? (otMasterMap.get(Number(id)) ?? '-') : '-'),
    },
    patientName,
    phone: normalisePhone(bill.Phone),
  }
}
