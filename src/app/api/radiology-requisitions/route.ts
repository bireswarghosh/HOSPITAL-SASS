import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/radiology-requisitions` - data for the Radiology Requisition screen.
 *
 * The legacy screen (`RadiologyRequisition.jsx`) was a layout shell like its
 * Sample Collection twin: hardcoded patient lists, an empty grid and inert
 * buttons. Radiology requisitions are not stored as their own workflow here
 * (`radreq` holds a single historical row), but every imaging test line lives in
 * `casedtl01`, classified by the test's sub-department. Those lines are the
 * requisitions, so this route reads them and joins `radreq` only for its number.
 *
 * - `mode=patients`: cases in the date range that have at least one radiology
 *   line, split OPD / IPD, with requested / collected / reported counts.
 * - `mode=rows&caseId=…`: that case's radiology lines with requisition number,
 *   date, department and flow stage.
 */

/** CT SCAN, USG, X-RAY, CT GUIDED FNSE, USG GUIDED FNAC, M.R.I. */
const RADIOLOGY_DEPARTMENT_IDS = [2, 7, 8, 11, 12, 13]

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
  const departmentIds = RADIOLOGY_DEPARTMENT_IDS

  const dayOf = (v: unknown): string => {
    if (v === null || v === undefined || v === '') return ''
    if (v instanceof Date) return v.toISOString().slice(0, 10)
    const s = String(v)
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
    const d = new Date(s)
    return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
  }

  try {
    if (mode === 'rows') {
      if (!caseId) return NextResponse.json({ success: true, data: [] })

      const rows = await prisma.$queryRawUnsafe<
        {
          CaseId: string
          RadReqNo: string | null
          TestId: string | null
          TestName: string | null
          Department: string | null
          SubDepartment: string | null
          CollDate: string | null
          CollTime: string | null
          LabRcptDate: string | null
          LabRcptTime: string | null
          DeliveryDate: string | null
          ReportDate: string | null
          Delivery: string | null
          PPBarCode: string | null
          DPSlip: Date | null
          CaseDate: Date | null
          PatientName: string | null
        }[]
      >(
        `SELECT cd."CaseId",
                rr."RadReqNo",
                cd."TestId",
                t."Test" AS "TestName",
                d."Department",
                sd."SubDepartment",
                cd."CollDate", cd."CollTime",
                cd."LabRcptDate", cd."LabRcptTime",
                cd."DeliveryDate", cd."ReportDate", cd."Delivery",
                cd."PPBarCode",
                rr."DPSlip",
                c."CaseDate",
                c."PatientName"
         FROM "casedtl01" cd
         JOIN "case01" c ON c."CaseId" = cd."CaseId" AND c."hospital_id" = cd."hospital_id"
         JOIN "test" t ON t."TestId" = NULLIF(cd."TestId", '')::int AND t."hospital_id" = cd."hospital_id"
         JOIN "subdepartment" sd ON sd."SubDepartmentId" = t."SubDepartmentId" AND sd."hospital_id" = cd."hospital_id"
         JOIN "department" d ON d."DepartmentId" = sd."DepartmentId" AND d."hospital_id" = sd."hospital_id"
         LEFT JOIN "radreq" rr ON rr."CaseId" = cd."CaseId" AND rr."hospital_id" = cd."hospital_id"
         WHERE cd."hospital_id" = $1::integer
           AND cd."CaseId" = $2
           AND d."DepartmentId" = ANY($3::int[])
         ORDER BY cd."SlNo" NULLS LAST, cd."id" ASC
         LIMIT $4::integer`,
        session.hospitalId,
        caseId,
        departmentIds,
        ROW_LIMIT
      )

      const mapped = rows.map((r) => {
        const collectedDate = r.CollDate || r.LabRcptDate || r.DeliveryDate || null
        const collected = Boolean(collectedDate) || Boolean(r.DPSlip)
        const reported = Boolean(r.ReportDate) || String(r.Delivery ?? '').toUpperCase() === 'Y'
        return {
          radReqNo: r.RadReqNo?.trim() || '—',
          testId: r.TestId,
          test: r.TestName ?? `Test #${r.TestId ?? ''}`,
          caseNo: r.CaseId,
          caseDate: dayOf(r.CaseDate),
          patient: r.PatientName ?? '',
          dept: r.Department ?? r.SubDepartment ?? '—',
          subDept: r.SubDepartment ?? '',
          barcode: r.PPBarCode ?? '',
          requestedDate: dayOf(r.CaseDate),
          collectedDate: dayOf(collectedDate ?? r.DPSlip),
          reportedDate: dayOf(r.ReportDate) || (reported ? dayOf(collectedDate) : ''),
          colTime: r.CollTime ?? r.LabRcptTime ?? '',
          stage: reported ? ('Report Done' as const) : collected ? ('Collected' as const) : ('Requested' as const),
          date: dayOf(collectedDate ?? r.ReportDate ?? r.DPSlip),
        }
      })

      const needle = q.toLowerCase()
      const filtered = mapped.filter((r) => {
        if (status === 'pending' && r.stage === 'Report Done') return false
        if (status === 'complete' && r.stage !== 'Report Done') return false
        if (!needle) return true
        if (searchBy === 'Lab No.') return r.radReqNo.toLowerCase().includes(needle)
        if (searchBy === 'Barcode No.') return r.barcode.toLowerCase().includes(needle)
        return r.caseNo.toLowerCase().includes(needle) || r.patient.toLowerCase().includes(needle)
      })

      return NextResponse.json({ success: true, data: filtered })
    }

    const conds: string[] = ['c."hospital_id" = $1::integer']
    const params: unknown[] = [session.hospitalId]
    let idx = 2
    if (dateFrom) {
      conds.push(`CAST(c."CaseDate" AS date) >= $${idx}::date`)
      params.push(dateFrom)
      idx += 1
    }
    if (dateTo) {
      conds.push(`CAST(c."CaseDate" AS date) <= $${idx}::date`)
      params.push(dateTo)
      idx += 1
    }
    if (q) {
      conds.push(`(c."CaseNo" ILIKE $${idx} OR c."CaseId" ILIKE $${idx} OR c."PatientName" ILIKE $${idx})`)
      params.push(`%${q}%`)
      idx += 1
    }
    params.push(departmentIds)
    const deptIdx = idx
    idx += 1
    params.push(PATIENT_LIMIT)

    const rows = await prisma.$queryRawUnsafe<
      {
        CaseId: string
        CaseNo: string | null
        PatientName: string | null
        OPDYN: string | null
        Phone: string | null
        total: number
        collected: number
        reported: number
      }[]
    >(
      `SELECT c."CaseId", c."CaseNo", c."PatientName", c."OPDYN", c."Phone",
              COUNT(cd.id)::int AS total,
              COUNT(cd.id) FILTER (
                WHERE COALESCE(NULLIF(TRIM(cd."CollDate"), ''),
                               NULLIF(TRIM(cd."LabRcptDate"), ''),
                               NULLIF(TRIM(cd."DeliveryDate"), '')) IS NOT NULL
                   OR rr."DPSlip" IS NOT NULL
              )::int AS collected,
              COUNT(cd.id) FILTER (
                WHERE NULLIF(TRIM(cd."ReportDate"), '') IS NOT NULL
                   OR UPPER(COALESCE(cd."Delivery", '')) = 'Y'
              )::int AS reported
       FROM "case01" c
       JOIN "casedtl01" cd ON cd."CaseId" = c."CaseId" AND cd."hospital_id" = c."hospital_id"
       JOIN "test" t ON t."TestId" = NULLIF(cd."TestId", '')::int AND t."hospital_id" = cd."hospital_id"
       JOIN "subdepartment" sd ON sd."SubDepartmentId" = t."SubDepartmentId" AND sd."hospital_id" = cd."hospital_id"
       JOIN "department" d ON d."DepartmentId" = sd."DepartmentId" AND d."hospital_id" = sd."hospital_id"
       LEFT JOIN "radreq" rr ON rr."CaseId" = c."CaseId" AND rr."hospital_id" = c."hospital_id"
       WHERE ${conds.join(' AND ')} AND d."DepartmentId" = ANY($${deptIdx}::int[])
       GROUP BY c."CaseId", c."CaseNo", c."PatientName", c."OPDYN", c."Phone", c."CaseDate", c."CaseTime"
       ORDER BY c."CaseDate" DESC, c."CaseTime" DESC NULLS LAST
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
    for (const r of rows) {
      const isIpd = String(r.OPDYN ?? '').toUpperCase() === 'N' || /^IP/i.test(String(r.CaseNo ?? ''))
      const item = {
        caseNo: String(r.CaseNo ?? r.CaseId),
        name: String(r.PatientName ?? '—'),
        caseId: String(r.CaseId),
        phone: r.Phone ?? null,
        total: Number(r.total) || 0,
        collected: Number(r.collected) || 0,
        reported: Number(r.reported) || 0,
      }
      ;(isIpd ? ipd : opd).push(item)
    }

    return NextResponse.json({ success: true, data: { opd, ipd }, total: opd.length + ipd.length })
  } catch (e) {
    console.error('[radiology-requisitions] failed', e)
    return NextResponse.json(
      { success: false, message: 'Could not load radiology requisitions' },
      { status: 500 }
    )
  }
}
