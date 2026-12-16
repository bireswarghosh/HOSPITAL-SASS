import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession, getCurrentUser } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { parsePermissions, isSuperAdmin } from '@/lib/permissions'
import { loadFinalBill } from '@/lib/final-bill'

export const dynamic = 'force-dynamic'

/**
 * `[id]` routes for a single final bill, ported from the legacy
 * `GET /fb/:id`, `PUT /fb/:id` and `DELETE /fb/:id` handlers
 * (`FbModel.getById` / `FbModel.update` / `FbModel.delete`).
 *
 * Every statement is scoped to the caller's `hospital_id`, so one hospital can
 * never read, edit or delete another hospital's bill.
 */
type Ctx = { params: Promise<{ id: string }> }

type DetailTable = 'fbdtl' | 'finalbillalldtl' | 'finalbillbeddtl' | 'finalbilldtl' | 'finalbillitmdtl'

/** Column -> Postgres cast for the `fb` UPDATE. Anything not listed is text. */
const FB_COL_CASTS: Record<string, string> = {
  BillDate: 'timestamp',
  ChequeDt: 'timestamp',
  TDSDate: 'timestamp',
  Discount: 'double precision',
  ReciptAmt: 'double precision',
  BillAmt: 'double precision',
  TDS: 'double precision',
  Approval: 'double precision',
  ServiceTax: 'double precision',
  PatiectPartyAmt: 'double precision',
  CorpPabley: 'double precision',
  CashlessId: 'integer',
  UserId: 'integer',
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const str = (v: unknown): string | null =>
  v === null || v === undefined ? null : String(v)

export async function GET(request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await context.params
  const finalBillId = decodeURIComponent(id)

  const bill = await loadFinalBill(finalBillId, tenant.hospitalId)
  if (!bill) {
    return NextResponse.json({ success: false, message: 'Final bill not found' }, { status: 404 })
  }

  return NextResponse.json({ success: true, data: bill })
}

export async function PUT(request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const user = await getCurrentUser()
  const permissions = parsePermissions(user?.Permissions)
  if (
    session.adminLevel !== '1' &&
    session.adminLevel !== 1 &&
    user?.UserName !== 'lords' &&
    user?.UserName !== 'lordsYou' &&
    user?.UserName !== 'lords@kol' &&
    permissions.indoor_finalBillQuery_edit === false
  ) {
    return NextResponse.json({ success: false, message: 'You do not have permission to edit final bills.' }, { status: 403 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Request body must be a JSON object' }, { status: 400 })
  }

  const { id } = await context.params
  const finalBillId = decodeURIComponent(id)

  const existing = await loadFinalBill(finalBillId, tenant.hospitalId)
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Final bill not found' }, { status: 404 })
  }

  const reffId = str(body.ReffId) ?? (existing.ReffId as string | null) ?? ''
  const hospitalId = tenant.hospitalId

  // Whitelist of the columns the legacy update wrote.
  const updCols = [
    'BillNo', 'BillDate', 'BillTime', 'ReleaseTime', 'BillType', 'ReffId',
    'Discount', 'ReciptAmt', 'CB', 'ChequeNo', 'ChequeDt', 'BankName', 'CashlessId',
    'Rename', 'UserId', 'MoneyreeciptId', 'BillAmt', 'Remarks', 'EditBill', 'TDS',
    'TDSDate', 'MBillNo', 'Approval', 'ServiceTax', 'TaxInc', 'PatiectPartyAmt', 'CorpPabley',
  ] as const
  const updates: Array<{ col: string; cast: string; value: unknown }> = []
  for (const col of updCols) {
    if (!(col in body)) continue
    const raw = body[col]
    const cast = FB_COL_CASTS[col] ?? 'text'
    const value =
      cast === 'timestamp'
        ? raw && raw !== '' && String(raw).slice(0, 10).length === 10
          ? `${String(raw).slice(0, 10)} 00:00:00`
          : null
        : cast === 'double precision' || cast === 'integer'
          ? num(raw)
          : str(raw)
    updates.push({ col: `"${col}"`, cast, value })
  }

  const details = (body.details ?? {}) as Record<string, unknown>
  const rowsOf = (key: DetailTable): Array<Record<string, unknown>> =>
    Array.isArray(details[key]) ? (details[key] as Array<Record<string, unknown>>) : []

  await prisma.$transaction(async (tx) => {
    if (updates.length > 0) {
      const setSql = updates.map((u, i) => `${u.col} = $${i + 3}::${u.cast}`).join(', ')
      await tx.$executeRawUnsafe(
        `UPDATE "fb" SET ${setSql} WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer`,
        finalBillId,
        hospitalId,
        ...updates.map((u) => u.value)
      )
    }

    await tx.$executeRawUnsafe(`DELETE FROM "fbdtl" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer`, finalBillId, hospitalId)
    await tx.$executeRawUnsafe(`DELETE FROM "finalbillalldtl" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer`, finalBillId, hospitalId)
    await tx.$executeRawUnsafe(`DELETE FROM "finalbilldtl" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer`, finalBillId, hospitalId)
    await tx.$executeRawUnsafe(`DELETE FROM "finalbillitmdtl" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer`, finalBillId, hospitalId)
    await tx.$executeRawUnsafe(`DELETE FROM "finalbillbeddtl" WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer`, reffId, hospitalId)

    for (const row of rowsOf('fbdtl')) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "fbdtl" ("FinalBillId", "hospital_id", slno, "PatientName", "Disease", "Add1", "Add2", "Add3", "Age", "AgeType", "Sex", "AdmitionDate", "PrintHead", "SubHead", "Particular", "Amount", "TotAmount")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
        finalBillId, hospitalId,
        num(row.slno), str(row.PatientName), str(row.Disease), str(row.Add1),
        str(row.Add2), str(row.Add3), num(row.Age), str(row.AgeType), str(row.Sex),
        row.AdmitionDate ? new Date(String(row.AdmitionDate)) : null, str(row.PrintHead),
        str(row.SubHead), str(row.Particular), num(row.Amount), num(row.TotAmount)
      )
    }
    for (const row of rowsOf('finalbillalldtl')) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "finalbillalldtl" ("FinalBillId", "hospital_id", slno, "PatientName", "Diseasecode", "Disease", "Add1", "Add2", "Add3", "Age", "AgeType", "Sex", "AdmitionDate", "PrintHead", "SubHead", "Particular", "Amount", "TotAmount", "MyPic", scharge)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)`,
        finalBillId, hospitalId,
        num(row.slno), str(row.PatientName), str(row.Diseasecode), str(row.Disease),
        str(row.Add1), str(row.Add2), str(row.Add3), num(row.Age), str(row.AgeType),
        str(row.Sex), row.AdmitionDate ? new Date(String(row.AdmitionDate)) : null,
        str(row.PrintHead), str(row.SubHead), str(row.Particular),
        num(row.Amount), num(row.TotAmount), str(row.MyPic), num(row.scharge)
      )
    }
    for (const row of rowsOf('finalbilldtl')) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "finalbilldtl" ("FinalBillId", "hospital_id", "SlNo", "HeadName", "Amount1", "Amount2", "Amount3")
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        finalBillId, hospitalId, num(row.SlNo), str(row.HeadName), num(row.Amount1), num(row.Amount2), num(row.Amount3)
      )
    }
    for (const row of rowsOf('finalbillitmdtl')) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "finalbillitmdtl" ("FinalBillId", "hospital_id", "SlNo", "HeadName", "ItemId", "BillAmt", "DiscAmt", "RefAmt", "BalAmt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        finalBillId, hospitalId, num(row.SlNo), str(row.HeadName), num(row.ItemId),
        num(row.BillAmt), num(row.DiscAmt), num(row.RefAmt), num(row.BalAmt)
      )
    }
    for (const row of rowsOf('finalbillbeddtl')) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "finalbillbeddtl" ("AdmitionId", "hospital_id", "NoofDays", "MyDate", "BedId", "BedRate", "CGST", "SGST")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        reffId, hospitalId, num(row.NoofDays), row.MyDate ? new Date(String(row.MyDate)) : null,
        num(row.BedId), num(row.BedRate), num(row.CGST), num(row.SGST)
      )
    }
  }, { maxWait: 10000, timeout: 20000 })

  return NextResponse.json({ success: true, message: 'Final bill updated successfully' })
}

export async function DELETE(request: NextRequest, context: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const user = await getCurrentUser()
  const superAdmin =
    isSuperAdmin(session.adminLevel) ||
    user?.UserName === 'lords' ||
    user?.UserName === 'lordsYou' ||
    user?.UserName === 'lords@kol'
  if (!superAdmin) {
    return NextResponse.json({ success: false, message: 'Only a super admin can delete a final bill.' }, { status: 403 })
  }

  const { id } = await context.params
  const finalBillId = decodeURIComponent(id)

  const bill = await prisma.$queryRawUnsafe<{ FinalBillId: string }[]>(
    `SELECT "FinalBillId" FROM "fb" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer LIMIT 1`,
    finalBillId,
    tenant.hospitalId
  )
  if (bill.length === 0) {
    return NextResponse.json({ success: false, message: 'Final bill not found' }, { status: 404 })
  }

  const hospitalId = tenant.hospitalId
  await prisma.$transaction([
    prisma.$executeRawUnsafe(
      `DELETE FROM "finalbillitmdtl" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer`,
      finalBillId,
      hospitalId
    ),
    prisma.$executeRawUnsafe(
      `DELETE FROM "finalbilldtl" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer`,
      finalBillId,
      hospitalId
    ),
    prisma.$executeRawUnsafe(
      `DELETE FROM "finalbillalldtl" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer`,
      finalBillId,
      hospitalId
    ),
    prisma.$executeRawUnsafe(
      `DELETE FROM "fbdtl" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer`,
      finalBillId,
      hospitalId
    ),
    prisma.$executeRawUnsafe(
      `DELETE FROM "fb" WHERE "FinalBillId" = $1 AND "hospital_id" = $2::integer`,
      finalBillId,
      hospitalId
    ),
  ])

  return NextResponse.json({ success: true, message: 'Final Bill deleted successfully' })
}