import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { DISCHARGE_TYPES } from '@/lib/discharge'

export const dynamic = 'force-dynamic'

/**
 * Discharge certificate register - the data source behind `/discharge`
 * (legacy `GET /discert?startDate&endDate&page&PatientName&AdmitionId&DisCerNo`).
 *
 * Tenant-scoped by `hospital_id` on `discert`, server-paginated, newest
 * discharge first. The four free-text blocks are joined in as readable names
 * (`significantFindings` = G, `investigationResults` = C,
 * `conditionAtDischarge` = F, `followUp` = E) so no page has to know the
 * single-letter columns.
 *
 * `discType` can narrow to one discharge outcome; omitting it returns every
 * outcome, and `discTypes` in the response always lists all of them with live
 * counts for the current search and date range - counted *before* the
 * `discType` filter is applied, so selecting one never zeroes the others.
 *
 * Legacy difference: legacy filtered `PhoneNo` in the browser after the page
 * had already been cut, so the phone search only ever matched the 20 rows
 * currently on screen. Here it is part of the WHERE clause and paginates
 * correctly.
 */

function toISODate(value: unknown): string | null {
  const s = String(value ?? '').trim().slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null
}

/** "2026-09-23" -> "26-27". The financial year runs April to March here. */
function fyLabel(isoDay: string): string {
  const year = Number(isoDay.slice(0, 4))
  const startMonth = Number(isoDay.slice(5, 7))
  const y = startMonth >= 4 ? year : year - 1
  return `${String(y % 100).padStart(2, '0')}-${String((y + 1) % 100).padStart(2, '0')}`
}

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(500, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10) || 20))
  const offset = (page - 1) * limit

  const startDate = toISODate(searchParams.get('startDate'))
  const endDate = toISODate(searchParams.get('endDate'))
  const name = searchParams.get('PatientName')?.trim() || searchParams.get('name')?.trim() || ''
  const admId = searchParams.get('AdmitionId')?.trim() || ''
  const disNo = searchParams.get('DisCerNo')?.trim() || ''
  const phone = searchParams.get('PhoneNo')?.trim() || searchParams.get('phone')?.trim() || ''
  // Whitelisted against the known outcomes before it reaches SQL, so a
  // hand-edited value cannot become an arbitrary filter expression, and a
  // number that no certificate carries returns everything rather than nothing.
  // `discType=null` is the one literal that filters for a NULL DiscType, the
  // same sentinel `/api/admissions?status=null` already uses.
  const rawType = searchParams.get('discType')?.trim()
  const parsedType = rawType !== undefined && /^\d{1,2}$/.test(rawType) ? Number(rawType) : Number.NaN
  const typeFilter =
    rawType === 'null'
      ? { kind: 'null' as const }
      : DISCHARGE_TYPES.some((t) => t.value === parsedType)
        ? { kind: 'value' as const, value: parsedType }
        : null

  const whereParts: string[] = ['d."hospital_id" = $1::integer']
  const params: unknown[] = [tenant.hospitalId]
  let idx = 2

  const like: string[] = []
  if (name) {
    params.push(`%${name}%`)
    like.push(`a."PatientName" ILIKE $${idx}`)
    idx += 1
  }
  if (admId) {
    params.push(`%${admId}%`)
    // `admition` has no UHID column in this database - the legacy print page
    // renders one, but it would always be blank. Admission matching is on the
    // two id columns the table actually has.
    like.push(`d."AdmitionId" ILIKE $${idx}`, `a."AdmitionNo" ILIKE $${idx}`, `a."PatientId" ILIKE $${idx}`)
    idx += 1
  }
  if (disNo) {
    params.push(`%${disNo}%`)
    like.push(`d."DisCerNo" ILIKE $${idx}`, `d."DisCerId" ILIKE $${idx}`)
    idx += 1
  }
  if (phone) {
    params.push(`%${phone}%`)
    like.push(`a."PhoneNo" ILIKE $${idx}`)
    idx += 1
  }
  if (like.length > 0) whereParts.push(`(${like.join(' OR ')})`)

  if (startDate) {
    params.push(startDate)
    whereParts.push(`CAST(d."DisCerDate" AS date) >= $${idx}::date`)
    idx += 1
  }
  if (endDate) {
    params.push(endDate)
    whereParts.push(`CAST(d."DisCerDate" AS date) <= $${idx}::date`)
    idx += 1
  }
  const whereSql = whereParts.join(' AND ')

  const joins = `FROM "discert" d
    LEFT JOIN "admition" a ON a."AdmitionId" = d."AdmitionId" AND a."hospital_id" = d."hospital_id"`

  try {
    // Counted without the discType filter so every option keeps a number.
    const typeRows = await prisma.$queryRawUnsafe<{ DiscType: number | null; count: number }[]>(
      `SELECT d."DiscType", COUNT(*)::integer AS count ${joins}
        WHERE ${whereSql}
        GROUP BY 1
        ORDER BY 2 DESC`,
      ...params
    )
    const discTypes = typeRows
      .map((r) => ({ DiscType: r.DiscType === null ? null : Number(r.DiscType), count: Number(r.count) }))
      .reduce<{ DiscType: number | null; count: number }[]>((acc, r) => {
        const hit = acc.find((a) => a.DiscType === r.DiscType)
        if (hit) hit.count += r.count
        else acc.push(r)
        return acc
      }, [])

    let rowsIdx = idx
    let typeSql = ''
    if (typeFilter?.kind === 'value') {
      params.push(typeFilter.value)
      typeSql = ` AND d."DiscType" = $${rowsIdx}::integer`
      rowsIdx += 1
    } else if (typeFilter?.kind === 'null') {
      typeSql = ` AND d."DiscType" IS NULL`
    }
    const filtered = `${whereSql}${typeSql}`

    const countRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
      `SELECT COUNT(*)::integer AS total ${joins} WHERE ${filtered}`,
      ...params
    )
    const total = Number(countRows[0]?.total ?? 0)

    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT d."DisCerId", d."DisCerNo", d."DisCerDate", d."DisCerTime", d."AdmitionId",
              d."DiscType", d."Remarks", d."Follow", d."OtDate", d."UserId",
              d."G" AS "significantFindings",
              d."C" AS "investigationResults",
              d."F" AS "conditionAtDischarge",
              d."E" AS "followUp",
              a."PatientName", a."Age", a."AgeType", a."Sex", a."PhoneNo",
              a."BedId", b."Bed", di."Department" AS "DepartmentName",
              (SELECT COUNT(*)::integer FROM "discertdtl" m
                WHERE m."DisCerId" = d."DisCerId"
                  AND m."hospital_id" = d."hospital_id") AS "MedicineCount"
         ${joins}
         LEFT JOIN "bedmaster" b ON b."BedId" = a."BedId" AND b."hospital_id" = a."hospital_id"
         LEFT JOIN "departmentindoor" di ON di."DepartmentId" = a."DepartmentId" AND di."hospital_id" = a."hospital_id"
        WHERE ${filtered}
        ORDER BY d."DisCerDate" DESC NULLS LAST, d."DisCerId" DESC
        LIMIT $${rowsIdx}::integer OFFSET $${rowsIdx + 1}::integer`,
      ...params,
      limit,
      offset
    )

    return NextResponse.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      discTypes,
    })
  } catch (e) {
    console.error('discert list error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  let body: Record<string, unknown>
  try {
    body = ((await request.json()) ?? {}) as Record<string, unknown>
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const today = new Date()
  const isoToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

  const rawDate = String(body.DisCerDate ?? '').trim().slice(0, 10)
  const disCerDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : isoToday

  const disCerTime = String(body.DisCerTime ?? '').trim().slice(0, 10) || null
  const admitionId = String(body.AdmitionId ?? '').trim().slice(0, 20) || null
  const remarks = String(body.Remarks ?? '').trim().slice(0, 100) || null
  const discType = Number.isFinite(Number(body.DiscType)) ? Math.trunc(Number(body.DiscType)) : 0
  const otTypeId = Number.isFinite(Number(body.OTTypeId)) ? Math.trunc(Number(body.OTTypeId)) : 0

  // Only the four text blocks the form edits; the other single-letter columns
  // are not written by the create path in legacy either.
  const blocks: Record<string, string | null> = {
    G: String(body.significantFindings ?? '').trim().slice(0, 8000) || null,
    C: String(body.investigationResults ?? '').trim().slice(0, 8000) || null,
    F: String(body.conditionAtDischarge ?? '').trim().slice(0, 8000) || null,
    E: String(body.followUp ?? '').trim().slice(0, 8000) || null,
  }

  if (admitionId) {
    try {
      const owner = await prisma.$queryRawUnsafe<{ AdmitionId: string }[]>(
        `SELECT "AdmitionId" FROM "admition" WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer LIMIT 1`,
        admitionId,
        tenant.hospitalId
      )
      if (!owner[0]) {
        return NextResponse.json(
          { success: false, message: 'Admission not found for this hospital' },
          { status: 400 }
        )
      }
    } catch (e) {
      console.error('discert create admission check failed:', e)
      return NextResponse.json({ success: false, message: 'Server error' }, { status: 500 })
    }
  }

  try {
    const fy = fyLabel(disCerDate)
    // `DisCerId` is a plain varchar with no unique index, so MAX()+1 alone
    // hands the same number to two certificates created in the same second.
    // The advisory lock is held for the rest of the transaction, which covers
    // both the read and the insert, and the insert now happens inside the
    // transaction that read the sequence rather than after it.
    const { disCerId, disCerNo } = await prisma.$transaction(async (tx) => {
      // ::text because the function returns void, which Prisma cannot
      // deserialise from a raw query.
      await tx.$queryRawUnsafe(
        `SELECT pg_advisory_xact_lock($1::integer, hashtext($2))::text`,
        tenant.hospitalId,
        `discert/${fy}`
      )
      const rows = await tx.$queryRawUnsafe<{ maxseq: number | null }[]>(
        `SELECT MAX(NULLIF(SUBSTRING("DisCerId" FROM '^(\d+)'), '')::integer) AS maxseq
           FROM "discert"
          WHERE "DisCerId" LIKE $1
            AND "hospital_id" = $2::integer`,
        `%/${fy}`,
        tenant.hospitalId
      )
      const next = String((rows[0]?.maxseq ?? 0) + 1).padStart(6, '0')
      const id = `${next}/${fy}`
      const no = String(body.DisCerNo ?? '').trim().slice(0, 15) || `D-${id}`

      await tx.$executeRawUnsafe(
        `INSERT INTO "discert" (
           "DisCerId", "hospital_id", "DisCerNo", "DisCerTime", "DisCerDate", "AdmitionId",
           "DischargeTemplateId", "DiscType", "UserId", "Remarks", "OTTypeId",
           "G", "C", "F", "E"
         ) VALUES (
           $1, $2::integer, $3, $4, $5::timestamp, $6,
           NULL, $7::integer, $8::integer, $9, $10::integer,
           $11, $12, $13, $14
         )`,
        id,
        tenant.hospitalId,
        no,
        disCerTime,
        disCerDate,
        admitionId,
        discType,
        0,
        remarks,
        otTypeId,
        blocks.G,
        blocks.C,
        blocks.F,
        blocks.E
      )
      return { disCerId: id, disCerNo: no }
    }, { maxWait: 10000, timeout: 20000 })

    return NextResponse.json({ success: true, data: { DisCerId: disCerId, DisCerNo: disCerNo } })
  } catch (e) {
    console.error('discert create error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}
