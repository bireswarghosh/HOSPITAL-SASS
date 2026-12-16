import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { MONEY_CASTS, ph } from '@/lib/pg'

const RECEIPT_COLUMNS = [
  'ReffId', 'ReceiptDate', 'BillAmount', 'Desc', 'DiscAmt', 'Amount', 'CBalAmt', 'BalanceAmt',
  'Remarks', 'UserId', 'TypeofReceipt', 'DiscOtherId', 'DiscChk', 'HeadId', 'ReffType', 'MRType',
  'BankName', 'ChequeNo', 'AgentDiscId', 'TDS', 'AdjAmt', 'CompName', 'Narration', 'ReceiptTime',
  'paymentMethods',
]

function getSessionYear(d: Date = new Date()): string {
  const m = d.getMonth() + 1
  const yy = String(d.getFullYear()).slice(-2)
  const next = String(d.getFullYear() + 1).slice(-2)
  const prev = String(d.getFullYear() - 1).slice(-2)
  return m >= 4 ? `${yy}-${next}` : `${prev}-${yy}`
}

function toISODateString(value: unknown): string {
  const s = String(value ?? '')
  return s.length >= 10 ? s.slice(0, 10) : s
}

async function generateReceiptId(tenantId: number, dateInput?: string): Promise<string> {
  const suffix = getSessionYear(dateInput ? new Date(dateInput) : new Date())
  const rows = await prisma.$queryRawUnsafe<{ ReceiptId: string }[]>(
    `SELECT "ReceiptId" FROM "moneyreceipt01" WHERE "hospital_id" = $1::integer AND "ReceiptId" LIKE $2 ORDER BY "ReceiptId" DESC LIMIT 1`,
    tenantId,
    `%/${suffix}`
  )
  if (rows.length === 0) return `000001/${suffix}`
  const num = parseInt(rows[0].ReceiptId.split('/')[0], 10)
  return `${String((Number.isNaN(num) ? 0 : num) + 1).padStart(6, '0')}/${suffix}`
}

