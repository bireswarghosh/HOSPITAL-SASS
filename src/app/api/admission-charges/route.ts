import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * IPD "Other Charges" lines - the `admitionotherscharg` table, ported from the
 * legacy `GET /admission-charges/:admissionId` and
 * `POST /admissions/:id/charges`.
 *
 * The table was fully typed in the Prisma schema but dead: nothing in this app
 * read or wrote it, and it holds 86k live rows across ~11k admissions.
 *
 * `Amount` is always recomputed here as `Rate * Qty` and never accepted from the
 * client, matching what every legacy caller did before posting.
 *
 * The admission id is a query parameter, not a path segment, because
 * `AdmitionId` embeds the fiscal year (`000649/26-27`) and would otherwise have
 * to survive a percent-encoded slash in the path.
 */

type MasterCharge = {
  OtherChargesId: number
  Rate: number | null
  SGST: number | null
  CSTP: number | null
  IncludeGst: number | null
}

const num = (v: unknown) => {
  const n = Number(v)
  return v === undefined || v === null || v === '' || Number.isNaN(n) ? 0 : n
}

/** GST is a percentage on the master row, and only applies when flagged. */
const gstOf = (rate: number | null, amount: number) => {
  const pct = num(rate)
  return pct > 0 ? (amount * pct) / 100 : 0
}

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const admitionId = (new URL(request.url).searchParams.get('admissionId') ?? '').trim()
  if (!admitionId) {
    return NextResponse.json({ success: false, error: 'admissionId is required' }, { status: 400 })
  }

  try {
    // The master join is scoped to the same hospital, so a line can never pick
    // up another tenant's charge name.
    const lines = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT c."Id", c."AdmitionId", c."OtherChargesId", c."Qty", c."Rate", c."Amount",
              c."EDate", c."UserId", c."Remarks", c."Package", c."DoctorId",
              c."sgstp", c."sgst", c."cgstp", c."cgst",
              o."OtherCharges", o."Unit", o."Code"
       FROM "admitionotherscharg" c
       LEFT JOIN "othercharges" o
         ON o."OtherChargesId" = c."OtherChargesId"
        AND o."hospital_id" = c."hospital_id"
       WHERE c."AdmitionId" = $1 AND c."hospital_id" = $2::integer
       ORDER BY c."Id" ASC`,
      admitionId,
      tenant.hospitalId
    )

    return NextResponse.json({ success: true, data: lines })
  } catch (e) {
    console.error('admission charges list error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = await request.json().catch(() => null)
  const AdmitionId = String(body?.AdmitionId ?? '').trim()
  if (!AdmitionId) {
    return NextResponse.json({ success: false, error: 'AdmitionId is required' }, { status: 400 })
  }

  const incoming: Record<string, unknown>[] = Array.isArray(body?.charges)
    ? body.charges
    : body && typeof body === 'object' && body.OtherChargesId != null
      ? [body]
      : []
  if (incoming.length === 0) {
    return NextResponse.json({ success: false, error: 'At least one charge is required' }, { status: 400 })
  }
  if (incoming.length > 200) {
    return NextResponse.json({ success: false, error: 'Too many charges in one request' }, { status: 400 })
  }

  try {
    // Reject the whole batch if the admission is not this tenant's, rather than
    // inserting orphans.
    const admission = await prisma.admition.findFirst({
      where: { AdmitionId, hospital_id: tenant.hospitalId },
      select: { AdmitionId: true },
    })
    if (!admission) {
      return NextResponse.json({ success: false, error: 'Admission not found' }, { status: 404 })
    }

    const ids = [...new Set(incoming.map((c) => num(c.OtherChargesId)).filter(Boolean))]
    const masters = await prisma.othercharges.findMany({
      where: { hospital_id: tenant.hospitalId, OtherChargesId: { in: ids } },
      select: { OtherChargesId: true, Rate: true, SGST: true, CSTP: true, IncludeGst: true },
    })
    const masterById = new Map<number, MasterCharge>(
      masters.map((m) => [m.OtherChargesId, m as MasterCharge])
    )

    const missing = ids.filter((id) => !masterById.has(id))
    if (missing.length > 0) {
      return NextResponse.json(
        { success: false, error: `Unknown charge id(s): ${missing.join(', ')}` },
        { status: 400 }
      )
    }

    const today = new Date()
    const rows = incoming.map((c) => {
      const master = masterById.get(num(c.OtherChargesId))!
      const qty = num(c.Qty)
      // A supplied Rate wins (the form lets a user override it); otherwise the
      // master rate, exactly as the legacy "Add" did.
      const rate = c.Rate === undefined || c.Rate === null || c.Rate === ''
        ? num(master.Rate)
        : num(c.Rate)
      const amount = rate * qty
      const includeGst = num(master.IncludeGst) === 1
      const sgst = includeGst ? gstOf(master.SGST, amount) : 0
      const cgst = includeGst ? gstOf(master.CSTP, amount) : 0
      return {
        AdmitionId,
        OtherChargesId: master.OtherChargesId,
        Qty: qty,
        Rate: rate,
        Amount: amount,
        EDate: c.EDate ? new Date(c.EDate as string) : today,
        UserId: session.userId,
        Remarks: c.Remarks ? String(c.Remarks).slice(0, 100) : null,
        Package: String(c.Package ?? 'N').toUpperCase().slice(0, 1) === 'Y' ? 'Y' : 'N',
        sgstp: includeGst ? num(master.SGST) : 0,
        sgst,
        cgstp: includeGst ? num(master.CSTP) : 0,
        cgst,
        hospital_id: tenant.hospitalId,
      }
    })

    // One transaction: a multi-add either lands completely or not at all,
    // instead of the legacy loop leaving a half-added patient.
    const created = await prisma.$transaction(
      rows.map((row) => prisma.admitionotherscharg.create({ data: row }))
    )

    return NextResponse.json(
      { success: true, message: `${created.length} charge(s) added`, data: created },
      { status: 201 }
    )
  } catch (e) {
    console.error('admission charges create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
