import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { MONEY_CASTS, ph } from '@/lib/pg'

const UPDATE_RECEIPT_COLUMNS = [
  'ReffId', 'ReceiptDate', 'BillAmount', 'Desc', 'DiscAmt', 'Amount', 'CBalAmt', 'BalanceAmt',
  'Remarks', 'UserId', 'TypeofReceipt', 'DiscOtherId', 'DiscChk', 'HeadId', 'ReffType', 'MRType',
  'BankName', 'ChequeNo', 'AgentDiscId', 'TDS', 'AdjAmt', 'CompName', 'Narration', 'ReceiptTime',
  'paymentMethods',
]

type Ctx = { params: Promise<{ receiptId: string[] }> }

export async function GET(_request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { receiptId: segments } = await context.params
  const receiptId = segments.join('/')

  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT m.*, c."PatientName", c."Phone", c."MobileNo", c."DoctorId", c."CaseDate", c."GrossAmt", c."Balance", c."Total"
     FROM "moneyreceipt01" m
     LEFT JOIN "case01" c ON m."ReffId" = c."CaseId" AND c."hospital_id" = m."hospital_id"
     WHERE m."ReceiptId" = $1 AND m."hospital_id" = $2::integer`,
    receiptId,
    tenant.hospitalId
  )
  if (rows.length === 0) {
    return NextResponse.json({ success: false, message: 'Money receipt not found' }, { status: 404 })
  }
  const r = rows[0]
  if (typeof r.paymentMethods === 'string') {
    try {
      r.paymentMethods = JSON.parse(r.paymentMethods)
    } catch {
      r.paymentMethods = []
    }
  }
  return NextResponse.json({ success: true, data: r })
}

export async function PUT(request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { receiptId: segments } = await context.params
  const receiptId = segments.join('/')

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const existing = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
    `SELECT m.*, c."PatientName" AS "CasePatientName"
     FROM "moneyreceipt01" m
     LEFT JOIN "case01" c ON c."CaseId" = m."ReffId" AND c."hospital_id" = m."hospital_id"
     WHERE m."ReceiptId" = $1 AND m."hospital_id" = $2::integer`,
    receiptId,
    tenant.hospitalId
  )
  if (existing.length === 0) {
    return NextResponse.json({ success: false, message: 'Money receipt not found' }, { status: 404 })
  }
  const before = existing[0]

  const forwarded = request.headers.get('x-forwarded-for') ?? ''
  const ipAddress =
    forwarded.split(',')[0]?.trim() || request.headers.get('x-real-ip') || null
  const userAgent = request.headers.get('user-agent')?.slice(0, 500) ?? null

  const sets: string[] = []
  const values: unknown[] = []
  let p = 1
  for (const key of Object.keys(body)) {
    if (!UPDATE_RECEIPT_COLUMNS.includes(key)) continue
    const v = body[key]
    if (key === 'paymentMethods') {
      sets.push(`"paymentMethods" = $${p}`)
      values.push(Array.isArray(v) ? JSON.stringify(v) : (v === null || v === undefined ? null : String(v)))
    } else if (['BillAmount', 'Desc', 'DiscAmt', 'Amount', 'CBalAmt', 'BalanceAmt', 'TDS', 'AdjAmt'].includes(key)) {
      const n = Number(v)
      values.push(v === '' || v === undefined || v === null || Number.isNaN(n) ? null : n)
      sets.push(`"${key}" = ${ph(p, key, MONEY_CASTS)}`)
    } else {
      sets.push(`"${key}" = ${ph(p, key, MONEY_CASTS)}`)
      values.push(v === '' || v === undefined || v === null ? null : (key === 'UserId' ? Math.trunc(Number(v)) : String(v)))
    }
    p += 1
  }
  if (sets.length === 0) {
    return NextResponse.json({ success: false, message: 'No updatable fields provided' }, { status: 400 })
  }

  values.push(receiptId)
  values.push(tenant.hospitalId)
  await prisma.$executeRawUnsafe(
    `UPDATE "moneyreceipt01" SET ${sets.join(', ')} WHERE "ReceiptId" = $${p} AND "hospital_id" = $${p + 1}::integer`,
    ...values
  )

  const reffId = String(body.ReffId ?? existing[0].ReffId ?? '').trim()
  if (reffId) await updateCaseBalance(reffId, tenant.hospitalId)

  await recordReceiptEdit({
    before,
    body,
    receiptId,
    reffId,
    session,
    hospitalId: tenant.hospitalId,
    ipAddress,
    userAgent,
  }).catch((err) => {
    // The receipt is already saved; a failed audit write must not turn a
    // successful correction into an error for the cashier.
    console.error('[money-receipts] audit write failed:', err)
  })

  return NextResponse.json({ success: true, message: 'Money receipt updated successfully' })
}

export async function POST(request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { receiptId: segments } = await context.params
  // `/api/money-receipts/<id>/unlock` - the audited "Unlock to Edit" step. The
  // legacy screen collected a justification before letting a locked receipt be
  // changed; `activity_log` still holds those `edit_receipt_unlock` rows. This
  // writes the same kind of row, from the session, so the reason cannot be
  // dropped by the browser and the edit review screens can see it.
  if (segments[segments.length - 1] !== 'unlock') {
    return NextResponse.json(
      { success: false, message: 'Use POST /api/money-receipts to create a receipt' },
      { status: 400 }
    )
  }
  const receiptId = segments.slice(0, -1).join('/')

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  const reason = String(body.reason ?? '').trim().slice(0, 500)
  if (reason.length < 5) {
    return NextResponse.json(
      { success: false, message: 'A reason of at least 5 characters is required to unlock a receipt' },
      { status: 400 }
    )
  }

  const rows = await prisma.$queryRawUnsafe<
    { ReceiptId: string; ReceiptNo: string | null; Amount: number | null }[]
  >(
    `SELECT "ReceiptId", "ReceiptNo", "Amount" FROM "moneyreceipt01"
     WHERE "ReceiptId" = $1 AND "hospital_id" = $2::integer`,
    receiptId,
    tenant.hospitalId
  )
  if (rows.length === 0) {
    return NextResponse.json({ success: false, message: 'Money receipt not found' }, { status: 404 })
  }
  const receipt = rows[0]
  const label = receipt.ReceiptNo || receipt.ReceiptId

  const forwarded = request.headers.get('x-forwarded-for') ?? ''
  const ipAddress =
    forwarded.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    null
  const userAgent = request.headers.get('user-agent')?.slice(0, 500) ?? null

  await prisma.activity_log.create({
    data: {
      userId: session.userId,
      username: session.userName,
      action: 'edit_receipt_unlock',
      page: '/MoneyReceipt',
      details: `Unlocked Money Receipt #${label} (Amount: ₹${Number(receipt.Amount ?? 0)}) for editing.`,
      reason,
      ipAddress,
      userAgent,
      // Legacy rows key receipt events by the receipt number; matching that keeps
      // the per-receipt Version Control & Diff timeline able to find this row.
      patientId: label,
      hospital_id: tenant.hospitalId,
    },
  })

  return NextResponse.json({ success: true, message: `Receipt ${label} unlocked for editing` })
}

