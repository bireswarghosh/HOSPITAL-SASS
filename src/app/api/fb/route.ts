import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * GET /api/fb
 *
 * Final Bill list, ported from the legacy `GET /fb` handler in
 * `snapshots/legacy_backend/controllers/fb.controller.js` (FbModel.getAll).
 *
 * The legacy endpoint read the `fb` table with a LEFT JOIN on `admition` and
 * no tenant filter; this port scopes every row to the caller's `hospital_id`
 * and additionally constrains the join so a ReffId that happens to match an
 * admission of another hospital never leaks that hospital's name or phone.
 *
 * Filters match legacy: `startDate`/`endDate` (both required, `BillDate`
 * between them), optional `BillType` (F/I) and optional `search` which the
 * legacy OR'd over `BillNo`, `FinalBillId`, `ReffId` and `PatientName`.
 * Admission No, Phone and Bill No remain client-side filters, exactly as the
 * legacy screen kept them.
 *
 * One deliberate deviation, shared with the other date-range ports: legacy used
 * MySQL `BETWEEN`, which drops a bill later on the end date. This route uses a
 * half-open `>= start AND < end + 1 day` range instead.
 */
type FbRow = Record<string, unknown>

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10) || 20))
  const offset = (page - 1) * limit

  const startDate = searchParams.get('startDate')?.trim() || searchParams.get('fromDate')?.trim()
  const endDate = searchParams.get('endDate')?.trim() || searchParams.get('toDate')?.trim()
  const billType = searchParams.get('BillType')?.trim()
  const search = searchParams.get('search')?.trim()

  const whereParts: string[] = ['fb."hospital_id" = $1::integer']
  const params: unknown[] = [tenant.hospitalId]
  let idx = 2

  // A malformed date string would fail the `::timestamp` cast and 500 the whole
  // request, so the range is only applied when both sides parse as `YYYY-MM-DD`.
  if (startDate && endDate && ISO_DAY.test(startDate) && ISO_DAY.test(endDate)) {
    params.push(startDate, endDate)
    whereParts.push(
      `fb."BillDate" >= $${idx}::timestamp`,
      `fb."BillDate" < ($${idx + 1}::date + INTERVAL '1 day')`
    )
    idx += 2
  }

  if (billType) {
    params.push(billType)
    whereParts.push(`fb."BillType" = $${idx}`)
    idx += 1
  }

  if (search) {
    const pattern = `%${search}%`
    params.push(pattern, pattern, pattern, pattern)
    whereParts.push(
      `(fb."BillNo" ILIKE $${idx} OR fb."FinalBillId" ILIKE $${idx + 1} OR fb."ReffId" ILIKE $${idx + 2} OR a."PatientName" ILIKE $${idx + 3})`
    )
    idx += 4
  }

  const whereSql = whereParts.join(' AND ')

  const countRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
    `SELECT COUNT(*)::integer AS total
     FROM "fb" fb
     LEFT JOIN "admition" a
       ON a."AdmitionId" = fb."ReffId"
      AND a."hospital_id" = fb."hospital_id"
     WHERE ${whereSql}`,
    ...params
  )
  const total = Number(countRows[0]?.total ?? 0)

  const rows = await prisma.$queryRawUnsafe<FbRow[]>(
    `SELECT fb."FinalBillId", fb."BillNo", fb."BillDate", fb."BillTime", fb."ReleaseTime",
            fb."BillType", fb."ReffId", fb."Discount", fb."ReciptAmt", fb."CB",
            fb."ChequeNo", fb."ChequeDt", fb."BankName", fb."CashlessId", fb."Rename",
            fb."UserId", fb."MoneyreeciptId", fb."BillAmt", fb."Remarks", fb."EditBill",
            fb."TDS", fb."TDSDate", fb."MBillNo", fb."Approval", fb."ServiceTax",
            fb."TaxInc", fb."PatiectPartyAmt", fb."CorpPabley",
            a."PatientName", a."PhoneNo", a."AdmitionNo"
     FROM "fb" fb
     LEFT JOIN "admition" a
       ON a."AdmitionId" = fb."ReffId"
      AND a."hospital_id" = fb."hospital_id"
     WHERE ${whereSql}
     ORDER BY fb."BillDate" DESC NULLS LAST, fb."BillTime" DESC NULLS LAST, fb."FinalBillId" DESC
     LIMIT $${idx}::integer OFFSET $${idx + 1}::integer`,
    ...params,
    limit,
    offset
  )

  return NextResponse.json({
    success: true,
    data: rows,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  })
}

