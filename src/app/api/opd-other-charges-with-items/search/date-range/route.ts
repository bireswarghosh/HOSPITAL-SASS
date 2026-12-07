import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

function toISODateString(value: unknown): string {
  const s = String(value ?? '')
  return s.length >= 10 ? s.slice(0, 10) : s
}

type OtherChargeRow = Record<string, unknown> & { items?: unknown }

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const startDate = toISODateString(searchParams.get('startDate') || searchParams.get('fromDate'))
  const endDate = toISODateString(searchParams.get('endDate') || searchParams.get('toDate'))
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const allReceipt = searchParams.get('allReceipt') === 'true'
  const limit = allReceipt
    ? 10000
    : Math.min(10000, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10) || 20))
  const offset = (page - 1) * limit

  if (!startDate || !endDate) {
    return NextResponse.json(
      { success: false, message: 'Start date and end date are required' },
      { status: 400 }
    )
  }

  const params = [tenant.hospitalId, `${startDate} 00:00:00`, endDate]

  const countRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
    `SELECT COUNT(*) AS total
     FROM "outdoorbillmst" o
     WHERE o."hospital_id" = $1::integer
       AND o."OutBillDate" >= $2::timestamp
       AND o."OutBillDate" < ($3::date + INTERVAL '1 day')`,
    ...params
  )
  const total = Number(countRows[0]?.total ?? 0)

  const rows = await prisma.$queryRawUnsafe<OtherChargeRow[]>(
    `SELECT o."OutBillId", o."RegistrationId", o."OutBillNo", o."OutBillDate", o."Amount",
            o."DiscAmt", o."GTotal", o."paidamt", o."dueamt", o."PaymentType", o."paymentMethods", o."UserId",
            o."DoctorId", o."department", o."narration", o."BANK", o."Cheque",
            p."PatientName", p."PhoneNo", p."Age", p."Sex", p."Add1", p."RegistrationDate",
            p."RegistrationNo",
            COALESCE(items."items", '[]'::json) AS "items"
     FROM "outdoorbillmst" o
     LEFT JOIN "patientregistration" p ON o."RegistrationId" = p."RegistrationId"
     LEFT JOIN LATERAL (
       SELECT json_agg(
                json_build_object(
                  'OtherChId', d."OtherChId",
                  'ChargeName', c."OtherCharge",
                  'OtherCharge', c."OtherCharge",
                  'Qty', d."Qty",
                  'Amount', d."Amount",
                  'Rate', c."Rate",
                  'UNIT', c."UNIT"
                )
              ) AS "items"
       FROM "outdoorbilldtl" d
       LEFT JOIN "outdoorothercharge" c ON d."OtherChId" = c."OtherChId"
       WHERE d."OutBillId" = o."OutBillId" AND d."hospital_id" = $1::integer
     ) items ON TRUE
     WHERE o."hospital_id" = $1::integer
       AND o."OutBillDate" >= $2::timestamp
       AND o."OutBillDate" < ($3::date + INTERVAL '1 day')
     ORDER BY o."OutBillDate" DESC NULLS LAST, o."OutBillId" DESC
     LIMIT $4::integer OFFSET $5::integer`,
    ...params,
    limit,
    offset
  )

  const data = rows.map((r) => ({ ...r, items: normaliseItems(r.items) }))

  return NextResponse.json({
    success: true,
    count: data.length,
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  })
}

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
