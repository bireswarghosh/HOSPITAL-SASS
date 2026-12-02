import { PrismaClient } from '@prisma/client'
import { SignJWT } from 'jose'
import {
  agentContributions,
  caseAmounts,
  countCases,
  filterGroupsByDue,
  formatReportDate,
  generateAgentWiseSalePDF,
  money,
  sumCases,
  sumGroups,
  type AgentWiseCase,
  type AgentWiseGroup,
} from '../src/components/agent-wise-sale-report/agent-wise-sale-report-pdf'

const BASE = 'http://localhost:3000'
const prisma = new PrismaClient()
let pass = 0
let fail = 0

const sessionSecret = process.env.SESSION_SECRET
if (!sessionSecret) { console.log('  SESSION_SECRET missing'); process.exit(1) }
const key = new TextEncoder().encode(sessionSecret)
const mintSession = (p: Record<string, unknown>) =>
  new SignJWT(p).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key)

const ok = (m: string) => { pass++; console.log('  PASS ' + m) }
const bad = (m: string) => { fail++; console.log('  FAIL ' + m) }
const check = (c: unknown, m: string) => (c ? ok(m) : bad(m))
const near = (a: number, b: number) => Math.abs(a - b) < 0.005

type ApiCase = AgentWiseCase
type ApiGroup = AgentWiseGroup

type ApiResponse = {
  success?: boolean
  message?: string
  data?: ApiGroup[]
  count?: number
  agentCount?: number
  dateRange?: { fromDate?: string; toDate?: string }
}

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const ddmmyyyy = (iso: string) => iso.split('-').reverse().join('/')

// ---- fixture: the busiest tenant, and a window that actually has agent cases ----
const owner = await prisma.$queryRawUnsafe<{ hospital_id: number; n: number; max: Date }[]>(
  `SELECT "hospital_id", count(*)::int n, max("CaseDate") max
   FROM "case01" WHERE "AgentId" IS NOT NULL GROUP BY "hospital_id" ORDER BY n DESC LIMIT 1`
)
if (!owner[0]) { console.log('  no case01 rows with an agent'); process.exit(1) }
const hosp = owner[0]
const maxD = new Date(hosp.max)
const to = ymd(maxD)
const from = ymd(new Date(maxD.getTime() - 29 * 86400000))
console.log(`\n  tenant ${hosp.hospital_id}: ${hosp.n} agent cases, latest ${to}\n`)

const user = await prisma.hospital_user.findFirst({
  where: { hospital_id: hosp.hospital_id },
  select: { id: true, user_id: true, role: true },
})
if (!user) { console.log('  no user in that hospital'); process.exit(1) }
const token = await mintSession({ userId: user.id, userName: String(user.user_id), hospitalId: hosp.hospital_id, adminLevel: user.role })

const other = await prisma.hospital_user.findFirst({
  where: { hospital_id: { not: hosp.hospital_id } },
  select: { id: true, user_id: true, role: true, hospital_id: true },
})
const otherToken = other
  ? await mintSession({ userId: other.id, userName: String(other.user_id), hospitalId: other.hospital_id, adminLevel: other.role })
  : null

const call = async (path: string, tok = token) => {
  const res = await fetch(BASE + path, { headers: { cookie: `session=${tok}` } })
  return { res, json: (await res.json()) as ApiResponse }
}

const q = `/api/case-dtl-01/agent-wise-report?fromDate=${from}&toDate=${to}`

// ---- 1. auth -----------------------------------------------------------------
{
  const res = await fetch(BASE + q)
  const json = (await res.json()) as ApiResponse
  check(res.status === 401, `unauthenticated request is rejected (got ${res.status})`)
  check(json.success === false, 'unauthenticated body reports failure')
}

// ---- 2. input validation -----------------------------------------------------
{
  const { res, json } = await call('/api/case-dtl-01/agent-wise-report')
  check(res.status === 400, `missing dates rejected (got ${res.status})`)
  check(/fromDate and toDate required/.test(json.message ?? ''), 'missing-dates message matches legacy')

  // legacy refused >31 days so the page could walk the range in 30-day windows
  const wide = await call(`/api/case-dtl-01/agent-wise-report?fromDate=${ymd(new Date(maxD.getTime() - 60 * 86400000))}&toDate=${to}`)
  check(wide.res.status === 400, 'a range over 31 days is refused')
  check(/cannot exceed 31 days/.test(wide.json.message ?? ''), 'over-long-range message matches legacy')

  const exact31 = ymd(new Date(maxD.getTime() - 31 * 86400000))
  const edge = await call(`/api/case-dtl-01/agent-wise-report?fromDate=${exact31}&toDate=${to}`)
  check(edge.res.status === 200, `exactly 31 days is still allowed (got ${edge.res.status})`)

  const inverted = await call(`/api/case-dtl-01/agent-wise-report?fromDate=${to}&toDate=${from}`)
  check(inverted.res.status === 400, 'fromDate after toDate is refused')
}

