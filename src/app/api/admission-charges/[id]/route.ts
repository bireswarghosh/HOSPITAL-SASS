import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Edit / delete a single IPD "Other Charges" line.
 *
 * Ported from the legacy `PUT /admissions/:id/charges/:id` and
 * `DELETE /admissions/:id/charges/:id`. Both legacy handlers trusted the
 * admission id in the URL; here the line is located by its own primary key and
 * scoped to the tenant, so a line belonging to another hospital is a 404 rather
 * than a successful write.
 *
 * `Amount` is recomputed from `Rate * Qty` on every update rather than accepted
 * from the client, so the stored line can never disagree with its own inputs.
 */

type Ctx = { params: Promise<{ id: string }> }

const num = (v: unknown) => {
  const n = Number(v)
  return v === undefined || v === null || v === '' || Number.isNaN(n) ? 0 : n
}

const lineId = (raw: string) => {
  const n = parseInt(raw, 10)
  return Number.isNaN(n) || n <= 0 ? null : n
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const id = lineId((await params).id)
  if (!id) return NextResponse.json({ success: false, error: 'Invalid charge id' }, { status: 400 })

  const body = await request.json().catch(() => null)
  if (!body) return NextResponse.json({ success: false, error: 'Invalid body' }, { status: 400 })

  try {
    const existing = await prisma.admitionotherscharg.findFirst({
      where: { Id: id, hospital_id: tenant.hospitalId },
      select: { Id: true, Rate: true, Qty: true, OtherChargesId: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Charge not found' }, { status: 404 })
    }

    const rate = body.Rate === undefined ? num(existing.Rate) : num(body.Rate)
    const qty = body.Qty === undefined ? num(existing.Qty) : num(body.Qty)
    const amount = rate * qty

    // Recompute GST from the master so a rate edit cannot leave stale tax.
    // A line whose master was deleted has no GST to apply.
    const masterId = existing.OtherChargesId
    const master =
      masterId == null
        ? null
        : await prisma.othercharges.findFirst({
            where: { hospital_id: tenant.hospitalId, OtherChargesId: masterId },
            select: { SGST: true, CSTP: true, IncludeGst: true },
          })
    const includeGst = num(master?.IncludeGst) === 1
    const pct = (v: number | null | undefined) => (includeGst ? num(v) : 0)
    const sgstp = pct(master?.SGST)
    const cgstp = pct(master?.CSTP)

    const updated = await prisma.admitionotherscharg.update({
      where: { Id: id },
      data: {
        Rate: rate,
        Qty: qty,
        Amount: amount,
        Remarks: body.Remarks === undefined ? undefined : String(body.Remarks ?? '').slice(0, 100),
        Package:
          body.Package === undefined
            ? undefined
            : String(body.Package).toUpperCase().slice(0, 1) === 'Y'
              ? 'Y'
              : 'N',
        sgstp,
        sgst: (amount * sgstp) / 100,
        cgstp,
        cgst: (amount * cgstp) / 100,
      },
    })

    return NextResponse.json({ success: true, message: 'Charge updated', data: updated })
  } catch (e) {
    console.error('admission charge update error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const id = lineId((await params).id)
  if (!id) return NextResponse.json({ success: false, error: 'Invalid charge id' }, { status: 400 })

  try {
    // Delete-by-tenant rather than delete-by-id-then-check, so the row is never
    // removed for a hospital that does not own it.
    const deleted = await prisma.$queryRawUnsafe<{ Id: number }[]>(
      `DELETE FROM "admitionotherscharg"
       WHERE "Id" = $1 AND "hospital_id" = $2::integer
       RETURNING "Id"`,
      id,
      tenant.hospitalId
    )
    if (deleted.length === 0) {
      return NextResponse.json({ success: false, error: 'Charge not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, message: 'Charge deleted' })
  } catch (e) {
    console.error('admission charge delete error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
