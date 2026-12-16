import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * Ported from legacy `GET /case-dtl-01/agent-wise-report`
 * (`lords_backend-main/controllers/caseDtl01.controller.js#getAgentWiseReport`).
 *
 * Legacy read `Case01` / `CaseDtl01` / `MoneyReceipt01` with **no tenant filter at
 * all**; every hospital in the deployment saw the same numbers. The queries below
 * add `hospital_id` to all three tables, so the report is per-tenant.
 *
 * `hospital_id` on the two child tables is redundant with `Case01.CaseId` /
 * `MoneyReceipt01.ReffId` but is asserted anyway: it is the only thing standing
 * between a mistyped join and a cross-tenant leak.
 *
 * Legacy shape is preserved exactly - `{ success, data: [{ agentName, cases }] }`
 * sorted by agent name - because the page's grouping, subtotals and due filter are
 * all driven off it. The `agentId` key is added: legacy grouped on `AgentId || 0`
 * and then threw the id away, which merged every agent-less case into one group
 * whose name happened to be the empty string. Carrying the id lets the page keep
 * the same grouping while still being able to label the group.
 */

export const dynamic = 'force-dynamic'

type CaseRow = {
  CaseId: string
  CaseNo: string | null
  CaseDate: Date | string | null
  PatientName: string | null
  Total: number | string | null
  DescAmt: number | string | null
  GrossAmt: number | string | null
  Advance: number | string | null
  Balance: number | string | null
  AgentId: number | null
  AgentName: string | null
  DoctorName: string | null
}

type TestRow = {
  CaseId: string
  TestId: string | null
  DtlRate: string | number | null
  CancelTast: string | null
  TestName: string | null
}

type ReceiptRow = {
  ReffId: string
  TotalPaid: number | string | null
  TotalDisc: number | string | null
}

function toISODateString(value: unknown): string {
  const s = String(value ?? '')
  return s.length >= 10 ? s.slice(0, 10) : s
}

/**
 * Legacy parsed with `parseFloat`, so a blank rate became 0 and anything
 * unparseable became NaN - which then poisoned every total in the report. The
 * database holds no non-numeric rates, so the NaN branch never fired in practice;
 * it is clamped to 0 here rather than reproduced.
 */