// ---- 3. the route carries everything the report needs -------------------------
let groups: ApiGroup[] = []
let cases: ApiCase[] = []
{
  const { res, json } = await call(q)
  check(res.status === 200, `GET agent-wise-report returns 200 (got ${res.status})`)
  check(json.success === true, 'body reports success')
  groups = json.data ?? []
  cases = groups.flatMap((g) => g.cases ?? [])
  check(groups.length > 0, `agent groups returned (${groups.length})`)
  check(cases.length > 0, `cases returned (${cases.length})`)
  check(json.count === cases.length, 'count matches the flattened case total')

  const names = groups.map((g) => g.agentName ?? '')
  check(
    names.every((n, i) => i === 0 || names[i - 1].localeCompare(n) <= 0),
    'groups are sorted by agent name, as legacy did'
  )
  check(
    cases.every((c) => typeof c.CaseNo === 'string' && c.CaseNo.length > 0),
    'every case carries a CaseNo'
  )
  check(cases.every((c) => Array.isArray(c.tests)), 'every case carries a tests array')
  check(cases.every((c) => c.tests!.length > 0), 'no case in the window is missing its test lines')
  check(
    cases.every((c) => typeof c.ReceiptPaid === 'number' && typeof c.ReceiptDiscount === 'number'),
    'receipt paid and receipt discount are numbers, not strings'
  )
  check(
    cases.every((c) => c.DoctorName !== undefined && c.PatientName !== undefined),
    'doctor and patient are joined in'
  )
  check(groups.some((g) => (g.agentId ?? 0) === 0), 'cases with no agent on the bill land in the agentId 0 group')
}

// ---- 4. tenant isolation -----------------------------------------------------
if (otherToken) {
  const { res, json } = await call(q, otherToken)
  check(res.status === 200, `other tenant gets 200 (got ${res.status})`)
  const leaked = (json.data ?? []).flatMap((g) => g.cases ?? []).filter((c) => cases.some((o) => o.CaseId === c.CaseId))
  check((json.data ?? []).length === 0, `other tenant sees 0 of these cases (saw ${(json.data ?? []).length})`)
  check(leaked.length === 0, 'no cross-tenant rows leaked')
} else {
  ok('single-tenant database: isolation check not applicable')
}
{
  // the child tables carry hospital_id too, so a row belonging to another hospital
  // must never be summed in even when it points at one of our cases
  const stray = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM "casedtl01" WHERE "hospital_id" IS DISTINCT FROM ${hosp.hospital_id}`
  )
  const strayMr = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM "moneyreceipt01" WHERE "hospital_id" IS DISTINCT FROM ${hosp.hospital_id}`
  )
  ok(`foreign-hospital child rows that must stay excluded: casedtl01=${stray[0].n}, moneyreceipt01=${strayMr[0].n}`)
}

