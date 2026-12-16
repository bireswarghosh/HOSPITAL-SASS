import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { CASE_CASTS, ph } from '@/lib/pg'

const CASE_COLUMNS = [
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
]

function getSessionYear(d: Date = new Date()): string {
  const m = d.getMonth() + 1
  const yy = String(d.getFullYear()).slice(-2)
  const next = String(d.getFullYear() + 1).slice(-2)
  const prev = String(d.getFullYear() - 1).slice(-2)
  return m >= 4 ? `${yy}-${next}` : `${prev}-${yy}`
}

function toISODateString(value: unknown): string | null {
  if (!value) return null
  const s = String(value)
  return s.length >= 10 ? s.slice(0, 10) : s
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

async function generateCaseId(tenantId: number): Promise<string> {
  const sessionYr = getSessionYear()
  const rows = await prisma.$queryRawUnsafe<{ CaseId: string }[]>(
    `SELECT "CaseId" FROM "case01" WHERE "hospital_id" = $1::integer AND "CaseId" LIKE $2 ORDER BY "CaseId" DESC LIMIT 1`,
    tenantId,
    `%/${sessionYr}`
  )
  let nextNum = 1
  if (rows.length > 0) {
    const prefix = rows[0].CaseId.split('/')[0]
    const parsed = parseInt(prefix, 10)
    if (!Number.isNaN(parsed)) nextNum = parsed + 1
  }
  return `${String(nextNum).padStart(6, '0')}/${sessionYr}`
}

async function attachReceiptTotals(
  rows: Record<string, unknown>[],
  hospitalId: number
): Promise<Record<string, unknown>[]> {
  const caseIds = [...new Set(rows.map((r) => r.CaseId).filter((id): id is string => Boolean(id)))]
  if (caseIds.length === 0) return rows
  const placeholders = caseIds.map((_, i) => `$${i + 2}`).join(',')
  const receipts = await prisma.$queryRawUnsafe<{ ReffId: string; Amount: number | null; DiscAmt: number | null }[]>(
    `SELECT "ReffId", "Amount", "DiscAmt"
     FROM "moneyreceipt01"
     WHERE "hospital_id" = $1::integer AND "ReffId" IN (${placeholders})
     ORDER BY "ReffId" ASC, "ReceiptDate" ASC NULLS LAST, "ReceiptTime" ASC NULLS LAST, "ReceiptId" ASC`,
    hospitalId,
    ...caseIds
  )
  const map = new Map<string, { paid: number; disc: number; seenFirst: boolean }>()
  for (const r of receipts) {
    const entry = map.get(r.ReffId) ?? { paid: 0, disc: 0, seenFirst: false }
    entry.paid += Number(r.Amount ?? 0)
    if (entry.seenFirst) {
      entry.disc += Number(r.DiscAmt ?? 0)
    } else {
      entry.seenFirst = true
    }
    map.set(r.ReffId, entry)
  }
  return rows.map((row) => {
    const m = map.get(String(row.CaseId)) ?? { paid: 0, disc: 0 }
    return { ...row, ReceiptPaid: m.paid, ReceiptDiscount: m.disc }
  })
}

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10) || 20))
  const search = searchParams.get('search')?.trim()
  const patientName = searchParams.get('patientName')?.trim()
  const phone = searchParams.get('phone')?.trim()
  // LaboratoryQuery sends CaseNo twice (manual + barcode); both are ORed,
  // mirroring the legacy lab-query backend.
  const caseNos = searchParams.getAll('caseNo').map((s) => s.trim()).filter(Boolean)
  const legacyCaseNo = searchParams.get('CaseNo')?.trim()
  if (legacyCaseNo) caseNos.push(legacyCaseNo)
  const doctorId = searchParams.get('doctorId')
  const doctorNames = (searchParams.get('doctorName') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const agentNames = (searchParams.get('agentName') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const testNames = (searchParams.get('testName') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const subDepartmentIds = (searchParams.get('subDepartmentId') ?? '')
    .split(',')
    .map((s) => toInt(s.trim()))
    .filter((n): n is number => n !== null)
  const fromDate = searchParams.get('fromDate')
  const toDate = searchParams.get('toDate')

  const conditions: string[] = [`c."hospital_id" = $1::integer`]
  const params: unknown[] = [tenant.hospitalId]

  let idx = 2
  if (search) {
    const searchConds: string[] = []
    ;['CaseId', 'PatientName', 'PatientId', 'Phone', 'MobileNo', 'CardNo', 'CaseNo'].forEach((col) => {
      params.push(`%${search}%`)
      searchConds.push(`c."${col}" ILIKE $${idx}`)
      idx += 1
    })
    conditions.push(`(${searchConds.join(' OR ')})`)
  }
  const cardNo = searchParams.get('cardNo')?.trim()
  if (cardNo) {
    params.push(`%${cardNo}%`)
    conditions.push(`c."CardNo" ILIKE $${idx}`)
    idx += 1
  }
  if (patientName) {
    params.push(`%${patientName}%`)
    conditions.push(`c."PatientName" ILIKE $${idx}`)
    idx += 1
  }
  if (phone) {
    params.push(`%${phone}%`, `%${phone}%`)
    conditions.push(`(c."Phone" ILIKE $${idx} OR c."MobileNo" ILIKE $${idx + 1})`)
    idx += 2
  }
  if (caseNos.length > 0) {
    const ors: string[] = []
    for (const q of caseNos) {
      params.push(`%${q}%`)
      ors.push(`(c."CaseNo" ILIKE $${idx} OR c."CaseId" ILIKE $${idx})`)
      idx += 1
    }
    conditions.push(`(${ors.join(' OR ')})`)
  }
  if (doctorId) {
    params.push(toInt(doctorId))
    conditions.push(`c."DoctorId" = $${idx}::integer`)
    idx += 1
  }
  if (doctorNames.length > 0) {
    const ors: string[] = []
    for (const name of doctorNames) {
      params.push(`%${name}%`)
      ors.push(`d."Doctor" ILIKE $${idx}`)
      idx += 1
    }
    conditions.push(`(${ors.join(' OR ')})`)
  }
  if (agentNames.length > 0) {
    const ors: string[] = []
    for (const name of agentNames) {
      params.push(`%${name}%`)
      ors.push(`a."Agent" ILIKE $${idx}`)
      idx += 1
    }
    conditions.push(`(${ors.join(' OR ')})`)
  }
  if (testNames.length > 0 || subDepartmentIds.length > 0) {
    // Same semantics as legacy lab-query's testName/subDepartmentId: the
    // case must have at least one detail line matching ANY of the values.
    const ors: string[] = []
    for (const name of testNames) {
      params.push(`%${name}%`)
      ors.push(`t."Test" ILIKE $${idx}`)
      idx += 1
    }
    for (const id of subDepartmentIds) {
      params.push(id)
      ors.push(`t."SubDepartmentId" = $${idx}::integer`)
      idx += 1
    }
    conditions.push(
      `EXISTS (SELECT 1 FROM "casedtl01" cd LEFT JOIN "test" t ON cd."TestId"::int = t."TestId" AND t."hospital_id" = cd."hospital_id" WHERE cd."CaseId" = c."CaseId" AND cd."hospital_id" = c."hospital_id" AND (${ors.join(' OR ')}))`
    )
  }
  if (fromDate) {
    params.push(`${toISODateString(fromDate)} 00:00:00`)
    conditions.push(`c."CaseDate" >= $${idx}::timestamp`)
    idx += 1
  }
  if (toDate) {
    params.push(`${toISODateString(toDate)} 23:59:59`)
    conditions.push(`c."CaseDate" <= $${idx}::timestamp`)
    idx += 1
  }

  const where = conditions.join(' AND ')
  const totalRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
    `SELECT COUNT(*) AS total FROM "case01" c WHERE ${where}`,
    ...params
  )
  const total = Number(totalRows[0]?.total ?? 0)

  params.push(limit)
  const limitIdx = idx
  idx += 1
  params.push((page - 1) * limit)
  const offsetIdx = idx

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT c.*, d."Doctor" AS "DoctorName", a."Agent" AS "AgentName",
            EXISTS(SELECT 1 FROM "fb" f WHERE f."ReffId" = c."AdmitionId" AND f."hospital_id" = c."hospital_id")::int AS "clearedViaFB"
     FROM "case01" c
     LEFT JOIN "doctormaster" d ON c."DoctorId" = d."DoctorId" AND d."hospital_id" = c."hospital_id"
     LEFT JOIN "agent" a ON c."AgentId" = a."AgentId" AND a."hospital_id" = c."hospital_id"
     WHERE ${where}
     ORDER BY c."CaseDate" DESC, c."CaseTime" DESC NULLS LAST
     LIMIT $${limitIdx}::integer OFFSET $${offsetIdx}::integer`,
    ...params
  )

  const data = await attachReceiptTotals(rows, tenant.hospitalId)
  await attachTestCounts(data, tenant.hospitalId)
  return NextResponse.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
}

/**
 * Fills each row's `TestCount` in one batched query instead of a per-row
 * correlated subquery. The count is scoped to the tenant, and the query only
 * touches the CaseIds on the current page, so it stays fast on large tables.
 */
async function attachTestCounts(
  rows: Record<string, unknown>[],
  hospitalId: number
): Promise<void> {
  const caseIds = [...new Set(rows.map((r) => r.CaseId).filter((id): id is string => Boolean(id)))]
  if (caseIds.length === 0) return
  const placeholders = caseIds.map((_, i) => `$${i + 2}`).join(',')
  const counts = await prisma.$queryRawUnsafe<{ CaseId: string; cnt: number }[]>(
    `SELECT cd."CaseId", COUNT(*)::int AS cnt
     FROM "casedtl01" cd
     WHERE cd."hospital_id" = $1::integer AND cd."CaseId" IN (${placeholders})
     GROUP BY cd."CaseId"`,
    hospitalId,
    ...caseIds
  )
  const map = new Map(counts.map((c) => [c.CaseId, Number(c.cnt) || 0]))
  for (const row of rows) {
    row.TestCount = map.get(String(row.CaseId)) ?? 0
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  if (!String(body.PatientName || '').trim()) {
    return NextResponse.json({ success: false, message: 'PatientName is required' }, { status: 400 })
  }

  const caseId = await generateCaseId(tenant.hospitalId)
  const sessionYr = caseId.split('/')[1]
  const prefix = String(body.patientType || 'OP')
  const seq = caseId.split('/')[0]

  const data: Record<string, unknown> = { ...body }
  delete data.patientType
  data.CaseId = caseId
  data.CaseS = data.CaseS || sessionYr
  data.CaseNo = data.CaseNo || `${prefix}/${sessionYr.replace('-', '')}/${seq}`
  data.PatientId = data.PatientId || `${prefix}/${sessionYr.replace('-', '')}/${seq}`
  data.PatientS = data.PatientS || '1'
  data.UserId = toInt(data.UserId) ?? session.userId
  data.ValueEntryBy = toInt(data.ValueEntryBy) ?? session.userId
  data.CaseDate = data.CaseDate ? fromISO(data.CaseDate) : new Date()
  data.hospital_id = tenant.hospitalId

  const columns: string[] = []
  const placeholders: string[] = []
  const values: unknown[] = []
  let p = 1
  for (const key of Object.keys(data)) {
    if (!CASE_COLUMNS.includes(key) && key !== 'CaseId' && key !== 'hospital_id' && key !== 'CaseDate') continue
    columns.push(`"${key}"`)
    placeholders.push(ph(p, key, CASE_CASTS))
    values.push(normalizeValue(key, data[key]))
    p += 1
  }

  await prisma.$executeRawUnsafe(
    `INSERT INTO "case01" (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`,
    ...values.map((v) => (v === undefined ? null : v))
  )

  const created = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT * FROM "case01" WHERE "CaseId" = $1 AND "hospital_id" = $2::integer`,
    caseId,
    tenant.hospitalId
  )
  return NextResponse.json({ success: true, message: 'Case created successfully', data: created[0] }, { status: 201 })
}

function fromISO(value: unknown): Date {
  const d = new Date(value as string)
  return Number.isNaN(d.getTime()) ? new Date() : d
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