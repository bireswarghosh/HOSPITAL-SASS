import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import {
  coerceDate,
  fiscalYearLabel,
  nextOtBillId,
  normalizeDetails,
  parseBillPayload,
} from '@/lib/ot-billing'

export const dynamic = 'force-dynamic'

/**
 * OT operating-billing list, ported from the legacy `GET /ot-bills`.
 *
 * The legacy screen joined `otbill.AdmitionId -> admition.AdmitionId` for the
 * patient name; the earlier Next port wrongly joined `patientregistration`,
 * which produced null names for every row.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10) || 20))
  const fromDate = coerceDate(searchParams.get('fromDate') ?? searchParams.get('startDate'))
  const toDate = coerceDate(searchParams.get('toDate') ?? searchParams.get('endDate'))
  const patientName = searchParams.get('patientName')?.trim()

  const whereParts: string[] = ['b."hospital_id" = $1::integer']
  const params: unknown[] = [tenant.hospitalId]
  let idx = 2

  // Start and end are applied independently so a single-sided filter still
  // narrows the list, which the legacy `if (startDate && endDate)` guard lost.
  if (fromDate) {
    params.push(fromDate)
    whereParts.push(`b."BillDate" >= $${idx}::date`)
    idx += 1
  }
  if (toDate) {
    params.push(toDate)
    whereParts.push(`b."BillDate" < ($${idx}::date + INTERVAL '1 day')`)
    idx += 1
  }
  if (patientName) {
    params.push(`%${patientName}%`)
    // Either the patient name or the admission id may match, so these have to be
    // one OR group rather than two separate AND clauses.
    whereParts.push(
      `(a."PatientName" ILIKE $${idx} OR b."AdmitionId" ILIKE $${idx})`
    )
    idx += 1
  }
  const whereSql = whereParts.join(' AND ')
  const from = 'FROM "otbill" b LEFT JOIN "admition" a ON a."AdmitionId" = b."AdmitionId" AND a."hospital_id" = b."hospital_id"'

  try {
    const [aggRows, rows] = await Promise.all([
      prisma.$queryRawUnsafe<{ total: number; sumAmt: number }[]>(
        `SELECT COUNT(*)::integer AS total,
                COALESCE(SUM(COALESCE(b."TotalAmt", 0)), 0) AS "sumAmt"
         ${from}
         WHERE ${whereSql}`,
        ...params
      ),
      prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT b."OtBillId", b."OtBillNo", b."BillDate", b."AdmitionId", b."TotalAmt",
                a."PatientName", a."PhoneNo" AS "Phone"
         ${from}
         WHERE ${whereSql}
         ORDER BY b."BillDate" DESC NULLS LAST, b."OtBillId" DESC
         LIMIT $${idx}::integer OFFSET $${idx + 1}::integer`,
        ...params,
        limit,
        (page - 1) * limit
      ),
    ])

    const total = Number(aggRows[0]?.total ?? 0)
    const sumAmt = Number(aggRows[0]?.sumAmt ?? 0)

    return NextResponse.json({
      success: true,
      data: rows,
      sumAmt,
      pagination: {
        page,
        // The legacy client read `pagination.currentPage`; both are sent.
        currentPage: page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    })
  } catch (e) {
    console.error('ot-billing list error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

/**
 * Create an OT billing invoice, ported from the legacy `POST /ot-bills`.
 *
 * The master row and every `otbilldtl` line are written in one transaction so a
 * failure mid-way cannot leave a half-created invoice behind.
 */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid body' }, { status: 400 })
  }

  const details = normalizeDetails(body.otBillDetails ?? body.items)
  const bill = parseBillPayload(body, details)

  if (!bill.AdmitionId) {
    return NextResponse.json({ success: false, message: 'Admission number is required' }, { status: 400 })
  }

  try {
    const admission = await prisma.$queryRawUnsafe<{ AdmitionId: string }[]>(
      `SELECT "AdmitionId" FROM "admition" WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer LIMIT 1`,
      bill.AdmitionId,
      tenant.hospitalId
    )
    if (admission.length === 0) {
      return NextResponse.json(
        { success: false, message: `No admission found for ${bill.AdmitionId}` },
        { status: 400 }
      )
    }

    const created = await prisma.$transaction(async (tx) => {
      const fyLabel = fiscalYearLabel(bill.BillDate ? new Date(bill.BillDate) : new Date())
      const otBillId = await nextOtBillId(fyLabel, tx)
      const otBillNo = `OTB-${otBillId}`

      await tx.$executeRawUnsafe(
        `INSERT INTO "otbill" (
           "OtBillId","OtBillNo","AdmitionId","BillDate",
           "AnesthesiaDocId","AnesthesiaAmt","anttype",
           "SergonDocId","SergonDocAmt","OthersDocId","OthersDocAmt",
           "OTId","OTSlotId","OTType","OtTypeId","OTAmt","OTHr","OTMinit",
           "ConsumableAmt","InstrumentAmt","MedicineAmt","OthersCh",
           "TotalAmt","Findings","UserId","hospital_id"
         ) VALUES (
           $1,$2,$3,$4::date,
           $5,$6,$7,
           $8,$9,$10,$11,
           $12,$13,$14,$15,$16,$17,$18,
           $19,$20,$21,$22,
           $23,$24,$25,$26::integer
         )`,
        otBillId,
        otBillNo,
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
        session.userId,
        tenant.hospitalId
      )

      if (details.length > 0) {
        const placeholders: string[] = []
        const dParams: unknown[] = []
        details.forEach((d, idx) => {
          const base = idx * 9
          placeholders.push(
            `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9}::integer)`
          )
          dParams.push(otBillId, d.OtItemId, d.Rate, d.Unit, d.Qty, d.Amount, d.SlNo, d.Package, tenant.hospitalId)
        })
        await tx.$executeRawUnsafe(
          `INSERT INTO "otbilldtl"
             ("OtBillId","OtItemId","Rate","Unit","Qty","Amount","SlNo","Package","hospital_id")
           VALUES ${placeholders.join(',')}`,
          ...dParams
        )
      }

      return { OtBillId: otBillId, OtBillNo: otBillNo, TotalAmt: bill.TotalAmt }
    })

    return NextResponse.json(
      { success: true, message: 'OT bill created successfully', data: created },
      { status: 201 }
    )
  } catch (e) {
    console.error('ot-billing create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