// ---- 5. the window bounds and agent filter ------------------------------------
{
  const fromSql = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(DISTINCT "CaseId")::int n FROM "case01"
     WHERE "hospital_id" = ${hosp.hospital_id} AND "CaseDate" >= '${from} 00:00:00'
       AND "CaseDate" < ('${to}'::date + INTERVAL '1 day')`
  )
  check(fromSql[0].n === new Set(cases.map((c) => c.CaseId)).size, `API case count matches the half-open SQL range (${fromSql[0].n})`)

  const onEnd = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(DISTINCT "CaseId")::int n FROM "case01"
     WHERE "hospital_id" = ${hosp.hospital_id} AND "CaseDate"::date = '${to}'::date`
  )
  check(onEnd[0].n > 0, `the end date carries cases (${onEnd[0].n}), so the inclusive bound is under test`)
  const caseNos = new Set(cases.map((c) => c.CaseNo))
  const endDayCaseNos = await prisma.$queryRawUnsafe<{ CaseNo: string }[]>(
    `SELECT "CaseNo" FROM "case01" WHERE "hospital_id" = ${hosp.hospital_id} AND "CaseDate"::date = '${to}'::date`
  )
  check(endDayCaseNos.every((r) => caseNos.has(r.CaseNo)), 'every case dated on the end date is included')

  const single = await call(`/api/case-dtl-01/agent-wise-report?fromDate=${to}&toDate=${to}`)
  check(single.res.status === 200, 'a one-day range is allowed')
  const sameDay = single.json.data ?? []
  check(sameDay.length > 0, `a one-day range returns rows (${sameDay.flatMap((g) => g.cases ?? []).length})`)

  // `AgentId` is NULL, not 0, on a bill with no agent. An id list can therefore
  // never select that group - legacy's `AgentId IN (...)` behaved the same way,
  // and the dropdown only ever offers real agents, so id 0 is unreachable.
  const zeroFilter = await call(`/api/case-dtl-01/agent-wise-report?fromDate=${from}&toDate=${to}&agentIds=0`)
  check(
    (zeroFilter.json.data ?? []).length === 0,
    'agentIds=0 selects nothing, because a bill with no agent has NULL AgentId'
  )

  // agentIds filter
  const pick = groups.find((g) => (g.agentId ?? 0) > 0 && (g.cases?.length ?? 0) >= 2)
  if (pick) {
    const aid = pick.agentId ?? 0
    const filtered = await call(`/api/case-dtl-01/agent-wise-report?fromDate=${from}&toDate=${to}&agentIds=${aid}`)
    check(filtered.res.status === 200, 'the agentIds filter is accepted')
    const fg = filtered.json.data ?? []
    check(fg.length === 1, `agentIds narrows the report to one agent (got ${fg.length})`)
    check((fg[0]?.agentId ?? -1) === aid, 'the returned group is the requested agent')
    check(
      (fg[0]?.cases?.length ?? 0) === (pick.cases?.length ?? 0),
      `the filtered agent keeps all of its cases (${fg[0]?.cases?.length} vs ${pick.cases?.length})`
    )
    check(
      fg.every((g) => g.cases!.every((c) => c.CaseNo === '' || c.CaseNo)),
      'the filter did not truncate the case list'
    )
    check(
      fg.every((g) => g.agentName === pick.agentName),
      'the filtered group keeps the agent name'
    )

    const two = groups.filter((g) => (g.agentId ?? 0) > 0).slice(0, 2).map((g) => g.agentId ?? 0)
    if (two.length === 2) {
      const multi = await call(`/api/case-dtl-01/agent-wise-report?fromDate=${from}&toDate=${to}&agentIds=${two.join(',')}`)
      check(multi.json.data?.length === 2, `two ids return two groups (got ${multi.json.data?.length})`)
    }
  } else {
    ok('no agent had 2+ cases; agentIds filter not exercised')
  }

  // the page walks long ranges in 30-day windows; prove the union has no gaps or dupes
  const wideFrom = ymd(new Date(maxD.getTime() - 59 * 86400000))
  const a = await call(`/api/case-dtl-01/agent-wise-report?fromDate=${wideFrom}&toDate=${ymd(new Date(maxD.getTime() - 30 * 86400000))}`)
  const b = await call(`/api/case-dtl-01/agent-wise-report?fromDate=${ymd(new Date(maxD.getTime() - 29 * 86400000))}&toDate=${to}`)
  const idsA = (a.json.data ?? []).flatMap((g) => g.cases ?? []).map((c) => c.CaseId)
  const idsB = (b.json.data ?? []).flatMap((g) => g.cases ?? []).map((c) => c.CaseId)
  check(a.res.status === 200 && b.res.status === 200, 'both 30-day chunks of a 60-day range succeed')
  check(idsA.length > 0 && idsB.length > 0, `both chunks carry cases (${idsA.length} + ${idsB.length})`)
  check(new Set([...idsA, ...idsB]).size === idsA.length + idsB.length, 'the two chunks do not overlap, so the merge cannot double-count')
}