async function updateCaseBalance(reffId: string, hospitalId: number): Promise<void> {
  try {
    const receipts = await prisma.$queryRawUnsafe<{ Amount: number | null; DiscAmt: number | null }[]>(
      `SELECT "Amount", "DiscAmt"
       FROM "moneyreceipt01"
       WHERE "ReffId" = $1 AND "hospital_id" = $2::integer
       ORDER BY "ReceiptDate" ASC NULLS LAST, "ReceiptTime" ASC NULLS LAST, "ReceiptId" ASC`,
      reffId,
      hospitalId
    )
    let paid = 0
    let subsequentDisc = 0
    receipts.forEach((r, idx) => {
      paid += Number(r.Amount ?? 0)
      if (idx >= 1) subsequentDisc += Number(r.DiscAmt ?? 0)
    })
    const cases = await prisma.$queryRawUnsafe<{ GrossAmt: number | null }[]>(
      `SELECT "GrossAmt" FROM "case01" WHERE "CaseId" = $1 AND "hospital_id" = $2::integer`,
      reffId,
      hospitalId
    )
    if (cases.length > 0) {
      const gross = Number(cases[0].GrossAmt ?? 0)
      const balance = Math.max(0, gross - paid - subsequentDisc)
      await prisma.$executeRawUnsafe(
        `UPDATE "case01" SET "Balance" = $1::real WHERE "CaseId" = $2 AND "hospital_id" = $3::integer`,
        balance,
        reffId,
        hospitalId
      )
    }
  } catch {
    // balance rollup must never block receipt operations
  }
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
  const reffId = searchParams.get('ReffId')?.trim()
  const fromDate = searchParams.get('startDate') || searchParams.get('fromDate')
  const toDate = searchParams.get('endDate') || searchParams.get('toDate')
  const isRefund = searchParams.get('isRefund')

  const conditions: string[] = [`m."hospital_id" = $1::integer`]
  const params: unknown[] = [tenant.hospitalId]
  let idx = 2

  if (search) {
    const conds: string[] = []
    ;['ReceiptId', 'ReceiptNo', 'ReffId', 'CompName', 'Narration'].forEach((col) => {
      params.push(`%${search}%`)
      conds.push(`m."${col}" ILIKE $${idx}`)
      idx += 1
    })
    conditions.push(`(${conds.join(' OR ')})`)
  }
  if (reffId) {
    params.push(reffId)
    conditions.push(`m."ReffId" = $${idx}`)
    idx += 1
  }
  if (fromDate) {
    params.push(`${toISODateString(fromDate)} 00:00:00`)
    conditions.push(`m."ReceiptDate" >= $${idx}::timestamp`)
    idx += 1
  }
  if (toDate) {
    params.push(`${toISODateString(toDate)} 23:59:59`)
    conditions.push(`m."ReceiptDate" <= $${idx}::timestamp`)
    idx += 1
  }
  if (isRefund === 'true') {
    conditions.push(`m."Amount" < 0`)
  } else if (isRefund === 'false') {
    conditions.push(`(m."Amount" >= 0 OR m."Amount" IS NULL)`)
  }

  const where = conditions.join(' AND ')
  const totalRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
    `SELECT COUNT(*) AS total FROM "moneyreceipt01" m WHERE ${where}`,
    ...params
  )
  const total = Number(totalRows[0]?.total ?? 0)

  params.push(limit)
  const limitIdx = idx
  idx += 1
  params.push((page - 1) * limit)
  const offsetIdx = idx

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT m.*, c."PatientName", c."Phone", c."DoctorId", c."CaseDate", c."Add1", c."Add2", c."Add3",
            c."Age", c."Sex", c."Total", c."DescAmt" AS "DescAmtCase", c."GrossAmt", c."Balance"
     FROM "moneyreceipt01" m
     LEFT JOIN "case01" c ON m."ReffId" = c."CaseId" AND c."hospital_id" = m."hospital_id"
     WHERE ${where}
     ORDER BY m."ReceiptDate" DESC NULLS LAST, m."ReceiptTime" DESC NULLS LAST
     LIMIT $${limitIdx}::integer OFFSET $${offsetIdx}::integer`,
    ...params
  )

  const data = rows.map((r) => ({ ...r, paymentMethods: parsePaymentMethods(r.paymentMethods) }))
  return NextResponse.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
}

function parsePaymentMethods(raw: unknown): unknown[] {
  if (raw === null || raw === undefined) return []
  if (typeof raw !== 'string') return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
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

  const reffId = String(body.ReffId || '').trim()
  if (!reffId) {
    return NextResponse.json({ success: false, message: 'ReffId is required (the CaseId the receipt belongs to)' }, { status: 400 })
  }

  const receiptId = await generateReceiptId(tenant.hospitalId, String(body.ReceiptDate || ''))
  const receiptNo = `M-${receiptId}`

  const seq = await prisma.$queryRawUnsafe<{ cnt: number }[]>(
    `SELECT COUNT(*) AS cnt FROM "moneyreceipt01" WHERE "ReffId" = $1 AND "hospital_id" = $2::integer`,
    reffId,
    tenant.hospitalId
  )
  const mrSeqNo = Number(seq[0]?.cnt ?? 0) + 1

  const paymentMethods = Array.isArray(body.paymentMethods) ? JSON.stringify(body.paymentMethods) : String(body.paymentMethods ?? null)

  const row: Record<string, unknown> = {
    ReceiptId: receiptId,
    ReceiptNo: receiptNo,
    ReffId: reffId,
    ReceiptDate: body.ReceiptDate ? new Date(String(body.ReceiptDate)) : new Date(),
    ReceiptTime: String(body.ReceiptTime ?? ''),
    paymentMethods: paymentMethods || null,
    MRSeqNo: mrSeqNo,
    UserId: body.UserId ?? session.userId,
    hospital_id: tenant.hospitalId,
  }
  for (const key of RECEIPT_COLUMNS) {
    if (key === 'paymentMethods') continue
    const v = body[key]
    if (v !== undefined) row[key] = toVal(key, v)
  }

  const cols = Object.keys(row)
  const phs = cols.map((c, i) => ph(i + 1, c, MONEY_CASTS)).join(', ')
  await prisma.$executeRawUnsafe(
    `INSERT INTO "moneyreceipt01" ("${cols.join('", "')}") VALUES (${phs})`,
    ...cols.map((c) => row[c])
  )

  await updateCaseBalance(reffId, tenant.hospitalId)

  return NextResponse.json(
    { success: true, message: 'Money receipt created successfully', data: { ReceiptId: receiptId, ReceiptNo: receiptNo, MRSeqNo: mrSeqNo, ...body } },
    { status: 201 }
  )
}

function toVal(key: string, value: unknown): unknown {
  if (value === null || value === undefined || value === '') return null
  if (['BillAmount', 'Desc', 'DiscAmt', 'Amount', 'CBalAmt', 'BalanceAmt', 'TDS', 'AdjAmt'].includes(key)) {
    const n = Number(value)
    return Number.isNaN(n) ? null : n
  }
  if (['TypeofReceipt', 'DiscOtherId', 'AgentDiscId'].includes(key)) {
    const n = Number(value)
    return Number.isNaN(n) ? null : Math.trunc(n)
  }
  if (key === 'UserId') {
    const n = Number(value)
    return Number.isNaN(n) ? null : Math.trunc(n)
  }
  return String(value)
}