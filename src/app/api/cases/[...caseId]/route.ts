import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { toJsonSafe } from '@/lib/json-safe'
import { CDTL_CASTS, CASE_CASTS, ph } from '@/lib/pg'

const CASE_COLUMNS = new Set([
  'CaseTime', 'CaseDate', 'CaseP', 'CaseNo', 'CaseS', 'PatientP', 'PatientId', 'PatientS',
  'PatientName', 'Add1', 'Add2', 'Add3', 'Phone', 'Email', 'Age', 'AgeType', 'Sex', 'AgentId',
  'DoctorId', 'BookingId', 'UserId', 'DeliveryDate', 'OnDelivery', 'AfterDelivery', 'Total',
  'ServiceChg', 'Desc', 'DescAmt', 'Amount', 'GrossAmt', 'CTestAmt', 'Balance', 'PaymentType',
  'CollectorId', 'CompanyId', 'ReportDate', 'PathologistId', 'LabId', 'BillId', 'Advance',
  'Clearing', 'ClearingDate', 'Remarks', 'CancelTest', 'CancelDate', 'CancelR',
  'PathologistId1', 'PathologistId2', 'PathologistId3', 'AdmitionYN', 'AdmitionId', 'SlipNo',
  'BankName', 'ChequeNo', 'Narration', 'Referance', 'DispCode', 'EmpCode', 'SubCompanyId',
  'AreaId', 'AdmDate', 'NrHome', 'RelsDate', 'EmpName', 'PPr', 'MonthId', 'OutSideSmple', 'IP',
  'PatientDisc', 'ApprovNo', 'ValueEntryBy', 'CN', 'OPDYN', 'OPDID', 'CardNo', 'FName', 'CHM',
  'CHF', 'req', 'AddPort', 'MobileNo', 'CollDt', 'CollTime', 'AgeD', 'AgeTypeD', 'Area',
  'Collector', 'CollectorDate', 'WFPathologistId1', 'WFPathologistId2', 'WFPathologistId3',
  'reportdone', 'DueBillPrint', 'PrintYN',
])

const DETAIL_FIELDS = [
  'CaseId', 'TestId', 'Rate', 'Remarks', 'DeliveryDate', 'DeliveryTime', 'ReportDate',
  'PathologistId', 'ValueEntry', 'Delivery', 'DeliveryDt', 'CancelTast', 'LabId', 'Profile',
  'SlNo', 'PrintUser', 'LISData', 'CollDate', 'CollTime', 'PPBarCode', 'Approve',
  'ApprovedPathologist', 'ApproveDate', 'ProfileID', 'LabRcptDate', 'LabRcptTime', 'ReportTime',
  'LabSlNo', 'Checked', 'Printed', 'reported', 'ComYN',
]

type Ctx = { params: Promise<{ caseId: string[] }> }

function parse(segments: string[]): { id: string; action: 'case' | 'tests' } {
  if (segments[segments.length - 1] === 'tests') {
    return { id: segments.slice(0, -1).join('/'), action: 'tests' }
  }
  return { id: segments.join('/'), action: 'case' }
}

function toNum(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isNaN(n) ? null : n
}

function toInt(value: unknown): number | null {
  const n = toNum(value)
  return n === null ? null : Math.trunc(n)
}

