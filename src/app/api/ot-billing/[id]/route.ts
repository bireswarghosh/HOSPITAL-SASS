import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { normalizeDetails, parseBillPayload } from '@/lib/ot-billing'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

async function auth() {
  const session = await getSession()
  if (!session) {
    return { error: NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 }) }
  }
  const tenant = await getTenant()
  if (!tenant) {
    return { error: NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 }) }
  }
  return { session, tenant }
}

/**
 * Single OT invoice, ported from the legacy `GET /ot-bills/:id`.
 *
 * `OtBillId` embeds the fiscal year (`000620/20-21`), so the page percent-encodes
 * it and the handler decodes the segment before querying.
 *
 * `CashLess` / `CashLessId` are exposed on the response but read from the linked
 * admission: the legacy master carried copies of them, the migrated `otbill`
 * table does not.
 */
export async function GET(_request: NextRequest, context: Ctx) {
  const { error, tenant } = await auth()
  if (error) return error

  const { id } = await context.params
  const billId = decodeURIComponent(id)

  try {
    const mst = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT b.*,
              b."Findings" AS "Remarks",
              a."PatientName", a."PhoneNo" AS "Phone", a."Age", a."AgeType", a."Sex",
              a."Add1", a."AdmitionDate", a."CashLess", a."CashLessId",
              a."optotinc", a."PackagesList",
              a."packagestart", a."packagevalid"
       FROM "otbill" b
       LEFT JOIN "admition" a ON a."AdmitionId" = b."AdmitionId" AND a."hospital_id" = b."hospital_id"
       WHERE b."OtBillId" = $1 AND b."hospital_id" = $2::integer
       LIMIT 1`,
      billId,
      tenant.hospitalId
    )
    if (mst.length === 0) {
      return NextResponse.json({ success: false, message: 'OT bill not found' }, { status: 404 })
    }

    const items = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT d."SlNo", d."OtItemId", d."Rate", d."Unit", d."Qty", d."Amount", d."Package",
              oi."OtItem" AS "OtItemName"
       FROM "otbilldtl" d
       LEFT JOIN "otitem" oi ON oi."OtItemId" = d."OtItemId"
       WHERE d."OtBillId" = $1 AND d."hospital_id" = $2::integer
       ORDER BY d."SlNo" ASC NULLS LAST`,
      billId,
      tenant.hospitalId
    )

    return NextResponse.json({ success: true, data: { ...mst[0], otBillDetails: items } })
  } catch (e) {
    console.error('ot-billing detail error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

/**
 * Update an OT invoice, ported from the legacy `PUT /ot-bills/:id`.
 *
 * The previous version wrote `"Remarks"` and `"OTSlotId"`, neither of which
 * exists on the migrated `otbill` table, so every save failed. `Remarks` now
 * lands in `Findings` and the line items are replaced inside one transaction.
 */
export async function PUT(request: NextRequest, context: Ctx) {
  const { error, tenant } = await auth()
  if (error) return error

  const { id } = await context.params
  const billId = decodeURIComponent(id)
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid body' }, { status: 400 })
  }

  const details = normalizeDetails(body.otBillDetails ?? body.items)
  const bill = parseBillPayload(body, details)

  try {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.$executeRawUnsafe(
        `UPDATE "otbill" SET
           "AdmitionId" = $2, "BillDate" = $3::date,
           "AnesthesiaDocId" = $4, "AnesthesiaAmt" = $5, "anttype" = $6,
           "SergonDocId" = $7, "SergonDocAmt" = $8,
           "OthersDocId" = $9, "OthersDocAmt" = $10,
           "OTId" = $11, "OTSlotId" = $12, "OTType" = $13, "OtTypeId" = $14,
           "OTAmt" = $15, "OTHr" = $16, "OTMinit" = $17,
           "ConsumableAmt" = $18, "InstrumentAmt" = $19, "MedicineAmt" = $20,
           "OthersCh" = $21, "TotalAmt" = $22, "Findings" = $23
         WHERE "OtBillId" = $1 AND "hospital_id" = $24::integer`,
        billId,
        bill.AdmitionId,
        bill.BillDate,
        bill.AnesthesiaDocId,
        bill.AnesthesiaAmt,
        bill.anttype,
        bill.SergonDocId,
        bill.SergonDocAmt,
        bill.OthersDocId,
        bill.OthersDocAmt,
        bill.OTId,
        bill.OTSlotId,
        bill.OTType,
        bill.OtTypeId,
        bill.OTAmt,
        bill.OTHr,
        bill.OTMinit,
        bill.ConsumableAmt,
        bill.InstrumentAmt,
        bill.MedicineAmt,
        bill.OthersCh,
        bill.TotalAmt,
        bill.Remarks,
        tenant.hospitalId
      )
      if (updated === 0) {
        throw new Error('OT bill not found')
      }

      await tx.$executeRawUnsafe(
        `DELETE FROM "otbilldtl" WHERE "OtBillId" = $1 AND "hospital_id" = $2::integer`,
        billId,
        tenant.hospitalId
      )
      for (const d of details) {
        await tx.$executeRawUnsafe(
          `INSERT INTO "otbilldtl"
             ("OtBillId","OtItemId","Rate","Unit","Qty","Amount","SlNo","Package","hospital_id")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::integer)`,
          billId,
          d.OtItemId,
          d.Rate,
          d.Unit,
          d.Qty,
          d.Amount,
          d.SlNo,
          d.Package,
          tenant.hospitalId
        )
      }
    })
  } catch (e) {
    const message = (e as Error).message ?? 'Server error'
    const status = message === 'OT bill not found' ? 404 : 500
    console.error('ot-billing update error:', e)
    return NextResponse.json({ success: false, message }, { status })
  }

  return NextResponse.json({
    success: true,
    message: 'OT bill updated successfully',
    data: { OtBillId: billId, TotalAmt: bill.TotalAmt },
  })
}

/** Delete an OT invoice and its line items, ported from the legacy `DELETE /ot-bills/:id`. */
export async function DELETE(_request: NextRequest, context: Ctx) {
  const { error, tenant } = await auth()
  if (error) return error

  const { id } = await context.params
  const billId = decodeURIComponent(id)

  try {
    const deleted = await prisma.$transaction(async (tx) => {
      // Lines first: if `otbilldtl.OtBillId` carries a foreign key to the master,
      // deleting the master first would abort the whole transaction.
      await tx.$executeRawUnsafe(
        `DELETE FROM "otbilldtl" WHERE "OtBillId" = $1 AND "hospital_id" = $2::integer`,
        billId,
        tenant.hospitalId
      )
      return tx.$executeRawUnsafe(
        `DELETE FROM "otbill" WHERE "OtBillId" = $1 AND "hospital_id" = $2::integer`,
        billId,
        tenant.hospitalId
      )
    })

    if (deleted === 0) {
      return NextResponse.json({ success: false, message: 'OT bill not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, message: 'OT bill deleted successfully' })
  } catch (e) {
    console.error('ot-billing delete error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