function toNumber(value: unknown): number {
  const n = Number.parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : 0
}

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const fromDate = toISODateString(searchParams.get('fromDate'))
  const toDate = toISODateString(searchParams.get('toDate'))

  if (!fromDate || !toDate) {
    return NextResponse.json(
      { success: false, message: 'fromDate and toDate required' },
      { status: 400 }
    )
  }

  // Legacy rejected anything over 31 days with a 400 to bound CPU load, and the
  // page works around that by walking the range in 30-day windows. The cap is
  // kept so the page keeps behaving the same way, and so one stray request cannot
  // drag 200k case rows through three joins.
  const from = new Date(`${fromDate}T00:00:00Z`)
  const to = new Date(`${toDate}T00:00:00Z`)
  const diffDays = (to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24)
  if (!Number.isFinite(diffDays) || diffDays > 31) {
    return NextResponse.json(
      { success: false, message: 'Date range cannot exceed 31 days' },
      { status: 400 }
    )
  }
  if (diffDays < 0) {
    return NextResponse.json(
      { success: false, message: 'fromDate cannot be after toDate' },
      { status: 400 }
    )
  }

  const agentIds = (searchParams.get('agentIds') ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
    .map((id) => Number.parseInt(id, 10))
    .filter((id) => Number.isInteger(id))

  // ---- Step 1: cases with agent + doctor (no test join; this is the heavy table)
  const params: unknown[] = [tenant.hospitalId, `${fromDate} 00:00:00`, toDate]
  let agentWhere = ''
  if (agentIds.length > 0) {
    agentWhere = ` AND c."AgentId" = ANY($4::int[])`
    params.push(agentIds)
  }

  const caseRows = await prisma.$queryRawUnsafe<CaseRow[]>(
    `SELECT c."CaseId", c."CaseNo", c."CaseDate", c."PatientName",
            c."Total", c."DescAmt", c."GrossAmt", c."Advance", c."Balance", c."AgentId",
            COALESCE(a."Agent", '') AS "AgentName",
            COALESCE(dm."Doctor", '') AS "DoctorName"
     FROM "case01" c
     LEFT JOIN "agent" a ON c."AgentId" = a."AgentId" AND a."hospital_id" = c."hospital_id"
     LEFT JOIN "doctormaster" dm ON c."DoctorId" = dm."DoctorId" AND dm."hospital_id" = c."hospital_id"
     WHERE c."hospital_id" = $1::integer
       AND c."CaseDate" >= $2::timestamp
       AND c."CaseDate" < ($3::date + INTERVAL '1 day')
       ${agentWhere}
     ORDER BY a."Agent" ASC, c."CaseDate" ASC`,
    ...params
  )

  if (caseRows.length === 0) {
    return NextResponse.json({ success: true, data: [], dateRange: { fromDate, toDate } })
  }

  const caseIds = [...new Set(caseRows.map((r) => r.CaseId))]
  const idList = caseIds.map((id) => `'${String(id).replace(/'/g, "''")}'`).join(',')

  // ---- Step 2: test lines for the matched cases only.
  // `casedtl01."TestId"` is text and `test."TestId"` is an integer, so the join
  // needs a cast that MySQL applied implicitly. ~3.2k detail rows point at a
  // TestId with no master row; legacy fell back to printing the raw id, so the
  // same COALESCE is used here.
  const testRows = await prisma.$queryRawUnsafe<TestRow[]>(
    `SELECT cd."CaseId", cd."TestId", cd."Rate" AS "DtlRate", cd."CancelTast",
            t."Test" AS "TestName"
     FROM "casedtl01" cd
     LEFT JOIN "test" t ON t."TestId"::text = cd."TestId" AND t."hospital_id" = cd."hospital_id"
     WHERE cd."hospital_id" = $1::integer
       AND cd."CaseId" IN (${idList})`,
    tenant.hospitalId
  )

  // ---- Step 3: money actually received per case (all receipts summed).
  const receiptRows = await prisma.$queryRawUnsafe<ReceiptRow[]>(
    `SELECT "ReffId", COALESCE(SUM("Amount"), 0) AS "TotalPaid",
            COALESCE(SUM("DiscAmt"), 0) AS "TotalDisc"
     FROM "moneyreceipt01"
     WHERE "hospital_id" = $1::integer
       AND "ReffId" IN (${idList})
     GROUP BY "ReffId"`,
    tenant.hospitalId
  )

  const receiptMap = new Map<string, { paid: number; disc: number }>()
  for (const r of receiptRows) {
    receiptMap.set(r.ReffId, { paid: toNumber(r.TotalPaid), disc: toNumber(r.TotalDisc) })
  }

  const testsByCase = new Map<string, TestRow[]>()
  for (const t of testRows) {
    if (!t.CaseId) continue
    const list = testsByCase.get(t.CaseId)
    if (list) list.push(t)
    else testsByCase.set(t.CaseId, [t])
  }

  const groups = new Map<number, { agentId: number; agentName: string; cases: Map<string, unknown> }>()
  for (const row of caseRows) {
    const key = row.AgentId ?? 0
    let group = groups.get(key)
    if (!group) {
      group = { agentId: key, agentName: row.AgentName ?? '', cases: new Map() }
      groups.set(key, group)
    }
    if (group.cases.has(row.CaseId)) continue
    const receipt = receiptMap.get(row.CaseId) ?? { paid: 0, disc: 0 }
    group.cases.set(row.CaseId, {
      CaseId: row.CaseId,
      CaseNo: row.CaseNo ?? '',
      CaseDate: row.CaseDate,
      PatientName: row.PatientName ?? '',
      DoctorName: row.DoctorName ?? '',
      Total: toNumber(row.Total),
      DescAmt: toNumber(row.DescAmt),
      GrossAmt: toNumber(row.GrossAmt),
      Advance: toNumber(row.Advance),
      ReceiptDiscount: receipt.disc,
      ReceiptPaid: receipt.paid,
      Balance: toNumber(row.Balance),
      tests: (testsByCase.get(row.CaseId) ?? []).map((t) => ({
        TestId: t.TestId ?? '',
        TestName: t.TestName || t.TestId || '',
        Rate: toNumber(t.DtlRate),
        CancelTast: t.CancelTast,
      })),
    })
  }

  const data = [...groups.values()]
    .map((g) => ({
      agentId: g.agentId,
      agentName: g.agentName,
      cases: [...g.cases.values()],
    }))
    .sort((a, b) => a.agentName.localeCompare(b.agentName))

  return NextResponse.json({
    success: true,
    data,
    count: data.reduce((n, g) => n + g.cases.length, 0),
    agentCount: data.length,
    dateRange: { fromDate, toDate },
  })
}