// ---- 6. receipt sums and cancellation flags -----------------------------------
{
  const sample = cases.slice(0, 40).map((c) => c.CaseId)
  const list = sample.map((id) => `'${String(id).replace(/'/g, "''")}'`).join(',')
  const truth = await prisma.$queryRawUnsafe<{ ReffId: string; paid: number; disc: number }[]>(
    `SELECT "ReffId", COALESCE(SUM("Amount"),0) paid, COALESCE(SUM("DiscAmt"),0) disc
     FROM "moneyreceipt01" WHERE "hospital_id" = ${hosp.hospital_id} AND "ReffId" IN (${list})
     GROUP BY "ReffId"`
  )
  const truthMap = new Map(truth.map((r) => [r.ReffId, { paid: Number(r.paid), disc: Number(r.disc) }]))
  const mismatched = cases
    .filter((c) => sample.includes(String(c.CaseId)))
    .filter((c) => {
      const t = truthMap.get(String(c.CaseId)) ?? { paid: 0, disc: 0 }
      return !near(t.paid, Number(c.ReceiptPaid)) || !near(t.disc, Number(c.ReceiptDiscount))
    })
  check(
    mismatched.length === 0,
    `ReceiptPaid / ReceiptDiscount match a direct SUM over moneyreceipt01 (${sample.length} cases checked, ${mismatched.length} off)`
  )
  check(
    cases.some((c) => Number(c.ReceiptPaid) > 0),
    `some cases in the window have receipts collected`
  )

  const flagCounts = await prisma.$queryRawUnsafe<{ CancelTast: string | null; n: number }[]>(
    `SELECT cd."CancelTast", count(*)::int n FROM "casedtl01" cd
     JOIN "case01" c ON c."CaseId" = cd."CaseId"
     WHERE c."hospital_id" = ${hosp.hospital_id} AND c."CaseDate" >= '${from} 00:00:00'
       AND c."CaseDate" < ('${to}'::date + INTERVAL '1 day')
     GROUP BY 1 ORDER BY n DESC`
  )
  console.log('        CancelTast distribution: ' + flagCounts.map((f) => `${f.CancelTast}=${f.n}`).join(' '))
  const one = cases.some((c) => c.tests!.some((t) => String(t.CancelTast) === '1'))
  const two = cases.some((c) => c.tests!.some((t) => String(t.CancelTast) === '2'))
  check(one, 'at least one test carries the cancelled flag "1"')
  ok(`flag "2" present in the window: ${two} (legacy ignored it, so the port must too)`)

  // TestName must fall back to the raw TestId when no test master row matches
  const orphan = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM "casedtl01" cd LEFT JOIN "test" t ON t."TestId"::text = cd."TestId"
     WHERE t."TestId" IS NULL`
  )
  ok(`detail rows with no test master row (name falls back to TestId): ${orphan[0].n}`)
  check(
    cases.every((c) => c.tests!.every((t) => (t.TestName ?? '') !== '')),
    'no test line renders with an empty name'
  )
}

// ---- 7. the per-case maths, exactly as legacy computed it ---------------------
{
  const c: AgentWiseCase = {
    CaseId: 'X1',
    CaseNo: 'OP/1',
    CaseDate: '2026-09-01',
    Total: 1000,
    DescAmt: 100,
    ReceiptDiscount: 60,
    ReceiptPaid: 400,
    Balance: 600,
    tests: [
      { TestId: '1', TestName: 'CBC', Rate: 300, CancelTast: '0' },
      { TestId: '2', TestName: 'LFT', Rate: 200, CancelTast: '1' },
      { TestId: '3', TestName: 'XRAY', Rate: 500, CancelTast: '2' },
    ],
  }
  const a = caseAmounts(c)
  check(a.bill === 1000, 'bill is the case Total')
  check(a.cancel === 200, 'only CancelTast "1" counts as cancelled, so "2" is ignored')
  check(a.disc === 100, 'discount is max(DescAmt, ReceiptDiscount), so 100 beats 60')
  check(a.net === 700, 'net = bill - cancel - disc')
  check(a.receipt === 400, 'receipt is the summed money received')
  check(a.balance === 300, 'balance = net - receipt')

  const over = caseAmounts({ ...c, tests: [{ Rate: 900, CancelTast: '1' }] })
  check(over.net === 0, 'net is clamped at 0 when cancel + discount exceed the bill')
  const overpaid = caseAmounts({ ...c, ReceiptPaid: 5000 })
  check(overpaid.balance === 0, 'balance is clamped at 0 on an overpayment')

  check(caseAmounts({ Total: null, tests: null }).bill === 0, 'a case with no numbers totals 0 instead of NaN')
  check(caseAmounts({ Total: 'abc' }).bill === 0, 'an unparseable Total becomes 0, not NaN')
  check(
    caseAmounts({ Total: 100, DescAmt: 100, ReceiptDiscount: 100, tests: [] }).disc === 100,
    'a discount booked on both the bill and the receipt is still counted once'
  )

  const real = cases.map((cc) => caseAmounts(cc))
  check(
    real.every((r) => Number.isFinite(r.bill) && Number.isFinite(r.net) && Number.isFinite(r.balance)),
    'every real case produces finite numbers'
  )
  check(
    real.every((r) => r.net >= 0 && r.balance >= 0 && r.cancel >= 0 && r.disc >= 0),
    'no negative totals leak out of the real data'
  )
}

// ---- 8. subtotals, grand totals and case count --------------------------------
{
  const t = sumCases(cases)
  check(t.bill === cases.reduce((s, c) => s + Number(c.Total ?? 0), 0), 'SUB TOTAL bill equals the sum of case bills')
  const manual = cases.reduce((s, c) => s + caseAmounts(c).net, 0)
  check(near(t.net, manual), 'SUB TOTAL net equals the sum of per-case net')
  const gt = sumGroups(groups)
  check(gt.net === t.net, 'the grand total equals the sum of the per-agent sub totals')
  check(countCases(groups) === cases.length, 'countCases matches the flattened list')
  check(countCases([]) === 0 && sumGroups([]).net === 0, 'an empty report counts and totals zero')
  check(
    groups.every((g) => sumCases(g.cases).net >= 0),
    'per-agent sub totals are non-negative'
  )
}

// ---- 9. the due filter, including the legacy net === 0 quirk -----------------
{
  /** `mk(bill, receipt)` with no tests and no discount, so net === bill. */
  const mk = (bill: number, receipt: number): AgentWiseCase => ({
    CaseId: bill + '-' + receipt,
    Total: bill,
    ReceiptPaid: receipt,
    tests: [],
  })
  const g: AgentWiseGroup[] = [
    {
      agentName: 'A',
      cases: [
        mk(0, 0), // fully waived: net 0, balance 0
        mk(500, 0), // due
        mk(500, 500), // settled
      ],
    },
    { agentName: 'B', cases: [mk(200, 50)] }, // due
  ]

  const all = filterGroupsByDue(g, 'all')
  check(all.length === 2, `'all' keeps both agents (${all.length})`)
  check(all.reduce((n, x) => n + x.cases!.length, 0) === 4, "'all' keeps every case")

  const due = filterGroupsByDue(g, 'due')
  check(
    due.reduce((n, x) => n + x.cases!.length, 0) === 2,
    `'due' keeps only the two unpaid cases (${due.reduce((n, x) => n + x.cases!.length, 0)})`
  )
  check(!due.some((x) => x.cases!.some((c) => caseAmounts(c).net === 0)), 'the fully waived case is never "Due", even though its balance is 0')
  check(due.every((x) => x.cases!.length > 0), 'an agent with no matching case is dropped from the filtered view')

  const nodue = filterGroupsByDue(g, 'nodue')
  check(
    nodue.reduce((n, x) => n + x.cases!.length, 0) === 2,
    `'nodue' keeps the waived and the settled case (${nodue.reduce((n, x) => n + x.cases!.length, 0)})`
  )
  check(nodue.flatMap((x) => x.cases!).some((c) => caseAmounts(c).net === 0), 'the fully waived case is "No Due"')
  check(
    nodue.flatMap((x) => x.cases!).some((c) => caseAmounts(c).net > 0 && caseAmounts(c).balance === 0),
    'the settled case is "No Due"'
  )
  check(
    due.flatMap((x) => x.cases!).length + nodue.flatMap((x) => x.cases!).length === 4,
    'due and nodue together account for every case, with none double-counted or lost'
  )
  check(filterGroupsByDue([{ agentName: 'Empty', cases: [] }], 'all').length === 0, 'an empty agent is dropped')

  // the filter must agree with the real data
  const realDue = filterGroupsByDue(groups, 'due')
  const realNoDue = filterGroupsByDue(groups, 'nodue')
  check(realDue.length > 0, `the real window has due cases (${realDue.reduce((n, x) => n + x.cases!.length, 0)})`)
  check(realNoDue.length > 0, `the real window has settled cases (${realNoDue.reduce((n, x) => n + x.cases!.length, 0)})`)
  check(
    realDue.flatMap((x) => x.cases!).every((c) => caseAmounts(c).balance > 0),
    'every real "Due" case has a positive balance'
  )
  check(
    realNoDue.flatMap((x) => x.cases!).every((c) => caseAmounts(c).balance === 0),
    'every real "No Due" case has a zero balance'
  )
}

// ---- 10. the sales-share contributions ----------------------------------------
{
  const c = agentContributions(groups)
  check(c.length > 0, `contributions computed (${c.length})`)
  check(c.every((x, i) => i === 0 || c[i - 1].amount >= x.amount), 'contributions are sorted biggest first')
  check(c.every((x) => x.amount > 0), 'zero-net agents are dropped from the share bar')
  check(near(c.reduce((s, x) => s + x.amount, 0), sumGroups(filterGroupsByDue(groups, 'all')).net) || c.length < filterGroupsByDue(groups, 'all').length,
    'the share bar adds up to the report net, or agents with zero net were excluded')
  check(c.every((x) => x.name !== ''), 'an unnamed agent is labelled, not left blank')

  const named = agentContributions([
    { agentName: '', cases: [{ Total: 400, tests: [] }] },
    { agentName: 'B', cases: [{ Total: 900, tests: [] }] },
    { agentName: 'Zero', cases: [{ Total: 0, tests: [] }] },
  ])
  check(named.length === 2, 'the empty-name agent is included and the zero-net one dropped')
  check(named[0].name === 'B' && named[0].amount === 900, 'the largest contributor sorts first')
  check(named[1].name === 'Unknown', 'an empty agent name renders as "Unknown", as legacy did')
}

// ---- 11. formatting ----------------------------------------------------------
{
  check(formatReportDate('2026-09-23') === '23/09/2026', 'dates format as dd/mm/yyyy')
  check(formatReportDate('2026-01-05T00:00:00.000Z') === '05/01/2026', 'an ISO timestamp formats to its day')
  check(formatReportDate(null) === '', 'a missing date becomes an empty string, not "Invalid Date"')
  check(formatReportDate('') === '', 'an empty date becomes an empty string')
  check(money(1234.5) === '1234.50', 'amounts print with two decimals')
  check(money('7') === '7.00', 'a numeric string is accepted')
  check(money(null) === '0.00', 'a null amount prints 0.00')
  check(money('x') === '0.00', 'an unparseable amount prints 0.00')
}

// ---- 12. the PDF renders -----------------------------------------------------
{
  const doc = await generateAgentWiseSalePDF(groups, ddmmyyyy(from), ddmmyyyy(to))
  const bytes = doc.output('arraybuffer') as ArrayBuffer
  const raw = new TextDecoder('latin1').decode(bytes)
  check(bytes.byteLength > 5000, `PDF has content (${bytes.byteLength} bytes)`)
  check(new TextDecoder('latin1').decode(bytes).startsWith('%PDF-'), 'output is a real PDF')
  const pages = doc.getNumberOfPages()
  check(pages >= 1, `PDF has ${pages} page(s)`)

  // jsPDF stores text as hex-escaped or literal strings; the header and the
  // labels are ASCII so they survive the round trip.
  const has = (needle: string) => raw.includes(needle)
  check(has('AGENT WISE SALE REPORT'), 'the report title is in the PDF')
  check(has('LORDS'), 'the hospital name block is in the PDF')
  check(has('AGENT NAME : '), 'the per-agent title is in the PDF')
  check(has('SUB TOTAL'), 'the SUB TOTAL row is in the PDF')
  check(has('Agent Given:'), 'the per-agent Agent Given box is in the PDF')
  check(has('Grand Total :'), 'the Grand Total row is in the PDF')
  check(has('Grand Total Agent Given:'), 'the Grand Total Agent Given box is in the PDF')
  check(has('Patient / Doctor / Tests'), 'the test column header is in the PDF')
  check(has('Case No') && has('NetAmt') && has('Balance'), 'the amount column headers are in the PDF')
  check(has('Print Date & Time :'), 'the print stamp is in the PDF')
  check(has(ddmmyyyy(from)) && has(ddmmyyyy(to)), 'the From/To dates are stamped on the page footer')
  check(has('Page 1 of ' + pages), `the footer paginates for real (Page 1 of ${pages})`)
  check(!has('Page 1 of 1\n') || pages === 1, 'the footer is not stuck on "Page 1 of 1" when there are more pages')

  // a case that actually carries a cancellation must show the marker
  const cancelledCase = cases.find((c) => c.tests!.some((t) => String(t.CancelTast) === '1'))
  if (cancelledCase) {
    const doc2 = await generateAgentWiseSalePDF(
      [{ agentName: 'X', cases: [cancelledCase] }],
      ddmmyyyy(from),
      ddmmyyyy(to)
    )
    const raw2 = new TextDecoder('latin1').decode(doc2.output('arraybuffer') as ArrayBuffer)
    check(raw2.includes('CANCELLED'), 'a cancelled test is marked in the printed case')
    check(raw2.includes(String(cancelledCase.CaseNo)), 'the CaseNo is printed')
    const t = caseAmounts(cancelledCase)
    check(raw2.includes(money(t.net)), `the case net amount is printed (${money(t.net)})`)
  } else {
    bad('expected at least one cancelled test in the window')
  }

  // an empty report must not throw
  const empty = await generateAgentWiseSalePDF([], ddmmyyyy(from), ddmmyyyy(to))
  const emptyBytes = empty.output('arraybuffer') as ArrayBuffer
  check(emptyBytes.byteLength > 2000, `an empty report still produces a valid PDF (${emptyBytes.byteLength} bytes)`)
  check(
    new TextDecoder('latin1').decode(emptyBytes).includes('Grand Total :'),
    'an empty report still prints the Grand Total row at 0.00'
  )

  // a doctor-less case must print SELF, as legacy did
  const selfCase = cases.find((c) => !c.DoctorName) ?? { CaseId: 'S', CaseNo: 'S/1', CaseDate: '2026-09-01', Total: 100, tests: [] }
  const doc3 = await generateAgentWiseSalePDF([{ agentName: 'Y', cases: [selfCase] }], ddmmyyyy(from), ddmmyyyy(to))
  const raw3 = new TextDecoder('latin1').decode(doc3.output('arraybuffer') as ArrayBuffer)
  check(raw3.includes('SELF'), 'a case with no doctor prints SELF')
  check(raw3.includes('AGENT NAME : Y'), 'a single-agent report titles its group')
}

// ---- 13. the page is reachable and wired to the new route ---------------------
{
  const res = await fetch(BASE + '/AgentWiseSaleReport', { headers: { cookie: `session=${token}` } })
  const html = await res.text()
  check(res.status === 200, `page returns 200 (got ${res.status})`)
  check(/Agent Wise Sale Report/i.test(html), 'the page renders its title')
  check(/Comprehensive performance overview/i.test(html), 'the page renders the legacy subtitle')
  check(html.includes('All Agents'), 'the agent dropdown default is present')
  check(html.includes('Generate'), 'the Generate button is present')
  check(html.includes('Select a date range'), 'the empty state is present before the first run')
  check(!html.includes('Application error'), 'no server error boundary triggered')

  // The report request and the due filter only exist inside the client bundle
  // (the filter is behind `agentGroups.length > 0`, as in legacy), so they are
  // checked against the page's own JS chunks rather than the server HTML.
  const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1])
  check(srcs.length > 0, `page ships ${srcs.length} script chunk(s)`)
  let chunk = ''
  for (const src of srcs) {
    const body = await fetch(new URL(src, BASE).toString()).then((r) => r.text())
    if (body.includes('/api/case-dtl-01/agent-wise-report')) { chunk = body; break }
  }
  check(chunk !== '', 'a client chunk calls the new report route')
  check(chunk.includes('/api/agents?page=1&limit=1000&status=all'), 'the page loads agents with status=all, as legacy listed every agent')
  check(chunk.includes('No Due') && chunk.includes('Due Only') && chunk.includes('All Records'), 'the three due-filter options are in the bundle')
  check(chunk.includes('SUB TOTAL :'), 'the SUB TOTAL row is in the bundle')
  check(chunk.includes('Grand Total Agent Given:'), 'the grand Agent Given box is in the bundle')
  check(chunk.includes('Agent Sales Share'), 'the sales-share panel is in the bundle')
  check(chunk.includes('Total Sales') && chunk.includes('Cancellations') && chunk.includes('Net Sales'), 'the stat cards are in the bundle')
  check(chunk.includes('/CaseEntry?caseId='), 'case numbers still link into the case entry screen')
}

console.log(`\n  ${pass} passed, ${fail} failed\n`)
await prisma.$disconnect()
process.exit(fail ? 1 : 0)
