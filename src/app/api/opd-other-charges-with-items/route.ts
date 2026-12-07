import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isNaN(n) ? null : n
}

function toInt(v: unknown): number | null {
  const n = toNum(v)
  return n === null ? null : Math.trunc(n)
}

function toDate(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null
  const s = String(v)
  return s.length >= 10 ? s.slice(0, 10) : s
}

/** Next numeric OutBillId/OutBillNo (legacy backend auto-numbers the same way). */
async function nextBillNo(): Promise<string> {
  const rows = await prisma.$queryRawUnsafe<{ m: number | null }[]>(
    `SELECT MAX(CASE WHEN "OutBillId" ~ '^[0-9]+$' THEN "OutBillId"::integer ELSE 0 END) AS m FROM "outdoorbillmst"`
  )
  return String((rows[0]?.m ?? 0) + 1)
}

/**
 * `GET /api/opd-other-charges-with-items` - bill list for the screen.
 *
 * The legacy list either paged everything (`/opd-other-charges`) or used a
 * separate advanced-search endpoint. Both are folded into this one handler so
 * the page never has to download the whole table to filter it client-side.
 *
 * Query: `page`, `limit`, `registrationId`, `outBillNo`, `patientName`,
 * `phone`, `startDate`/`fromDate`, `endDate`/`toDate`, `minAmount`,
 * `maxAmount`. Dates are exclusive of the end day's midnight, matching the
 * date-range endpoint. With no dates the list is "latest bills", like legacy's
 * default screen. `withItems=1` adds each bill's charge lines (used by the
 * patient-history panel); the list itself skips that join for speed.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(500, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10) || 20))
  const offset = (page - 1) * limit

  const text = (key: string) => (searchParams.get(key) ?? '').trim().slice(0, 120)
  const startDate = toDate(searchParams.get('startDate') || searchParams.get('fromDate'))
  const endDate = toDate(searchParams.get('endDate') || searchParams.get('toDate'))
  const registrationId = text('registrationId')
  const outBillNo = text('outBillNo') || text('OutBillNo')
  const patientName = text('patientName') || text('search')
  const phone = text('phone')
  const minAmount = toNum(searchParams.get('minAmount'))
  const maxAmount = toNum(searchParams.get('maxAmount'))
  const withItems = searchParams.get('withItems') === '1'

  const params: unknown[] = [tenant.hospitalId]
  const where: string[] = ['o."hospital_id" = $1::integer']
  const add = (sql: string, value: unknown) => {
    params.push(value)
    where.push(sql.replace('?', `$${params.length}`))
  }

  if (startDate) add('o."OutBillDate" >= ?::date', startDate)
  if (endDate) add('o."OutBillDate" < (?::date + INTERVAL \'1 day\')', endDate)
  if (registrationId) add('o."RegistrationId" ILIKE ?', `%${registrationId}%`)
  if (outBillNo) add('o."OutBillNo" ILIKE ?', `%${outBillNo}%`)
  if (patientName) add('p."PatientName" ILIKE ?', `%${patientName}%`)
  if (phone) add('p."PhoneNo" ILIKE ?', `%${phone}%`)
  if (minAmount !== null) add('o."Amount" >= ?', minAmount)
  if (maxAmount !== null) add('o."Amount" <= ?', maxAmount)

  const whereSql = where.join(' AND ')

  const countRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
    `SELECT COUNT(*) AS total
     FROM "outdoorbillmst" o
     LEFT JOIN "patientregistration" p
       ON o."RegistrationId" = p."RegistrationId" AND p."hospital_id" = o."hospital_id"
     WHERE ${whereSql}`,
    ...params
  )
  const total = Number(countRows[0]?.total ?? 0)

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT o."OutBillId", o."RegistrationId", o."OutBillNo", o."OutBillDate", o."Amount",
            o."DiscAmt", o."GTotal", o."paidamt", o."dueamt", o."PaymentType", o."UserId",
            o."DoctorId", o."department", o."narration", o."BANK", o."Cheque", o."CompanyId",
            p."PatientName", p."PhoneNo", p."Age", p."Sex", p."Add1", p."RegistrationNo"
            ${withItems ? `, COALESCE(items."items", '[]'::json) AS "items"` : ''}
     FROM "outdoorbillmst" o
     LEFT JOIN "patientregistration" p
       ON o."RegistrationId" = p."RegistrationId" AND p."hospital_id" = o."hospital_id"
     ${
       withItems
         ? `LEFT JOIN LATERAL (
              SELECT json_agg(json_build_object(
                       'OtherChId', d."OtherChId",
                       'ChargeName', c."OtherCharge",
                       'OtherCharge', c."OtherCharge",
                       'Qty', d."Qty",
                       'Amount', d."Amount",
                       'Rate', c."Rate",
                       'UNIT', c."UNIT"
                     )) AS "items"
              FROM "outdoorbilldtl" d
              LEFT JOIN "outdoorothercharge" c ON d."OtherChId" = c."OtherChId"
              WHERE d."OutBillId" = o."OutBillId" AND d."hospital_id" = $1::integer
            ) items ON TRUE`
         : ''
     }
     WHERE ${whereSql}
     ORDER BY o."OutBillDate" DESC NULLS LAST, o."OutBillId" DESC
     LIMIT $${params.length + 1}::integer OFFSET $${params.length + 2}::integer`,
    ...params,
    limit,
    offset
  )

  const data = withItems
    ? rows.map((r) => ({ ...r, items: normaliseItems(r.items) }))
    : rows

  return NextResponse.json({
    success: true,
    count: data.length,
    data,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  })
}

/** The LATERAL join returns json; PG drivers may hand it back as a string. */
function normaliseItems(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw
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

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ success: false, message: 'Invalid body' }, { status: 400 })

  if (body.PaymentType === '' || body.PaymentType === undefined || body.PaymentType === null) {
    return NextResponse.json({ success: false, message: 'Please select a payment method.' }, { status: 400 })
  }
  const paid = toNum(body.paidamt) ?? 0
  if (!(paid > 0)) {
    return NextResponse.json(
      { success: false, message: 'Please enter a valid paid amount greater than 0.' },
      { status: 400 }
    )
  }
  const items = (Array.isArray(body.chargeItems) ? body.chargeItems : []) as Record<string, unknown>[]
  if (items.length === 0) {
    return NextResponse.json({ success: false, message: 'Add at least one charge item.' }, { status: 400 })
  }

  const outBillId = await nextBillNo()
  const regId = String(body.RegistrationId ?? '').trim() || null
  const str = (v: unknown) => {
    const s = String(v ?? '').trim()
    return s ? s : null
  }

  let resolvedPaymentType = toInt(body.PaymentType) ?? 0
  let pmStr: string | null = null
  if (body.paymentMethods !== undefined) {
    pmStr = typeof body.paymentMethods === 'string' ? body.paymentMethods : JSON.stringify(body.paymentMethods)
    try {
      const parsed = JSON.parse(pmStr) as Array<{ type?: unknown }>
      const firstType = Number(parsed[0]?.type)
      if (Number.isInteger(firstType) && firstType >= 0) resolvedPaymentType = firstType
    } catch { /* ignore */ }
  }

  await prisma.$queryRawUnsafe(
    `INSERT INTO "outdoorbillmst"
     ("OutBillId","RegistrationId","OutBillNo","OutBillDate","Amount","UserId","DoctorId",
      "DiscAmt","GTotal","otbookdate","otbooktime","paidamt","dueamt","PaymentType","paymentMethods",
      "BANK","Cheque","CompanyId","refdoc","assdoc","ansdoc","department","narration","hospital_id")
     VALUES ($1,$2,$3,$4::date,$5,$6,$7,$8,$9,$10::date,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24::integer)`,
    outBillId,
    regId,
    str(body.OutBillNo) ?? outBillId,
    toDate(body.OutBillDate),
    toNum(body.Amount) ?? 0,
    session.userId,
    toInt(body.DoctorId),
    toNum(body.DiscAmt) ?? 0,
    toNum(body.GTotal) ?? 0,
    toDate(body.otbookdate),
    str(body.otbooktime),
    paid,
    toNum(body.dueamt) ?? 0,
    resolvedPaymentType,
    pmStr,
    str(body.BANK),
    str(body.Cheque),
    toInt(body.CompanyId) ?? 0,
    toInt(body.refdoc),
    toInt(body.assdoc),
    toInt(body.ansdoc),
    toInt(body.department),
    str(body.narration),
    tenant.hospitalId
  )

  if (items.length > 0) {
    const placeholders: string[] = []
    const itemParams: unknown[] = []
    items.forEach((it, idx) => {
      const base = idx * 5
      placeholders.push(`($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5}::integer)`)
      itemParams.push(outBillId, toInt(it.OtherChId), toNum(it.Qty) ?? 1, toNum(it.Amount) ?? 0, tenant.hospitalId)
    })
    await prisma.$queryRawUnsafe(
      `INSERT INTO "outdoorbilldtl" ("OutBillId","OtherChId","Qty","Amount","hospital_id") VALUES ${placeholders.join(',')}`,
      ...itemParams
    )
  }

  return NextResponse.json({ success: true, data: { OutBillId: outBillId } }, { status: 201 })
}
