import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { ensureDietChartTables, resolveDefaultTemplateId } from '@/lib/diet-chart'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const status = (searchParams.get('status') ?? 'discharged').trim()
  const search = (searchParams.get('search') ?? '').trim()
  const admitionIdFilter = (searchParams.get('admitionId') ?? '').trim()
  const startDate = (searchParams.get('startDate') ?? '').trim()
  const endDate = (searchParams.get('endDate') ?? '').trim()
  const rawTplId = searchParams.get('templateId')
  const page = Math.max(parseInt(searchParams.get('page') ?? '1', 10) || 1, 1)
  const limit = Math.min(Math.max(parseInt(searchParams.get('limit') ?? '20', 10) || 20, 1), 1000)
  const offset = (page - 1) * limit

  try {
    await ensureDietChartTables(tenant.hospitalId)
    let resolvedTplId = rawTplId ? parseInt(rawTplId, 10) : 0
    if (!resolvedTplId) {
      resolvedTplId = await resolveDefaultTemplateId(tenant.hospitalId)
    }

    let rows: Array<Record<string, unknown>> = []
    let total = 0

    if (status === 'discharged' && !admitionIdFilter) {
      const whereParts: string[] = ['d."hospital_id" = $1::integer']
      const params: unknown[] = [tenant.hospitalId]

      if (search) {
        params.push(`%${search}%`)
        const p = `$${params.length}`
        whereParts.push(
          `(a."PatientName" ILIKE ${p} OR a."AdmitionId" ILIKE ${p} OR a."AdmitionNo" ILIKE ${p} OR a."PhoneNo" ILIKE ${p} OR d."DisCerNo" ILIKE ${p})`
        )
      }
      if (startDate && endDate) {
        params.push(startDate, endDate)
        whereParts.push(
          `d."DisCerDate" >= $${params.length - 1}::date AND d."DisCerDate" < ($${params.length}::date + INTERVAL '1 day')`
        )
      } else if (startDate) {
        params.push(startDate)
        whereParts.push(`d."DisCerDate" >= $${params.length}::date`)
      } else if (endDate) {
        params.push(endDate)
        whereParts.push(`d."DisCerDate" < ($${params.length}::date + INTERVAL '1 day')`)
      }

      const whereSql = whereParts.join(' AND ')
      const tplParamIdx = params.length + 1
      const limIdx = params.length + 2
      const offIdx = params.length + 3

      const [dataRows, countRows] = await Promise.all([
        prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
          `SELECT a."AdmitionId", a."AdmitionNo", a."PatientName", a."PhoneNo", a."Age", a."AgeType",
                  a."Sex", a."AdmitionDate", a."Discharge",
                  dm."Doctor" AS "DoctorName", b."Bed" AS "BedName",
                  d."DisCerId", d."DisCerNo", d."DisCerDate",
                  pdc."id" AS patient_diet_chart_id, pdc."google_doc_id", pdc."html_content",
                  pdc."updated_by", COALESCE(pdc."template_id", $${tplParamIdx}::integer) AS template_id
             FROM "discert" d
             INNER JOIN "admition" a
               ON a."AdmitionId" = d."AdmitionId" AND a."hospital_id" = d."hospital_id"
             LEFT JOIN "doctormaster" dm
               ON dm."DoctorId" = a."UCDoctor1Id" AND dm."hospital_id" = a."hospital_id"
             LEFT JOIN "bedmaster" b
               ON b."BedId" = a."BedId" AND b."hospital_id" = a."hospital_id"
             LEFT JOIN "patient_diet_charts" pdc
               ON pdc."hospital_id" = d."hospital_id"
              AND pdc."admition_id" = a."AdmitionId"
              AND pdc."template_id" = $${tplParamIdx}::integer
            WHERE ${whereSql}
            ORDER BY d."DisCerDate" DESC NULLS LAST, d."DisCerId" DESC
            LIMIT $${limIdx}::integer OFFSET $${offIdx}::integer`,
          ...params,
          resolvedTplId,
          limit,
          offset
        ),
        prisma.$queryRawUnsafe<{ total: number }[]>(
          `SELECT COUNT(*)::integer AS total
             FROM "discert" d
             INNER JOIN "admition" a
               ON a."AdmitionId" = d."AdmitionId" AND a."hospital_id" = d."hospital_id"
            WHERE ${whereSql}`,
          ...params
        ),
      ])
      rows = dataRows
      total = countRows[0]?.total ?? 0
    } else {
      const whereParts: string[] = ['a."hospital_id" = $1::integer']
      const params: unknown[] = [tenant.hospitalId]

      if (admitionIdFilter) {
        params.push(admitionIdFilter)
        whereParts.push(`a."AdmitionId" = $${params.length}`)
      } else if (status === 'admitted') {
        whereParts.push(`(a."Discharge" IS NULL OR a."Discharge" <> 'Y')`)
      }

      if (search) {
        params.push(`%${search}%`)
        const p = `$${params.length}`
        whereParts.push(
          `(a."PatientName" ILIKE ${p} OR a."AdmitionId" ILIKE ${p} OR a."AdmitionNo" ILIKE ${p} OR a."PhoneNo" ILIKE ${p})`
        )
      }
      if (startDate && endDate) {
        params.push(startDate, endDate)
        whereParts.push(
          `a."AdmitionDate" >= $${params.length - 1}::date AND a."AdmitionDate" < ($${params.length}::date + INTERVAL '1 day')`
        )
      } else if (startDate) {
        params.push(startDate)
        whereParts.push(`a."AdmitionDate" >= $${params.length}::date`)
      } else if (endDate) {
        params.push(endDate)
        whereParts.push(`a."AdmitionDate" < ($${params.length}::date + INTERVAL '1 day')`)
      }

      const whereSql = whereParts.join(' AND ')
      const tplParamIdx = params.length + 1
      const limIdx = params.length + 2
      const offIdx = params.length + 3

      const [dataRows, countRows] = await Promise.all([
        prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
          `SELECT a."AdmitionId", a."AdmitionNo", a."PatientName", a."PhoneNo", a."Age", a."AgeType",
                  a."Sex", a."AdmitionDate", a."Discharge",
                  dm."Doctor" AS "DoctorName", b."Bed" AS "BedName",
                  pdc."id" AS patient_diet_chart_id, pdc."google_doc_id", pdc."html_content",
                  pdc."updated_by", COALESCE(pdc."template_id", $${tplParamIdx}::integer) AS template_id
             FROM "admition" a
             LEFT JOIN "doctormaster" dm
               ON dm."DoctorId" = a."UCDoctor1Id" AND dm."hospital_id" = a."hospital_id"
             LEFT JOIN "bedmaster" b
               ON b."BedId" = a."BedId" AND b."hospital_id" = a."hospital_id"
             LEFT JOIN "patient_diet_charts" pdc
               ON pdc."hospital_id" = a."hospital_id"
              AND pdc."admition_id" = a."AdmitionId"
              AND pdc."template_id" = $${tplParamIdx}::integer
            WHERE ${whereSql}
            ORDER BY a."AdmitionDate" DESC NULLS LAST, a."AdmitionId" DESC
            LIMIT $${limIdx}::integer OFFSET $${offIdx}::integer`,
          ...params,
          resolvedTplId,
          limit,
          offset
        ),
        prisma.$queryRawUnsafe<{ total: number }[]>(
          `SELECT COUNT(*)::integer AS total FROM "admition" a WHERE ${whereSql}`,
          ...params
        ),
      ])

      if (dataRows.length > 0) {
        const admIds = dataRows.map((r) => String(r.AdmitionId ?? ''))
        const discRows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
          `SELECT "AdmitionId", "DisCerId", "DisCerNo", "DisCerDate"
             FROM "discert"
            WHERE "hospital_id" = $1::integer AND "AdmitionId" = ANY($2::text[])
            ORDER BY "DisCerDate" DESC NULLS LAST, "DisCerId" DESC`,
          tenant.hospitalId,
          admIds
        )
        const discMap = new Map<string, Record<string, unknown>>()
        for (const dr of discRows) {
          const aid = String(dr.AdmitionId ?? '')
          if (!discMap.has(aid)) discMap.set(aid, dr)
        }
        rows = dataRows.map((r) => {
          const d = discMap.get(String(r.AdmitionId ?? ''))
          return d
            ? { ...r, DisCerId: d.DisCerId, DisCerNo: d.DisCerNo, DisCerDate: d.DisCerDate }
            : { ...r, DisCerId: null, DisCerNo: null, DisCerDate: null }
        })
      } else {
        rows = dataRows
      }
      total = countRows[0]?.total ?? 0
    }

    return NextResponse.json({
      success: true,
      data: rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      templateId: resolvedTplId,
    })
  } catch (e) {
    console.error('diet-chart-docs patients error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}