function getSessionYear(d: Date = new Date()): string {
  const yy = String(d.getFullYear()).slice(-2)
  const next = String(d.getFullYear() + 1).slice(-2)
  return `${yy}-${next}`
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const str = (v: unknown): string | null =>
  v === null || v === undefined ? null : String(v)
const dt = (v: unknown): Date | null => {
  if (!v) return null
  const d = new Date(String(v))
  return Number.isNaN(d.getTime()) ? null : d
}

type DetailTable = 'fbdtl' | 'finalbillalldtl' | 'finalbillbeddtl' | 'finalbilldtl' | 'finalbillitmdtl'

/**
 * POST /api/fb
 *
 * Creates a final bill, ported from the legacy `POST /fb` handler
 * (`FbModel.create`). Generates `FinalBillId`/`BillNo`, inserts the master row
 * and all five detail tables in a transaction, then - matching the legacy add
 * screen's post-save steps - releases the admission's last open bed and marks
 * that bed vacant in `bedmaster`.
 */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Request body must be a JSON object' }, { status: 400 })
  }

  const reffId = str(body.ReffId) ?? ''
  if (!reffId) {
    return NextResponse.json({ success: false, message: 'ReffId is required' }, { status: 400 })
  }

  // Generate FinalBillId + BillNo (legacy FbModel.generateBillIds).
  const billDate = body.BillDate ? dt(body.BillDate) : new Date()
  const yr = getSessionYear(billDate ?? new Date())
  const last = await prisma.$queryRawUnsafe<{ FinalBillId: string }[]>(
    `SELECT "FinalBillId" FROM "fb" WHERE "hospital_id" = $1::integer AND "FinalBillId" LIKE $2 ORDER BY "FinalBillId" DESC LIMIT 1`,
    tenant.hospitalId,
    `%/${yr}`
  )
  let nextNum = 1
  if (last.length > 0) {
    const prefix = last[0].FinalBillId.split('/')[0]
    const parsed = parseInt(prefix, 10)
    if (!Number.isNaN(parsed)) nextNum = parsed + 1
  }
  const numStr = String(nextNum).padStart(6, '0')
  const finalBillId = `${numStr}/${yr}`
  const billNo = `F-${numStr}/${yr}`

  const hospitalId = tenant.hospitalId

  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `INSERT INTO "fb" ("FinalBillId","BillNo","BillDate","BillTime","ReleaseTime","BillType","ReffId",
        "Discount","ReciptAmt","CB","ChequeNo","ChequeDt","BankName","CashlessId","Rename","UserId",
        "MoneyreeciptId","BillAmt","Remarks","EditBill","TDS","TDSDate","MBillNo","Approval","ServiceTax",
        "TaxInc","PatiectPartyAmt","CorpPabley","hospital_id")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29)`,
      finalBillId, billNo, billDate,
      str(body.BillTime) ?? '', str(body.ReleaseTime) ?? '',
      str(body.BillType) ?? 'I', reffId,
      num(body.Discount), num(body.ReciptAmt), str(body.CB),
      str(body.ChequeNo), body.ChequeDt ? dt(body.ChequeDt) : null, str(body.BankName),
      num(body.CashlessId), str(body.Rename), num(body.UserId),
      str(body.MoneyreeciptId), num(body.BillAmt), str(body.Remarks), str(body.EditBill),
      num(body.TDS), body.TDSDate ? dt(body.TDSDate) : null, str(body.MBillNo),
      num(body.Approval), num(body.ServiceTax), str(body.TaxInc),
      num(body.PatiectPartyAmt), num(body.CorpPabley), hospitalId
    )

    const details = (body.details ?? {}) as Record<string, unknown>
    const rowsOf = (key: DetailTable): Array<Record<string, unknown>> =>
      Array.isArray(details[key]) ? (details[key] as Array<Record<string, unknown>>) : []

    for (const row of rowsOf('fbdtl')) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "fbdtl" ("FinalBillId","hospital_id",slno,"PatientName","Disease","Add1","Add2","Add3","Age","AgeType","Sex","AdmitionDate","PrintHead","SubHead","Particular","Amount","TotAmount")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        finalBillId, hospitalId, num(row.slno), str(row.PatientName), str(row.Disease), str(row.Add1),
        str(row.Add2), str(row.Add3), num(row.Age), str(row.AgeType), str(row.Sex),
        row.AdmitionDate ? dt(row.AdmitionDate) : null, str(row.PrintHead), str(row.SubHead),
        str(row.Particular), num(row.Amount), num(row.TotAmount)
      )
    }
    for (const row of rowsOf('finalbillalldtl')) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "finalbillalldtl" ("FinalBillId","hospital_id",slno,"PatientName","Diseasecode","Disease","Add1","Add2","Add3","Age","AgeType","Sex","AdmitionDate","PrintHead","SubHead","Particular","Amount","TotAmount","MyPic",scharge)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
        finalBillId, hospitalId, num(row.slno), str(row.PatientName), str(row.Diseasecode), str(row.Disease),
        str(row.Add1), str(row.Add2), str(row.Add3), num(row.Age), str(row.AgeType), str(row.Sex),
        row.AdmitionDate ? dt(row.AdmitionDate) : null, str(row.PrintHead), str(row.SubHead),
        str(row.Particular), num(row.Amount), num(row.TotAmount), str(row.MyPic), num(row.scharge)
      )
    }
    for (const row of rowsOf('finalbillbeddtl')) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "finalbillbeddtl" ("AdmitionId","hospital_id","NoofDays","MyDate","BedId","BedRate","CGST","SGST")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        reffId, hospitalId, num(row.NoofDays), row.MyDate ? dt(row.MyDate) : null,
        num(row.BedId), num(row.BedRate), num(row.CGST), num(row.SGST)
      )
    }
    for (const row of rowsOf('finalbilldtl')) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "finalbilldtl" ("FinalBillId","hospital_id","SlNo","HeadName","Amount1","Amount2","Amount3")
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        finalBillId, hospitalId, num(row.SlNo), str(row.HeadName), num(row.Amount1), num(row.Amount2), num(row.Amount3)
      )
    }
    for (const row of rowsOf('finalbillitmdtl')) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "finalbillitmdtl" ("FinalBillId","hospital_id","SlNo","HeadName","ItemId","BillAmt","DiscAmt","RefAmt","BalAmt")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        finalBillId, hospitalId, num(row.SlNo), str(row.HeadName), num(row.ItemId),
        num(row.BillAmt), num(row.DiscAmt), num(row.RefAmt), num(row.BalAmt)
      )
    }

    // Legacy post-save: release the last open bed and mark it vacant.
    const open = await tx.$queryRawUnsafe<{ SlNo: number; BedId: number | null }[]>(
      `SELECT "SlNo", "BedId" FROM "admitionbed"
       WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer AND COALESCE("Release", '') <> 'Y'
       ORDER BY "SlNo" DESC LIMIT 1`,
      reffId,
      hospitalId
    )
    const lastBed = open[0]
    if (lastBed) {
      const now = new Date()
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
      await tx.$executeRawUnsafe(
        `UPDATE "admitionbed" SET "Release" = 'Y', "ReleaseDate" = $1::date, "ReleaseTime" = $2
         WHERE "AdmitionId" = $3 AND "hospital_id" = $4::integer AND "SlNo" = $5::integer`,
        todayStr, timeStr, reffId, hospitalId, lastBed.SlNo
      )
      if (lastBed.BedId != null) {
        await tx.$executeRawUnsafe(
          `UPDATE "bedmaster" SET "Vacant" = 'Y' WHERE "BedId" = $1 AND "hospital_id" = $2::integer`,
          lastBed.BedId,
          hospitalId
        )
      }
    }
  })

  return NextResponse.json(
    { success: true, message: 'Final bill added successfully', data: { FinalBillId: finalBillId, BillNo: billNo } },
    { status: 201 }
  )
}