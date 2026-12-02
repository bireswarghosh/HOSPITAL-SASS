import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * One indoor money receipt (`indoormoneyreecipt`) with the patient it belongs
 * to - the data behind `/initialFormData/:id?mode=view|edit`.
 *
 * Ported from the legacy `GET/PUT/DELETE /moneyreceipt/:id(*)`; every query is
 * tenant-scoped here (legacy matched the id alone).
 */

type Ctx = { params: Promise<{ id: string[] }> }

const toISODate = (v: unknown): string => {
  const s = String(v ?? '').trim()
  return s.length >= 10 ? s.slice(0, 10) : ''
}
const toNum = (v: unknown, fallback = 0): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}
const str = (v: unknown): string | null => {
  const s = String(v ?? '').trim()
  return s ? s : null
}
const dateOrNull = (v: unknown): Date | null => {
  const iso = toISODate(v)
  return iso ? new Date(`${iso}T00:00:00`) : null
}

export async function GET(_request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await context.params
  const receiptId = decodeURIComponent((Array.isArray(id) ? id : [id]).join('/')).trim()
  if (!receiptId) {
    return NextResponse.json({ success: false, message: 'Receipt id is required' }, { status: 400 })
  }

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT m.*, a."PatientName", a."AdmitionNo", a."PhoneNo", a."Age", a."AgeType", a."Sex",
            a."Add1", a."Add2", a."Add3", a."AdmitionDate", a."AdmitionTime", a."Status" AS "AdmissionStatus"
     FROM "indoormoneyreecipt" m
     LEFT JOIN "admition" a ON a."AdmitionId" = m."RefferenceId" AND a."hospital_id" = m."hospital_id"
     WHERE m."MoneyreeciptId" = $1 AND m."hospital_id" = $2::integer
     LIMIT 1`,
    receiptId,
    tenant.hospitalId
  )
  if (rows.length === 0) {
    return NextResponse.json({ success: false, message: 'Money receipt not found' }, { status: 404 })
  }

  const receipt = rows[0]
  const refId = receipt.RefferenceId ? String(receipt.RefferenceId) : ''

  const history = refId
    ? await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT "MoneyreeciptId", "MoneyreeciptNo", "ReceiptDate", "ReceiptTime", "Amount", "PaymentType"
         FROM "indoormoneyreecipt"
         WHERE "RefferenceId" = $1 AND "hospital_id" = $2::integer
         ORDER BY "ReceiptDate" DESC NULLS LAST, "MoneyreeciptId" DESC
         LIMIT 50`,
        refId,
        tenant.hospitalId
      )
    : []

  return NextResponse.json({ success: true, data: { receipt, history } })
}

export async function PUT(request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await context.params
  const receiptId = decodeURIComponent((Array.isArray(id) ? id : [id]).join('/')).trim()
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!receiptId || !body) {
    return NextResponse.json({ success: false, message: 'Invalid request' }, { status: 400 })
  }

  const exists = await prisma.indoormoneyreecipt.findFirst({
    where: { MoneyreeciptId: receiptId, hospital_id: tenant.hospitalId },
    select: { MoneyreeciptId: true },
  })
  if (!exists) {
    return NextResponse.json({ success: false, message: 'Money receipt not found' }, { status: 404 })
  }

  if (body.Amount !== undefined && !(toNum(body.Amount) > 0)) {
    return NextResponse.json({ success: false, message: 'Enter a receipt amount greater than 0.' }, { status: 400 })
  }

  const data: Record<string, unknown> = {}
  if (body.RefferenceId !== undefined) data.RefferenceId = str(body.RefferenceId)
  if (body.ReceiptType !== undefined) data.ReceiptType = toNum(body.ReceiptType)
  if (body.ReceiptDate !== undefined) data.ReceiptDate = dateOrNull(body.ReceiptDate)
  if (body.PaymentType !== undefined) data.PaymentType = toNum(body.PaymentType)
  if (body.Amount !== undefined) data.Amount = toNum(body.Amount)
  if (body.Bank !== undefined) data.Bank = str(body.Bank)
  if (body.Cheque !== undefined) data.Cheque = str(body.Cheque)
  if (body.ChqDate !== undefined) data.ChqDate = dateOrNull(body.ChqDate)
  if (body.ClearDate !== undefined) data.ClearDate = dateOrNull(body.ClearDate)
  if (body.Narration !== undefined) data.Narration = str(body.Narration)
  if (body.SlipNo !== undefined) data.SlipNo = str(body.SlipNo)
  if (body.TDS !== undefined) data.TDS = toNum(body.TDS)
  if (body.PaidBy !== undefined) data.PaidBy = str(body.PaidBy)
  if (body.Remarks !== undefined) data.Remarks = str(body.Remarks)
  if (body.ReceiptTime !== undefined) data.ReceiptTime = str(body.ReceiptTime)
  if (body.PrintDate !== undefined) data.PrintDate = dateOrNull(body.PrintDate)

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ success: false, message: 'Nothing to update' }, { status: 400 })
  }

  try {
    await prisma.indoormoneyreecipt.update({ where: { MoneyreeciptId: receiptId }, data: data as never })
  } catch (e) {
    console.error('[indoor-money-receipts] update failed', e)
    return NextResponse.json({ success: false, message: 'Could not update the receipt.' }, { status: 500 })
  }

  return NextResponse.json({ success: true, message: 'Money receipt updated successfully' })
}

export async function DELETE(_request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await context.params
  const receiptId = decodeURIComponent((Array.isArray(id) ? id : [id]).join('/')).trim()
  if (!receiptId) {
    return NextResponse.json({ success: false, message: 'Receipt id is required' }, { status: 400 })
  }

  const deleted = await prisma.indoormoneyreecipt.deleteMany({
    where: { MoneyreeciptId: receiptId, hospital_id: tenant.hospitalId },
  })
  if (deleted.count === 0) {
    return NextResponse.json({ success: false, message: 'Money receipt not found' }, { status: 404 })
  }

  return NextResponse.json({ success: true, message: 'Money receipt deleted successfully' })
}
