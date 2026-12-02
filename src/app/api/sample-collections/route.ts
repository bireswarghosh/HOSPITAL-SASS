import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/sample-collections` - data for the Sample Collection screen.
 *
 * The legacy screen (`SampleCollection.jsx`) was a layout shell: both patient
 * lists and the collection grid were hardcoded arrays and every footer button
 * was inert. This route supplies the same three panes from real tables:
 *
 * - `mode=patients` (default): cases with activity in the date range, split into
 *   OPD and IPD lists - the legacy "Patient List on Date Range" panels.
 * - `mode=rows&caseId=…`: that case's test lines with their lab number, barcode,
 *   collection date and department - the legacy left-hand grid.
 *
 * Everything is tenant-scoped. `q` narrows by case no / patient name (patients)
 * or by lab no / barcode / case no (rows); `status` keeps only pending or only
 * completed collections.
 */

const PATIENT_LIMIT = 300
const ROW_LIMIT = 500

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const mode = searchParams.get('mode') === 'rows' ? 'rows' : 'patients'
  const q = (searchParams.get('q') ?? '').trim().slice(0, 100)
  const searchBy = (searchParams.get('searchBy') ?? 'Case No.').trim()
  const status = (searchParams.get('status') ?? 'All').trim().toLowerCase()
  const dateFrom = (searchParams.get('from') ?? '').trim()
  const dateTo = (searchParams.get('to') ?? '').trim()
  const caseId = (searchParams.get('caseId') ?? '').trim()

  try {
    if (mode === 'rows') {
      if (!caseId) {
        return NextResponse.json({ success: true, data: [] })
      }
      const rows = await prisma.$queryRawUnsafe<
        {
          CaseId: string
          TestId: string | null
          TestName: string | null
          SubDepartment: string | null
          LabSlNo: string | null
          PPBarCode: string | null
          CollDate: Date | null
          CollTime: string | null
          LabRcptDate: Date | null
          LabRcptTime: string | null
          DeliveryDate: Date | null
          ReportDate: Date | null
          Delivery: string | null
          CaseDate: Date | null
          PatientName: string | null
        }[]
      >(
        `SELECT cd."CaseId",
                cd."TestId",
                t."Test" AS "TestName",
                sd."SubDepartment" AS "SubDepartment",
                cd."LabSlNo",
                cd."PPBarCode",
                cd."CollDate",
                cd."CollTime",
                cd."LabRcptDate",
                cd."LabRcptTime",
                cd."DeliveryDate",
                cd."ReportDate",
                cd."Delivery",
                c."CaseDate",
                c."PatientName"
         FROM "casedtl01" cd
         JOIN "case01" c ON c."CaseId" = cd."CaseId" AND c."hospital_id" = cd."hospital_id"
         LEFT JOIN "test" t ON t."TestId" = NULLIF(cd."TestId", '')::int AND t."hospital_id" = cd."hospital_id"
         LEFT JOIN "subdepartment" sd ON sd."SubDepartmentId" = t."SubDepartmentId" AND sd."hospital_id" = cd."hospital_id"
         WHERE cd."hospital_id" = $1::integer AND cd."CaseId" = $2
         ORDER BY cd."SlNo" NULLS LAST, cd."id" ASC
         LIMIT $3::integer`,
        session.hospitalId,
        caseId,
        ROW_LIMIT
      )

      /**
       * `casedtl01` stores its dates as text (legacy MySQL columns) while
       * `case01.CaseDate` is a real timestamp, so the same row can carry a
       * string and a Date. Normalise both to `YYYY-MM-DD`.
       */
      const dayOf = (v: unknown): string => {
        if (v === null || v === undefined || v === '') return ''
        if (v instanceof Date) return v.toISOString().slice(0, 10)
        const s = String(v)
        if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
        const d = new Date(s)
        return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
      }

      const mapped = rows.map((r) => {
        const collected = Boolean(r.CollDate || r.LabRcptDate || r.DeliveryDate)
        const reported = Boolean(r.ReportDate) || String(r.Delivery ?? '').toUpperCase() === 'Y'
        // This database leaves `LabSlNo`/`PPBarCode` blank on every row and
        // records reception in `LabRcptDate`, so the shown date falls back to it
        // rather than inventing an identifier.
        const labNo = r.LabSlNo?.trim() || r.PPBarCode?.trim() || '—'
        const collectedDate = r.CollDate || r.LabRcptDate || r.DeliveryDate || null
        return {
          labNo,
          date: dayOf(collectedDate ?? r.ReportDate),
          colTime: r.CollTime ?? r.LabRcptTime ?? '',
          caseNo: r.CaseId,
          caseDate: dayOf(r.CaseDate),
          patient: r.PatientName ?? '',
          dept: r.SubDepartment ?? '—',
          test: r.TestName ?? `Test #${r.TestId ?? ''}`,
          barcode: r.PPBarCode ?? '',
          // Flow: requested (the test line exists) -> collected -> report done.
          stage: reported ? ('Report Done' as const) : collected ? ('Collected' as const) : ('Requested' as const),
          requestedDate: dayOf(r.CaseDate),
          collectedDate: dayOf(collectedDate),
          reportedDate: dayOf(r.ReportDate) || (reported ? dayOf(collectedDate) : ''),
          status: reported ? 'Complete' : 'Pending',
        }
      })

      const needle = q.toLowerCase()
      const filtered = mapped.filter((r) => {
        if (status === 'pending' && r.status !== 'Pending') return false
        if (status === 'complete' && r.status !== 'Complete') return false
        if (!needle) return true
        if (searchBy === 'Lab No.') return r.labNo.toLowerCase().includes(needle)
        if (searchBy === 'Barcode No.') return r.barcode.toLowerCase().includes(needle)
        return (
          r.caseNo.toLowerCase().includes(needle) ||
          r.patient.toLowerCase().includes(needle)
        )
      })

      return NextResponse.json({ success: true, data: filtered })
    }

    const conds: string[] = ['"hospital_id" = $1::integer']
    const params: unknown[] = [session.hospitalId]
    let idx = 2
    if (dateFrom) {
      conds.push(`CAST("CaseDate" AS date) >= $${idx}::date`)
      params.push(dateFrom)
      idx += 1
    }
    if (dateTo) {
      conds.push(`CAST("CaseDate" AS date) <= $${idx}::date`)
      params.push(dateTo)
      idx += 1
    }
    if (q && (searchBy === 'Case No.' || searchBy === 'Lab No.' || searchBy === 'Barcode No.')) {
      conds.push(`("CaseNo" ILIKE $${idx} OR "CaseId" ILIKE $${idx} OR "PatientName" ILIKE $${idx})`)
      params.push(`%${q}%`)
      idx += 1
    }

    params.push(PATIENT_LIMIT)
    const rows = await prisma.$queryRawUnsafe<
      { CaseId: string; CaseNo: string | null; PatientName: string | null; OPDYN: string | null; Phone: string | null }[]
    >(
      `SELECT "CaseId", "CaseNo", "PatientName", "OPDYN", "Phone"
       FROM "case01"
       WHERE ${conds.join(' AND ')}
       ORDER BY "CaseDate" DESC, "CaseTime" DESC NULLS LAST
       LIMIT $${idx}::integer`,
      ...params
    )

    const opd: {
      caseNo: string
      name: string
      caseId: string
      phone: string | null
      total: number
      collected: number
      reported: number
    }[] = []
    const ipd: typeof opd = []

    // Per-case flow totals in one grouped query (not one query per patient).
    const caseIds = rows.map((r) => r.CaseId).filter(Boolean)
    const progress = new Map<string, { total: number; collected: number; reported: number }>()
    if (caseIds.length > 0) {
      const agg = await prisma.$queryRawUnsafe<
        { CaseId: string; total: number; collected: number; reported: number }[]
      >(
        `SELECT "CaseId",
                COUNT(*)::int AS total,
                COUNT(*) FILTER (
                  WHERE COALESCE(NULLIF(TRIM("CollDate"), ''),
                                 NULLIF(TRIM("LabRcptDate"), ''),
                                 NULLIF(TRIM("DeliveryDate"), '')) IS NOT NULL
                )::int AS collected,
                COUNT(*) FILTER (
                  WHERE NULLIF(TRIM("ReportDate"), '') IS NOT NULL
                     OR UPPER(COALESCE("Delivery", '')) = 'Y'
                )::int AS reported
         FROM "casedtl01"
         WHERE "hospital_id" = $1::integer AND "CaseId" = ANY($2::text[])
         GROUP BY "CaseId"`,
        session.hospitalId,
        caseIds
      )
      for (const a of agg) {
        progress.set(String(a.CaseId), {
          total: Number(a.total) || 0,
          collected: Number(a.collected) || 0,
          reported: Number(a.reported) || 0,
        })
      }
    }

    for (const r of rows) {
      const isIpd = String(r.OPDYN ?? '').toUpperCase() === 'N' || /^IP/i.test(String(r.CaseNo ?? ''))
      const p = progress.get(String(r.CaseId))
      const item = {
        caseNo: String(r.CaseNo ?? r.CaseId),
        name: String(r.PatientName ?? '—'),
        caseId: String(r.CaseId),
        phone: r.Phone ?? null,
        total: p?.total ?? 0,
        collected: p?.collected ?? 0,
        reported: p?.reported ?? 0,
      }
      ;(isIpd ? ipd : opd).push(item)
    }

    return NextResponse.json({
      success: true,
      data: { opd, ipd },
      total: opd.length + ipd.length,
    })
  } catch (e) {
    console.error('[sample-collections] failed', e)
    return NextResponse.json({ success: false, message: 'Could not load sample collections' }, { status: 500 })
  }
}