export async function GET(_request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { caseId: segments } = await context.params
  const { id: caseId, action } = parse(segments)

  if (action === 'tests') {
    // Same enrichment as the single-case action below (TestName, DescFormat,
    // html_content, SubDepartmentId): LaboratoryQuery's test/subdept filters
    // and its descriptive/blood branches depend on these columns.
    const details = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT cd.*, t."Test" AS "TestName", t."DescFormat", t."html_content", t."SubDepartmentId"
       FROM "casedtl01" cd
       LEFT JOIN "test" t ON cd."TestId"::int = t."TestId" AND t."hospital_id" = cd."hospital_id"
       WHERE cd."CaseId" = $1 AND cd."hospital_id" = $2::integer ORDER BY cd."SlNo" NULLS LAST`,
      caseId,
      tenant.hospitalId
    )
    return NextResponse.json({ success: true, data: toJsonSafe(details) })
  }

  const cases = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT c.*, d."Doctor" AS "DoctorName",
            EXISTS(SELECT 1 FROM "fb" f WHERE f."ReffId" = c."AdmitionId" AND f."hospital_id" = c."hospital_id")::int AS "clearedViaFB"
     FROM "case01" c
     LEFT JOIN "doctormaster" d ON c."DoctorId" = d."DoctorId" AND d."hospital_id" = c."hospital_id"
     WHERE c."CaseId" = $1 AND c."hospital_id" = $2::integer`,
    caseId,
    tenant.hospitalId
  )
  if (cases.length === 0) {
    return NextResponse.json({ success: false, message: 'Case not found' }, { status: 404 })
  }

  const details = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT cd.*, t."Test" AS "TestName", t."DescFormat", t."html_content", t."SubDepartmentId"
     FROM "casedtl01" cd
     LEFT JOIN "test" t ON cd."TestId"::int = t."TestId" AND t."hospital_id" = cd."hospital_id"
     WHERE cd."CaseId" = $1 AND cd."hospital_id" = $2::integer ORDER BY cd."SlNo" NULLS LAST`,
    caseId,
    tenant.hospitalId
  )

  const receipts = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "moneyreceipt01"
     WHERE "ReffId" = $1 AND "hospital_id" = $2::integer
     ORDER BY "ReceiptDate" ASC NULLS LAST, "ReceiptTime" ASC NULLS LAST, "ReceiptId" ASC`,
    caseId,
    tenant.hospitalId
  )

  const receiptPaid = receipts.reduce((s, r) => s + Number(r.Amount ?? 0), 0)
  // Only 2nd+ receipt discounts (idx >= 1) reduce GrossAmt further; MR #1 discount is already in GrossAmt.
  const receiptDiscount = receipts.slice(1).reduce((s, r) => s + Number(r.DiscAmt ?? 0), 0)

  return NextResponse.json({
    success: true,
    data: toJsonSafe({
      ...cases[0],
      ReceiptPaid: receiptPaid,
      ReceiptDiscount: receiptDiscount,
      tests: details,
      receipts,
    }),
  })
}