export async function DELETE(_request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { receiptId: segments } = await context.params
  const receiptId = segments.join('/')

  const existing = await prisma.$queryRawUnsafe<{ ReffId: string | null }[]>(
    `SELECT "ReffId" FROM "moneyreceipt01" WHERE "ReceiptId" = $1 AND "hospital_id" = $2::integer`,
    receiptId,
    tenant.hospitalId
  )
  if (existing.length === 0) {
    return NextResponse.json({ success: false, message: 'Money receipt not found' }, { status: 404 })
  }

  await prisma.$executeRawUnsafe(
    `DELETE FROM "moneyreceipt01" WHERE "ReceiptId" = $1 AND "hospital_id" = $2::integer`,
    receiptId,
    tenant.hospitalId
  )

  const reffId = existing[0].ReffId
  if (reffId) await updateCaseBalance(reffId, tenant.hospitalId)

  return NextResponse.json({ success: true, message: 'Money receipt deleted successfully' })
}

/**
 * Writes the `receipt_edit` audit row for a saved correction.
 *
 * The browser sends the whole receipt, so "changed" means "differs from the row
 * we read before updating". The row uses the same `fieldChanges` JSON shape the
 * Case Entry hook writes, which is what the receipt's Version Control & Diff
 * popup renders - without this the timeline showed unlocks but never the edit
 * they led to.
 */
const FINANCIAL_RECEIPT_FIELDS = new Set(['BillAmount', 'DiscAmt', 'Amount', 'TDS', 'AdjAmt'])

async function recordReceiptEdit({
  before,
  body,
  receiptId,
  reffId,
  session,
  hospitalId,
  ipAddress,
  userAgent,
}: {
  before: Record<string, unknown>
  body: Record<string, unknown>
  receiptId: string
  reffId: string
  session: { userId: number; userName: string }
  hospitalId: number
  ipAddress: string | null
  userAgent: string | null
}): Promise<void> {
  const norm = (v: unknown) =>
    v === null || v === undefined
      ? ''
      : typeof v === 'object'
        ? JSON.stringify(v)
        : String(v).trim()

  const changed: Record<string, unknown>[] = []
  for (const key of Object.keys(body)) {
    if (!UPDATE_RECEIPT_COLUMNS.includes(key)) continue
    const oldVal = norm(before[key])
    const newVal = norm(body[key])
    if (oldVal === newVal) continue
    const numOld = Number(before[key])
    const numNew = Number(body[key])
    const delta =
      Number.isFinite(numOld) && Number.isFinite(numNew) && oldVal !== '' && newVal !== ''
        ? numNew - numOld
        : null
    changed.push({
      field: key,
      rawField: key,
      oldVal,
      newVal,
      diff: delta === null ? null : String(delta),
      isNumeric: delta !== null,
      isFinancial: FINANCIAL_RECEIPT_FIELDS.has(key),
      isReduction: delta !== null && delta < 0,
      isIncrease: delta !== null && delta > 0,
    })
  }
  if (changed.length === 0) return

  const label = String(before.ReceiptNo || receiptId)
  const patient = String(before.CasePatientName || '').trim()
  const summary = changed
    .slice(0, 4)
    .map((c) => `${c.field} (${c.oldVal || '∅'} ➔ ${c.newVal || '∅'})`)
    .join(', ')
  const details =
    `Edited Money Receipt #${label}${patient ? ` (${patient})` : ''}. ` +
    `Total ${changed.length} field(s) changed: ${summary}` +
    (changed.length > 4 ? ` (+${changed.length - 4} more)` : '')

  const narration = typeof body.Narration === 'string' ? body.Narration.trim() : ''

  await prisma.activity_log.create({
    data: {
      userId: session.userId,
      username: session.userName,
      action: 'receipt_edit',
      page: '/MoneyReceipt',
      details,
      reason: narration ? narration.slice(0, 500) : null,
      ipAddress,
      userAgent,
      // Legacy receipt_edit rows key on the case id; the receipt popup passes
      // the case id as one of its refs, so keeping that convention links them.
      patientId: reffId || label,
      hospital_id: hospitalId,
      fieldChanges: JSON.stringify({
        changedFields: changed,
        totalChangedCount: changed.length,
        summaryText: details,
      }),
    },
  })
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