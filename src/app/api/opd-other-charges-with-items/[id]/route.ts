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

type Ctx = { params: Promise<{ id: string }> }

/** Single bill with patient + item details (mirrors legacy loadSingle). */
export async function GET(_request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await context.params
  const billId = decodeURIComponent(id)

  const mst = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT o.*,
            p."PatientName", p."Age", p."AgeN", p."AgeD", p."Sex", p."PhoneNo",
            p."ReligionId", p."AreaId", p."Add1", p."Add2", p."Add3", p."MStatus",
            d."Doctor" AS "DoctorName"
     FROM "outdoorbillmst" o
     LEFT JOIN "patientregistration" p
       ON o."RegistrationId" = p."RegistrationId" AND p."hospital_id" = o."hospital_id"
     LEFT JOIN "doctormaster" d ON o."DoctorId" = d."DoctorId"
     WHERE o."OutBillId" = $1 AND o."hospital_id" = $2::integer
     LIMIT 1`,
    billId,
    tenant.hospitalId
  )
  if (mst.length === 0) {
    return NextResponse.json({ success: false, message: 'Record not found' }, { status: 404 })
  }

  const items = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT d."OtherChId", d."Qty", d."Amount", c."OtherCharge", c."Rate", c."UNIT"
     FROM "outdoorbilldtl" d
     LEFT JOIN "outdoorothercharge" c ON d."OtherChId" = c."OtherChId"
     WHERE d."OutBillId" = $1 AND d."hospital_id" = $2::integer`,
    billId,
    tenant.hospitalId
  )

  return NextResponse.json({ success: true, data: { ...mst[0], chargeItems: items } })
}

export async function PUT(request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await context.params
  const billId = decodeURIComponent(id)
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

  const exists = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT 1 AS n FROM "outdoorbillmst" WHERE "OutBillId" = $1 AND "hospital_id" = $2::integer LIMIT 1`,
    billId,
    tenant.hospitalId
  )
  if (exists.length === 0) {
    return NextResponse.json({ success: false, message: 'Record not found' }, { status: 404 })
  }

  const str = (v: unknown) => {
    const s = String(v ?? '').trim()
    return s ? s : null
  }

  await prisma.$queryRawUnsafe(
    `UPDATE "outdoorbillmst" SET
       "RegistrationId" = $2, "OutBillDate" = $3::date, "Amount" = $4,
       "DoctorId" = $5, "DiscAmt" = $6, "GTotal" = $7,
       "otbookdate" = $8::date, "otbooktime" = $9, "paidamt" = $10, "dueamt" = $11,
       "PaymentType" = $12, "BANK" = $13, "Cheque" = $14, "CompanyId" = $15,
       "refdoc" = $16, "assdoc" = $17, "ansdoc" = $18, "department" = $19, "narration" = $20
     WHERE "OutBillId" = $1 AND "hospital_id" = $21::integer`,
    billId,
    String(body.RegistrationId ?? '').trim() || null,
    toDate(body.OutBillDate),
    toNum(body.Amount) ?? 0,
    toInt(body.DoctorId),
    toNum(body.DiscAmt) ?? 0,
    toNum(body.GTotal) ?? 0,
    toDate(body.otbookdate),
    str(body.otbooktime),
    paid,
    toNum(body.dueamt) ?? 0,
    toInt(body.PaymentType) ?? 0,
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

  await prisma.$queryRawUnsafe(
    `DELETE FROM "outdoorbilldtl" WHERE "OutBillId" = $1 AND "hospital_id" = $2::integer`,
    billId,
    tenant.hospitalId
  )
  const items = (Array.isArray(body.chargeItems) ? body.chargeItems : []) as Record<string, unknown>[]
  if (items.length > 0) {
    const placeholders: string[] = []
    const itemParams: unknown[] = []
    items.forEach((it, idx) => {
      const base = idx * 5
      placeholders.push(`($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5}::integer)`)
      itemParams.push(billId, toInt(it.OtherChId), toNum(it.Qty) ?? 1, toNum(it.Amount) ?? 0, tenant.hospitalId)
    })
    await prisma.$queryRawUnsafe(
      `INSERT INTO "outdoorbilldtl" ("OutBillId","OtherChId","Qty","Amount","hospital_id") VALUES ${placeholders.join(',')}`,
      ...itemParams
    )
  }

  if (body.paymentMethods !== undefined) {
    const pmStr = typeof body.paymentMethods === 'string' ? body.paymentMethods : JSON.stringify(body.paymentMethods)
    let firstType: number | null = null
    try {
      const parsed = JSON.parse(pmStr) as Array<{ type?: unknown }>
      const n = Number(parsed[0]?.type)
      if (Number.isInteger(n) && n >= 0) firstType = n
    } catch { /* ignore */ }
    await prisma.$executeRaw`
      UPDATE "outdoorbillmst"
         SET "paymentMethods" = ${pmStr},
             "PaymentType" = COALESCE(${firstType}, "PaymentType")
       WHERE "OutBillId" = ${billId} AND "hospital_id" = ${tenant.hospitalId}
    `
  }

  return NextResponse.json({ success: true, data: { OutBillId: billId } })
}

export async function DELETE(_request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await context.params
  const billId = decodeURIComponent(id)

  await prisma.$queryRawUnsafe(
    `DELETE FROM "outdoorbilldtl" WHERE "OutBillId" = $1 AND "hospital_id" = $2::integer`,
    billId,
    tenant.hospitalId
  )
  await prisma.$queryRawUnsafe(
    `DELETE FROM "outdoorbillmst" WHERE "OutBillId" = $1 AND "hospital_id" = $2::integer`,
    billId,
    tenant.hospitalId
  )
  return NextResponse.json({ success: true })
}