export async function POST(request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { caseId: segments } = await context.params
  if (segments[segments.length - 1] === 'whatsapp') {
    return sendCaseWhatsApp(segments.slice(0, -1).join('/'), tenant.hospitalId)
  }
  const { id: caseId, action } = parse(segments)
  if (action !== 'tests') {
    return NextResponse.json({ success: false, message: 'Use POST /api/cases to create a case' }, { status: 400 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  if (!Array.isArray(body)) {
    return NextResponse.json({ success: false, message: 'Expected an array of test detail rows' }, { status: 400 })
  }
  const items = body as Record<string, unknown>[]

  const existing = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT COUNT(*) AS n FROM "case01" WHERE "CaseId" = $1 AND "hospital_id" = $2::integer`,
    caseId,
    tenant.hospitalId
  )
  if (Number(existing[0]?.n ?? 0) === 0) {
    return NextResponse.json({ success: false, message: 'Case not found' }, { status: 404 })
  }

  await prisma.$executeRawUnsafe(
    `DELETE FROM "casedtl01" WHERE "CaseId" = $1 AND "hospital_id" = $2::integer`,
    caseId,
    tenant.hospitalId
  )
  await prisma.$executeRawUnsafe(
    `DELETE FROM "case_bill_dtl" WHERE "CaseId" = $1 AND "hospital_id" = $2::integer`,
    caseId,
    tenant.hospitalId
  )

  let slNo = 1
  for (const rec of items) {
    const row: Record<string, unknown> = {}
    for (const key of Object.keys(rec)) {
      if (!DETAIL_FIELDS.includes(key)) continue
      row[key] = toVal(key, rec[key])
    }
    row.CaseId = caseId
    row.hospital_id = tenant.hospitalId
    if (row.SlNo === null || row.SlNo === undefined) row.SlNo = slNo
    if (!row.PrintUser) row.PrintUser = String(session.userId)
    const curSl = Number(row.SlNo ?? slNo)
    slNo += 1

    const cols = Object.keys(row)
    const phs = cols.map((c, i) => ph(i + 1, c, CDTL_CASTS)).join(', ')
    await prisma.$executeRawUnsafe(
      `INSERT INTO "casedtl01" ("${cols.join('", "')}") VALUES (${phs})`,
      ...cols.map((c) => row[c])
    )

    // Legacy CaseEntry mirrors every test row into `case_bill_dtl` as well
    const netRate = rec.NetRate !== undefined && rec.NetRate !== null ? String(rec.NetRate) : String(row.Rate ?? '0')
    await prisma.$executeRawUnsafe(
      `INSERT INTO "case_bill_dtl" ("CaseId", "TestId", "Rate", "NetRate", "DeliveryDate", "DeliveryTime", "CancelTast", "Profile", "ComYN", "SlNo", "hospital_id")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::integer)`,
      caseId,
      row.TestId != null ? String(row.TestId) : null,
      row.Rate != null ? String(row.Rate) : '0',
      netRate,
      rec.DeliveryDate ? String(rec.DeliveryDate).slice(0, 10) : null,
      row.DeliveryTime != null ? String(row.DeliveryTime) : null,
      row.CancelTast != null ? String(row.CancelTast) : '2',
      row.Profile != null ? String(row.Profile) : 'N',
      row.ComYN != null ? String(row.ComYN) : 'N',
      String(curSl),
      tenant.hospitalId
    )
  }

  return NextResponse.json({ success: true, message: `Saved ${items.length} test detail row(s) for case ${caseId}` }, { status: 201 })
}

export async function PUT(request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { caseId: segments } = await context.params
  const { id: caseId, action } = parse(segments)
  if (action !== 'case') {
    return NextResponse.json({ success: false, message: 'Invalid route' }, { status: 400 })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const sets: string[] = []
  const values: unknown[] = []
  let p = 1
  for (const key of Object.keys(body)) {
    if (key === 'CaseId' || key === 'hospital_id' || !CASE_COLUMNS.has(key)) continue
    sets.push(`"${key}" = ${ph(p, key, CASE_CASTS)}`)
    values.push(normalizeValue(key, body[key]))
    p += 1
  }
  if (sets.length === 0) {
    return NextResponse.json({ success: false, message: 'No updatable fields provided' }, { status: 400 })
  }
  values.push(caseId)
  values.push(tenant.hospitalId)

  const result = await prisma.$executeRawUnsafe(
    `UPDATE "case01" SET ${sets.join(', ')} WHERE "CaseId" = $${p} AND "hospital_id" = $${p + 1}::integer`,
    ...values
  )
  if (result === 0) {
    return NextResponse.json({ success: false, message: 'Case not found' }, { status: 404 })
  }

  const updated = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "case01" WHERE "CaseId" = $1 AND "hospital_id" = $2::integer`,
    caseId,
    tenant.hospitalId
  )
  return NextResponse.json({ success: true, message: 'Case updated successfully', data: toJsonSafe(updated[0]) })
}

export async function DELETE(_request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { caseId: segments } = await context.params
  const { id: caseId, action } = parse(segments)
  if (action === 'tests') {
    await prisma.$executeRawUnsafe(
      `DELETE FROM "casedtl01" WHERE "CaseId" = $1 AND "hospital_id" = $2::integer`,
      caseId,
      tenant.hospitalId
    )
    await prisma.$executeRawUnsafe(
      `DELETE FROM "case_bill_dtl" WHERE "CaseId" = $1 AND "hospital_id" = $2::integer`,
      caseId,
      tenant.hospitalId
    )
    return NextResponse.json({ success: true, message: `Removed all test details for case ${caseId}` })
  }

  const receipts = await prisma.$queryRawUnsafe<{ ReceiptId: string }[]>(
    `SELECT "ReceiptId" FROM "moneyreceipt01" WHERE "ReffId" = $1 AND "hospital_id" = $2::integer`,
    caseId,
    tenant.hospitalId
  )
  if (receipts.length > 0) {
    return NextResponse.json({ success: false, message: `Delete receipts (${receipts.length}) before deleting this case (ReffId=${caseId})` }, { status: 409 })
  }

  const result = await prisma.$executeRawUnsafe(
    `DELETE FROM "case01" WHERE "CaseId" = $1 AND "hospital_id" = $2::integer`,
    caseId,
    tenant.hospitalId
  )
  if (result === 0) {
    return NextResponse.json({ success: false, message: 'Case not found' }, { status: 404 })
  }
  await prisma.$executeRawUnsafe(
    `DELETE FROM "casedtl01" WHERE "CaseId" = $1 AND "hospital_id" = $2::integer`,
    caseId,
    tenant.hospitalId
  )
  await prisma.$executeRawUnsafe(
    `DELETE FROM "case_bill_dtl" WHERE "CaseId" = $1 AND "hospital_id" = $2::integer`,
    caseId,
    tenant.hospitalId
  )

  return NextResponse.json({ success: true, message: 'Case deleted successfully' })
}

function toVal(key: string, value: unknown): unknown {
  if (value === null || value === undefined || value === '') return null
  if (['TestId', 'PathologistId', 'SlNo', 'LabId', 'ProfileID', 'LabSlNo', 'Checked', 'Printed', 'reported'].includes(key)) {
    const n = Number(value)
    return Number.isNaN(n) ? null : Math.trunc(n)
  }
  if (['Rate', 'CancelTast'].includes(key)) {
    return String(value)
  }
  const s = String(value)
  if (key.includes('Date')) {
    const d = new Date(s)
    if (!Number.isNaN(d.getTime())) return d
  }
  return s
}

function normalizeValue(col: string, value: unknown): unknown {
  if (value === null || value === undefined || value === '') return null
  if (['AgentId', 'DoctorId', 'UserId', 'CollectorId', 'CompanyId', 'PathologistId', 'PathologistId1',
    'PathologistId2', 'PathologistId3', 'LabId', 'SubCompanyId', 'AreaId', 'SlipNo', 'ValueEntryBy',
    'AddPort', 'CN', 'CHM', 'CHF', 'WFPathologistId1', 'WFPathologistId2', 'WFPathologistId3',
    'reportdone', 'DueBillPrint', 'PrintYN', 'CancelTest'].includes(col)) {
    return toInt(value)
  }
  if (['Age', 'Total', 'ServiceChg', 'Desc', 'DescAmt', 'Amount', 'GrossAmt', 'CTestAmt', 'Balance',
    'Advance', 'PatientDisc', 'AgeD'].includes(col)) {
    return toNum(value)
  }
  if (['CaseDate', 'DeliveryDate', 'ReportDate', 'ClearingDate', 'CancelDate', 'CollDt'].includes(col)) {
    const d = fromISO(value)
    return d
  }
  return String(value)
}

function fromISO(value: unknown): Date {
  const d = new Date(value as string)
  return Number.isNaN(d.getTime()) ? new Date() : d
}

/**
 * Case payment receipt over WhatsApp, ported from legacy `CaseList.jsx`
 * `sendCaseWhatsApp` (template `payment_received` with patient / amount /
 * case-no / case-date body parameters).
 *
 * Like the test-estimate WhatsApp route this is DELIBERATELY DISABLED unless
 * `WHATSAPP_SEND_ENABLED=true`, and it delegates to the same upstream Node
 * backend (`{WHATSAPP_API_BASE}/api/v1/whatsapp-new/send`) which owns the
 * gateway credentials. The message is built here from the case row, never
 * taken from the client.
 */
const WHATSAPP_SEND_ENABLED = process.env.WHATSAPP_SEND_ENABLED === 'true'
const WHATSAPP_API_BASE = (process.env.WHATSAPP_API_BASE ?? 'http://localhost:5000').replace(/\/+$/, '')

async function sendCaseWhatsApp(caseId: string, hospitalId: number) {
  if (!WHATSAPP_SEND_ENABLED) {
    return NextResponse.json(
      {
        success: false,
        code: 'WHATSAPP_DISABLED',
        message: 'WhatsApp sending is turned off. Set WHATSAPP_SEND_ENABLED=true to enable it, then try again.',
      },
      { status: 503 }
    )
  }

  const cases = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT "CaseId", "CaseNo", "CaseDate", "PatientName", "Phone", "Total"
     FROM "case01" WHERE "CaseId" = $1 AND "hospital_id" = $2::integer`,
    caseId,
    hospitalId
  )
  if (cases.length === 0) {
    return NextResponse.json({ success: false, message: 'Case not found' }, { status: 404 })
  }
  const c = cases[0]

  let digits = String(c.Phone ?? '').replace(/\D/g, '')
  if (!digits) {
    return NextResponse.json({ success: false, message: 'No phone number for this patient.' }, { status: 400 })
  }
  if (digits.length === 10) digits = `91${digits}`

  const patientName = String(c.PatientName ?? 'Patient')
  const amount = String(c.Total ?? '0')
  const caseNo = String(c.CaseNo ?? 'N/A')
  const caseDate = c.CaseDate ? String(c.CaseDate).slice(0, 10) : new Date().toISOString().split('T')[0]

  try {
    const upstream = await fetch(`${WHATSAPP_API_BASE}/api/v1/whatsapp-new/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contact_no: digits,
        messageType: 'template',
        templateName: 'payment_received',
        templateComponents: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: patientName },
              { type: 'text', text: amount },
              { type: 'text', text: caseNo },
              { type: 'text', text: caseDate },
            ],
          },
        ],
        recipientRole: 'patient',
        recipientName: patientName,
      }),
      signal: AbortSignal.timeout(60_000),
      cache: 'no-store',
    })

    const raw = await upstream.text()
    let payload: unknown = raw
    try {
      payload = JSON.parse(raw)
    } catch {
      // Upstream returned non-JSON; surface it as text below.
    }

    if (!upstream.ok) {
      console.error(`case whatsapp upstream ${upstream.status} for ${digits}:`, raw.slice(0, 500))
      return NextResponse.json(
        { success: false, message: 'WhatsApp gateway rejected the message', detail: payload },
        { status: 502 }
      )
    }

    return NextResponse.json({ success: true, message: `WhatsApp sent to ${patientName}!`, data: payload })
  } catch (e) {
    const err = e as Error
    console.error('case whatsapp error:', err)
    const timedOut = err.name === 'TimeoutError' || err.name === 'AbortError'
    return NextResponse.json(
      {
        success: false,
        message: timedOut ? 'The WhatsApp gateway did not respond in time. Please try again.' : (err.message ?? 'Server error'),
      },
      { status: timedOut ? 504 : 500 }
    )
  }
}