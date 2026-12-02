import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * Indoor money receipts (`indoormoneyreecipt`) - the list and create side of
 * the IPD receipt screen (`/sampleReceipts` -> `/initialFormData/:id`).
 *
 * Ported from the legacy `GET /moneyreceipt` and `POST /moneyreceipt`
 * (`controllers/OPD/moneyreceipt.controller.js`). Differences:
 *  - every read/write is tenant-scoped (`hospital_id`),
 *  - the receipt id/number are numbered per hospital and fiscal session,
 *  - patient columns are joined from `admition`, so the list shows a name
 *    instead of only the admission reference.
 */

const toISODate = (v: unknown): string => {
  const s = String(v ?? '').trim()
  return s.length >= 10 ? s.slice(0, 10) : s
}

const toNum = (v: unknown, fallback = 0): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

const str = (v: unknown): string | null => {
  const s = String(v ?? '').trim()
  return s ? s : null
}

/** Fiscal session for a date: Apr-Mar, e.g. 2026-11 -> `26-27`. */
function sessionOf(dateInput: unknown): string {
  const d = new Date(String(dateInput ?? '') || Date.now())
  const valid = Number.isNaN(d.getTime()) ? new Date() : d
  let fy = valid.getFullYear()
  if (valid.getMonth() < 3) fy -= 1
  return `${String(fy).slice(-2)}-${String(fy + 1).slice(-2)}`
}

async function nextReceiptNumber(hospitalId: number, session: string): Promise<{ id: string; no: string }> {
  const rows = await prisma.$queryRawUnsafe<{ MoneyreeciptId: string }[]>(
    `SELECT "MoneyreeciptId" FROM "indoormoneyreecipt"
     WHERE "hospital_id" = $1::integer AND "MoneyreeciptId" LIKE $2
     ORDER BY "MoneyreeciptId" DESC LIMIT 1`,
    hospitalId,
    `%/${session}`
  )
  const last = rows[0]?.MoneyreeciptId
  const num = last ? parseInt(last.split('/')[0], 10) : 0
  const next = String((Number.isNaN(num) ? 0 : num) + 1).padStart(6, '0')
  return { id: `${next}/${session}`, no: `R/${next}/${session}` }
}

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '10', 10) || 10))
  const offset = (page - 1) * limit
  const fromDate = toISODate(searchParams.get('fromDate'))
  const toDate = toISODate(searchParams.get('toDate'))
  const search = (searchParams.get('search') ?? '').trim()
  const patientName = (searchParams.get('patientName') ?? '').trim()
  const phone = (searchParams.get('phone') ?? '').trim()
  const admissionId = (searchParams.get('admissionId') ?? '').trim()

  const params: unknown[] = [tenant.hospitalId]
  const where: string[] = ['m."hospital_id" = $1::integer']
  const push = (sqlWithOneQuestion: string, value: unknown) => {
    params.push(value)
    where.push(sqlWithOneQuestion.replace('?', `$${params.length}`))
  }

  if (fromDate) push('m."ReceiptDate" >= ?::date', fromDate)
  if (toDate) push('m."ReceiptDate" < (?::date + INTERVAL \'1 day\')', toDate)
  if (admissionId) push('m."RefferenceId" = ?', admissionId)
  if (search) {
    params.push(`%${search}%`, `%${search}%`, `%${search}%`)
    where.push(
      `(m."MoneyreeciptNo" ILIKE $${params.length - 2} OR m."RefferenceId" ILIKE $${params.length - 1} OR m."PaidBy" ILIKE $${params.length})`
    )
  }
  if (patientName) push('a."PatientName" ILIKE ?', `%${patientName}%`)
  if (phone) push('a."PhoneNo" ILIKE ?', `%${phone}%`)

  const whereSql = where.join(' AND ')

  const countRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
    `SELECT COUNT(*)::int AS total
     FROM "indoormoneyreecipt" m
     LEFT JOIN "admition" a ON a."AdmitionId" = m."RefferenceId" AND a."hospital_id" = m."hospital_id"
     WHERE ${whereSql}`,
    ...params
  )
  const total = Number(countRows[0]?.total ?? 0)

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT m.*, a."PatientName", a."AdmitionNo", a."PhoneNo", a."Age", a."Sex",
            a."AdmitionDate", a."Add1"
     FROM "indoormoneyreecipt" m
     LEFT JOIN "admition" a ON a."AdmitionId" = m."RefferenceId" AND a."hospital_id" = m."hospital_id"
     WHERE ${whereSql}
     ORDER BY m."ReceiptDate" DESC NULLS LAST, m."MoneyreeciptId" DESC
     LIMIT $${params.length + 1}::integer OFFSET $${params.length + 2}::integer`,
    ...params,
    limit,
    offset
  )

  return NextResponse.json({
    success: true,
    data: rows,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  })
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })

  const amount = toNum(body.Amount)
  if (!(amount > 0)) {
    return NextResponse.json({ success: false, message: 'Enter a receipt amount greater than 0.' }, { status: 400 })
  }

  const receiptDate = toISODate(body.ReceiptDate) || new Date().toISOString().slice(0, 10)
  const { id, no } = await nextReceiptNumber(tenant.hospitalId, sessionOf(receiptDate))

  try {
    await prisma.indoormoneyreecipt.create({
      data: {
        MoneyreeciptId: id,
        MoneyreeciptNo: no,
        RefferenceId: str(body.RefferenceId),
        ReceiptType: toNum(body.ReceiptType),
        ReceiptDate: new Date(`${receiptDate}T00:00:00`),
        PaymentType: toNum(body.PaymentType),
        Amount: amount,
        Bank: str(body.Bank),
        Cheque: str(body.Cheque),
        ChqDate: toISODate(body.ChqDate) ? new Date(`${toISODate(body.ChqDate)}T00:00:00`) : null,
        ClearDate: toISODate(body.ClearDate) ? new Date(`${toISODate(body.ClearDate)}T00:00:00`) : null,
        Narration: str(body.Narration),
        UserId: session.userId,
        SlipNo: str(body.SlipNo),
        TDS: toNum(body.TDS),
        PaidBy: str(body.PaidBy),
        Remarks: str(body.Remarks),
        ReceiptTime: str(body.ReceiptTime),
        PrintDate: null,
        hospital_id: tenant.hospitalId,
      },
    })
  } catch (e) {
    console.error('[indoor-money-receipts] create failed', e)
    return NextResponse.json({ success: false, message: 'Could not create the receipt.' }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    message: 'Money receipt created successfully',
    data: { MoneyreeciptId: id, MoneyreeciptNo: no },
  })
}
