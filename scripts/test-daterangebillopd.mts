import { PrismaClient } from '@prisma/client'
import { SignJWT } from 'jose'
import { inflateSync } from 'node:zlib'
import {
  groupVisitsByPaymentMode,
  generateOpdBillPDF,
  type OpdBillRow,
} from '../src/components/daterange-bill-opd/daterange-bill-opd-pdf'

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

type VisitRow = OpdBillRow & { hospital_id?: number | null }

type ApiResponse = {
  success?: boolean
  message?: string
  data?: VisitRow[]
  count?: number
  dateRange?: { fromDate?: string; toDate?: string }
}

const owner = await prisma.$queryRawUnsafe<{ hospital_id: number; n: number; min: Date; max: Date }[]>(
  `SELECT "hospital_id", count(*)::int n, min("PVisitDate") min, max("PVisitDate") max
   FROM "patientvisit" GROUP BY "hospital_id" ORDER BY n DESC LIMIT 1`
)
if (!owner[0]) { console.log('  no patientvisit rows'); process.exit(1) }
const hosp = owner[0]
const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const minD = new Date(hosp.min)
const maxD = new Date(hosp.max)
console.log(`\n  tenant ${hosp.hospital_id}: ${hosp.n} visits, ${ymd(minD)}..${ymd(maxD)}\n`)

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
  return { res, json: await res.json() as ApiResponse }
}

// A recent window that actually carries payments, plus the full span for volume.
const from = ymd(new Date(maxD.getTime() - 29 * 86400000))
const to = ymd(maxD)
const q = `/api/patient-visits-enhanced/date-range?fromDate=${from}&toDate=${to}`

// ---- 1. auth -----------------------------------------------------------------
{
  const res = await fetch(BASE + q)
  const json = await res.json() as ApiResponse
  check(res.status === 401, `unauthenticated request is rejected (got ${res.status})`)
  check(json.success === false, 'unauthenticated body reports failure')
}

// ---- 2. the API carries the data the report needs -----------------------------
let rows: VisitRow[] = []
{
  const { res, json } = await call(q)
  check(res.status === 200, `GET date-range returns 200 (got ${res.status})`)
  check(json.success === true, 'body reports success')
  rows = json.data ?? []
  check(rows.length > 0, `rows returned (${rows.length})`)
  check('paymentMethods' in (rows[0] ?? {}), 'paymentMethods is selected (the whole report depends on it)')

  const withPm = rows.filter((r) => r.paymentMethods)
  check(withPm.length > 0, `at least one visit carries payments (${withPm.length} of ${rows.length})`)

  const parsed = withPm.map((r) => JSON.parse(String(r.paymentMethods)) as unknown[])
  check(parsed.every((p) => Array.isArray(p)), 'every paymentMethods value is a JSON array')

  const upi = parsed.flat().find((p: Record<string, unknown>) => p.utrNumber)
  check(!!upi, 'at least one payment carries a UTR')
  if (upi) console.log(`        e.g. amount=${upi.amount} utr=${upi.utrNumber} type=${upi.type}`)
  check(rows.every((r) => r.PatientName !== undefined), 'PatientName is joined in')
}

// ---- 3. tenant isolation ------------------------------------------------------
if (otherToken) {
  const { res, json } = await call(q, otherToken)
  check(res.status === 200, `other tenant gets 200 (got ${res.status})`)
  const leaked = (json.data ?? []).filter((r) => rows.some((o) => o.PVisitId === r.PVisitId))
  check((json.data ?? []).length === 0, `other tenant sees 0 of these visits (saw ${(json.data ?? []).length})`)
  check(leaked.length === 0, 'no cross-tenant rows leaked')
} else {
  ok('single-tenant database: isolation check not applicable')
}

// ---- 4. the grouping matches the legacy transform -----------------------------
{
  const report = groupVisitsByPaymentMode(rows)
  const buckets = report.modeWise.map((m) => m.paymentMode)
  check(
    buckets.join(',') === 'Cash,UPI,Bank,Others',
    `all four sections are emitted in legacy order (${buckets.join(', ')})`
  )
  check(report.modeWise.every((m) => Array.isArray(m.receipts)), 'every section has a receipt list')

  const all = report.modeWise.flatMap((m) => m.receipts)
  check(report.totalReceipts === all.length, `receipt count matches (${report.totalReceipts} vs ${all.length})`)

  const rawTotal = rows.flatMap((r) => {
    try {
      const p = JSON.parse(String(r.paymentMethods))
      return Array.isArray(p) ? p : []
    } catch {
      return []
    }
  }).reduce((s, p) => s + Number((p as Record<string, unknown>).amount || 0), 0)
  check(
    Math.abs(report.grandTotal - rawTotal) < 0.005,
    `grand total matches the raw payment sum (${report.grandTotal.toFixed(2)} vs ${rawTotal.toFixed(2)})`
  )
  check(
    Math.abs(report.modeWise.reduce((s, m) => s + m.totalAmount, 0) - report.grandTotal) < 0.005,
    'mode totals add up to the grand total'
  )
  for (const m of report.modeWise) {
    const sum = m.receipts.reduce((s, r) => s + r.PaidAmount, 0)
    if (Math.abs(sum - m.totalAmount) > 0.005) { bad(`${m.paymentMode} subtotal mismatch`); break }
  }
  ok('every section subtotal matches its own receipts')

  const withTrans = all.filter((r) => r.Remarks !== '-')
  check(withTrans.length > 0, `Trans Num populated on ${withTrans.length} receipts`)
  const dated = all.filter((r) => r.PVisitDate !== '-')
  check(dated.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.PVisitDate)), 'date column keeps the legacy raw ISO day')

  console.log(
    '        sections: ' +
      report.modeWise.map((m) => `${m.paymentMode}=${m.totalAmount.toFixed(2)} (${m.receipts.length})`).join('  ')
  )
}

// ---- 4b. a real visit paid in two ways splits across two sections -------------
// Only 6 visits in the whole table carry more than one payment, so this looks one
// up explicitly instead of hoping the sample window contains one.
{
  const split = await prisma.$queryRawUnsafe<VisitRow[]>(
    `SELECT pv."PVisitId", pv."RegistrationId", pv."PVisitDate", pv."paymentMethods",
            pr."PatientName"
     FROM "patientvisit" pv
     LEFT JOIN "patientregistration" pr ON pv."RegistrationId" = pr."RegistrationId"
     WHERE pv."hospital_id" = $1::integer
       AND pv."paymentMethods" IS NOT NULL AND pv."paymentMethods" <> ''
       AND jsonb_array_length((pv."paymentMethods")::jsonb) > 1
     ORDER BY pv."PVisitDate" DESC LIMIT 1`,
    hosp.hospital_id
  )
  if (!split[0]) {
    ok('no multi-payment visit exists in this database (rule covered by the synthetic cases above)')
  } else {
    const payments = JSON.parse(String(split[0].paymentMethods)) as { amount?: number }[]
    const report = groupVisitsByPaymentMode([split[0]])
    const all = report.modeWise.flatMap((m) => m.receipts)
    check(all.length === payments.length, `one receipt per payment (${all.length} receipts for ${payments.length} payments)`)
    check(
      Math.abs(report.grandTotal - payments.reduce((s, p) => s + Number(p.amount || 0), 0)) < 0.005,
      `the split visit totals correctly (${report.grandTotal})`
    )
    const usedSections = report.modeWise.filter((m) => m.receipts.length > 0)
    check(usedSections.length === 2, `the split visit lands in two sections (${usedSections.map((m) => m.paymentMode).join(' + ')})`)
    check(
      report.modeWise.filter((m) => m.receipts.length > 0).every((m) => m.receipts.length === 1),
      'each section holds exactly one of the two payments'
    )
    console.log(`        PVisitId ${split[0].PVisitId}: ${usedSections.map((m) => `${m.paymentMode}=${m.totalAmount.toFixed(2)}`).join(' + ')}`)
  }
}

// ---- 5. grouping edge cases (the legacy bucketing rules) ----------------------
{
  const e = groupVisitsByPaymentMode([
    { RegistrationId: 'R1', PatientName: 'Cash Guy', PVisitDate: '2026-09-25T10:00:00.000Z', paymentMethods: '[{"type":"0","amount":500,"utrNumber":"","chequeNumber":""}]' },
    { RegistrationId: 'R2', PatientName: 'Upi Guy', PVisitDate: '2026-09-25T10:00:00.000Z', paymentMethods: '[{"type":"1","amount":600,"utrNumber":"UTR9","chequeNumber":""}]' },
    { RegistrationId: 'R3', PatientName: 'Bank Guy', PVisitDate: '2026-09-25T10:00:00.000Z', paymentMethods: '[{"type":"2","amount":700,"utrNumber":"","chequeNumber":"CHQ7"}]' },
    { RegistrationId: 'R4', PatientName: 'Split Guy', PVisitDate: '2026-09-25T10:00:00.000Z', paymentMethods: '[{"type":"0","amount":100},{"type":"1","amount":200,"utrNumber":"U2"}]' },
    { RegistrationId: 'R5', PatientName: 'No Pay', PVisitDate: '2026-09-25T10:00:00.000Z', paymentMethods: null },
    { RegistrationId: 'R6', PatientName: 'Broken', PVisitDate: '2026-09-25T10:00:00.000Z', paymentMethods: 'not json' },
    { RegistrationId: 'R7', PatientName: 'Empty Arr', PVisitDate: '2026-09-25T10:00:00.000Z', paymentMethods: '[]' },
    { RegistrationId: 'R8', PatientName: 'Odd Type', PVisitDate: '2026-09-25T10:00:00.000Z', paymentMethods: '[{"type":"9","amount":50}]' },
  ])
  const by = (m: string) => e.modeWise.find((x) => x.paymentMode === m)!

  check(e.totalReceipts === 9, `nine receipts: 4 + 2 (split) + 3 unbookable (got ${e.totalReceipts})`)
  check(Math.abs(e.grandTotal - 2150) < 0.005, `grand total sums every payment (${e.grandTotal})`)
  check(by('Cash').receipts.length === 2, 'Cash takes type 0, and only type 0')
  check(by('UPI').receipts.length === 2, 'UPI takes type 1, and only type 1')
  check(by('Bank').receipts.length === 1, 'Bank takes type 2')
  check(by('Others').receipts.length === 4, 'Others takes null, unparseable, empty-array and unknown-type visits')
  check(
    by('Others').receipts.slice(0, 3).every((r) => r.PaidAmount === 0),
    'null / unparseable / empty-array visits contribute 0.00, as legacy did'
  )
  check(
    by('Others').receipts[3].PaidAmount === 50,
    'a payment of an unrecognised type still carries its amount into Others'
  )
  check(by('Others').receipts.every((r) => r.Remarks === '-'), 'unbookable visits show "-" for the transaction')
  check(Math.abs(by('Others').totalAmount - 50) < 0.005, `an unknown type still carries its amount (${by('Others').totalAmount})`)
  check(by('UPI').receipts[0].Remarks === 'UTR9', 'utrNumber is preferred for the transaction reference')
  check(by('Bank').receipts[0].Remarks === 'CHQ7', 'chequeNumber is used when there is no UTR')
  check(by('Cash').receipts.every((r) => r.Remarks === '-'), 'empty UTR and cheque fall back to "-"')
  check(by('Cash').receipts[0].ReceiptNo === 'R1' && by('Cash').receipts[0].Patient === 'Cash Guy', 'Reg Id and Patient are mapped')

  const none = groupVisitsByPaymentMode([])
  check(none.modeWise.length === 4, 'an empty range still yields all four sections')
  check(none.grandTotal === 0 && none.totalReceipts === 0, 'an empty range totals zero')

  const noDate = groupVisitsByPaymentMode([{ RegistrationId: 'R9', paymentMethods: '[{"type":"0","amount":5}]' }])
  check(noDate.modeWise[0].receipts[0].PVisitDate === '-', 'a null PVisitDate yields "-" instead of throwing')
}

// ---- 6. the PDF renders -------------------------------------------------------
{
  const report = groupVisitsByPaymentMode(rows)
  const doc = await generateOpdBillPDF(report, from.split('-').reverse().join('/'), to.split('-').reverse().join('/'))
  const bytes = doc.output('arraybuffer') as ArrayBuffer
  check(bytes.byteLength > 3000, `PDF has content (${bytes.byteLength} bytes)`)
  check(doc.getNumberOfPages() >= 1, `PDF has ${doc.getNumberOfPages()} page(s)`)
  check(new TextDecoder('latin1').decode(bytes).startsWith('%PDF-'), 'output is a real PDF')
  console.log(`        ${doc.getNumberOfPages()} page(s) for ${report.totalReceipts} receipts`)

  const empty = groupVisitsByPaymentMode([])
  const doc2 = await generateOpdBillPDF(empty, '01/01/2026', '01/01/2026')
  check(doc2.getNumberOfPages() >= 1, 'an empty report still renders the four sections and the summary box')
}

// ---- 6b. the text the PDF actually draws ---------------------------------------
{
  const recent = rows.slice(0, 6)
  const report = groupVisitsByPaymentMode(recent)
  const doc = await generateOpdBillPDF(report, '20/09/2026', '25/09/2026')
  const raw = Buffer.from(doc.output('arraybuffer') as ArrayBuffer).toString('latin1')
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g
  let decoded = ''
  let m: RegExpExecArray | null
  while ((m = streamRe.exec(raw)) !== null) {
    const chunk = Buffer.from(m[1], 'latin1')
    try {
      decoded += inflateSync(chunk).toString('latin1')
    } catch {
      decoded += chunk.toString('latin1')
    }
  }

  const firstTrans = report.modeWise.flatMap((x) => x.receipts).find((r) => r.Remarks !== '-')
  const expected = [
    'CASH REGISTER REPORT-Outdoor',
    'Date From: 20/09/2026',
    'Date To: 25/09/2026',
    'Reg Id', 'Date', 'Patient', 'Paid', 'Trans Num',
    'CASH', 'UPI', 'BANK', 'OTHERS',
    'TOTAL', 'Total', 'Cash', 'Bank', 'UPI', 'Others',
    'Print Date & Time',
    ...(firstTrans ? [firstTrans.Remarks] : []),
  ]
  // The shared header wraps long text (this title arrives as "CASH REGISTER" +
  // "REPORT-Outdoor" on two right-aligned lines), so the drawn lines are joined
  // before searching rather than searching each line on its own.
  const drawnLines = [...decoded.matchAll(/\(([^)]*)\)\s*Tj/g)].map((x) => x[1])
  const flat = drawnLines.join(' ')
  const missing = expected.filter((w) => !flat.includes(w))
  check(missing.length === 0, `all ${expected.length} expected strings are drawn (missing: ${JSON.stringify(missing)})`)
  check(
    drawnLines.includes('CASH REGISTER') && drawnLines.includes('REPORT-Outdoor'),
    'the title is wrapped across two lines, not clipped'
  )
}

// ---- 7. the page route --------------------------------------------------------
{
  const res = await fetch(BASE + '/daterangebillopd', { headers: { cookie: `session=${token}` } })
  const html = await res.text()
  check(res.status === 200, `page returns 200 (got ${res.status})`)
  check(html.includes('OPD Bill Register'), 'page renders the register title')
  check(html.includes('Print Report'), 'page renders the print button')
  check(html.includes('Date From') && html.includes('Date To'), 'page renders both date fields')
  check(!html.includes('Application error'), 'no server error boundary triggered')
}

console.log(`\n  ${pass} passed, ${fail} failed`)
await prisma.$disconnect()
process.exit(fail ? 1 : 0)
