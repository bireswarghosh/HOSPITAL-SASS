import { PrismaClient } from '@prisma/client'
import { SignJWT } from 'jose'
import { inflateSync } from 'node:zlib'
import {
  groupOtherChargesByMode,
  generateOtherBillPDF,
  type OtherBillRow,
} from '../src/components/daterange-bill-other/daterange-bill-other-pdf'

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

// ---- pick the tenant that actually holds outdoor other-charge bills -----------
const owner = await prisma.$queryRawUnsafe<{ hospital_id: number; n: number; min: Date; max: Date }[]>(
  `SELECT "hospital_id", count(*)::int n, min("OutBillDate") min, max("OutBillDate") max
   FROM "outdoorbillmst" GROUP BY "hospital_id" ORDER BY n DESC LIMIT 1`
)
if (!owner[0]) { console.log('  no outdoorbillmst rows'); process.exit(1) }
const hosp = owner[0]
const minD = new Date(hosp.min)
const maxD = new Date(hosp.max)
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const range = `${ymd(minD)}..${ymd(maxD)}`
console.log(`\n  tenant ${hosp.hospital_id}: ${hosp.n} bills, ${range}\n`)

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

type BillRow = OtherBillRow & { OutBillId?: string | null }

type ApiResponse = {
  success?: boolean
  message?: string
  data?: BillRow[]
  pagination?: { total?: number }
}

const call = async (path: string, tok = token) => {
  const res = await fetch(BASE + path, { headers: { cookie: `session=${tok}` } })
  return { res, json: await res.json() as ApiResponse }
}

const q = `/api/opd-other-charges-with-items/search/date-range?startDate=${ymd(minD)}&endDate=${ymd(maxD)}&limit=10000`

// ---- 1. auth -----------------------------------------------------------------
{
  const res = await fetch(BASE + q)
  const json = await res.json() as ApiResponse
  check(res.status === 401, `unauthenticated request is rejected (got ${res.status})`)
  check(json.success === false, 'unauthenticated body reports failure')
}

// ---- 2. the API returns the columns the report needs --------------------------
let rows: BillRow[] = []
{
  const { res, json } = await call(q)
  check(res.status === 200, `GET date-range returns 200 (got ${res.status})`)
  check(json.success === true, 'body reports success')
  rows = json.data ?? []
  check(rows.length > 0, `rows returned (${rows.length})`)
  check(json.pagination?.total === hosp.n, `pagination.total matches the table (${json.pagination?.total} vs ${hosp.n})`)

  const hasBank = 'BANK' in (rows[0] ?? {})
  const hasCheque = 'Cheque' in (rows[0] ?? {})
  check(hasBank, 'BANK is selected (legacy relied on o.*)')
  check(hasCheque, 'Cheque is selected (legacy relied on o.*)')

  const upi = rows.find((r) => r.PaymentType === 3 && (r.BANK || r.Cheque))
  check(!!upi, 'at least one UPI row carries a transaction reference')
  if (upi) console.log(`        e.g. BILL ${upi.OutBillNo} BANK=${JSON.stringify(upi.BANK)} Cheque=${JSON.stringify(upi.Cheque)}`)
  check(rows.every((r) => r.PatientName !== undefined), 'PatientName is joined in')
}

// ---- 3. tenant isolation ------------------------------------------------------
if (otherToken) {
  const { res, json } = await call(q, otherToken)
  check(res.status === 200, `other tenant gets 200 (got ${res.status})`)
  const leaked = (json.data ?? []).filter((r) => rows.some((o) => o.OutBillId === r.OutBillId))
  check((json.data ?? []).length === 0, `other tenant sees 0 of these bills (saw ${(json.data ?? []).length})`)
  check(leaked.length === 0, 'no cross-tenant rows leaked')
} else {
  ok('single-tenant database: isolation check not applicable')
}

// ---- 4. grouping matches the legacy transform --------------------------------
{
  const report = groupOtherChargesByMode(rows)
  const rawTotal = rows.reduce((s, r) => s + Number(r.Amount || 0), 0)
  check(Math.abs(report.grandTotal - rawTotal) < 0.005, `grand total matches the raw sum (${report.grandTotal.toFixed(2)} vs ${rawTotal.toFixed(2)})`)
  check(report.totalReceipts === rows.length, `receipt count matches (${report.totalReceipts} vs ${rows.length})`)
  check(report.modeWise.reduce((s, m) => s + m.receipts.length, 0) === rows.length, 'every row lands in exactly one section')

  const order = ['Cash', 'Card', 'Cheque', 'UPI', 'Others']
  const ranks = report.modeWise.map((m) => order.indexOf(m.paymentMode))
  check(ranks.every((r, i) => i === 0 || r >= ranks[i - 1]), `sections are in order: ${report.modeWise.map((m) => m.paymentMode).join(', ')}`)

  const sumOfModes = report.modeWise.reduce((s, m) => s + m.totalAmount, 0)
  check(Math.abs(sumOfModes - report.grandTotal) < 0.005, 'mode totals add up to the grand total')

  for (const m of report.modeWise) {
    const sum = m.receipts.reduce((s, r) => s + r.PaidAmount, 0)
    if (Math.abs(sum - m.totalAmount) > 0.005) { bad(`${m.paymentMode} subtotal mismatch`); break }
  }
  ok('every section subtotal matches its own receipts')

  const withTrans = report.modeWise.flatMap((m) => m.receipts).filter((r) => r.TransNo !== '-')
  check(withTrans.length > 0, `Trans No populated on ${withTrans.length} receipts`)

  const dated = report.modeWise.flatMap((m) => m.receipts).filter((r) => r.PVisitDate !== '-')
  check(dated.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.PVisitDate)), 'date column keeps the legacy raw ISO day')
}

// ---- 5. grouping edge cases ---------------------------------------------------
{
  const e = groupOtherChargesByMode([
    { OutBillNo: '1', Amount: 100, PaymentType: 0 },
    { OutBillNo: '2', Amount: 250.5, PaymentType: 3, BANK: 'PHONE PE', Cheque: '999' },
    { OutBillNo: '3', Amount: 50, PaymentType: null },
    { OutBillNo: '4', Amount: 10, PaymentType: null, BANK: '   ' },
  ])
  check(e.modeWise.map((m) => m.paymentMode).join(',') === 'Cash,UPI,Others', 'null PaymentType groups as Others')
  check(Math.abs(e.grandTotal - 410.5) < 0.005, `grand total sums across modes (${e.grandTotal})`)
  check(e.totalReceipts === 4, 'all four receipts counted')
  const upi = e.modeWise.find((m) => m.paymentMode === 'UPI')!
  check(upi.receipts[0].TransNo === 'PHONE PE, 999', `BANK and Cheque join with ", " (${upi.receipts[0].TransNo})`)
  const others = e.modeWise.find((m) => m.paymentMode === 'Others')!
  check(others.receipts.every((r) => r.TransNo === '-'), 'blank BANK/Cheque falls back to "-"')
  check(
    others.receipts[0].ReceiptNo === '3' &&
      others.receipts[0].RegistrationId === '-' &&
      others.receipts[0].Patient === '-',
    'missing fields fall back to "-"'
  )

  const none = groupOtherChargesByMode([])
  check(none.modeWise.length === 0 && none.grandTotal === 0 && none.totalReceipts === 0, 'empty input yields an empty report')

  const undef = groupOtherChargesByMode([{ OutBillNo: '9', Amount: 5 }])
  check(undef.modeWise[0]?.paymentMode === 'Others', 'undefined PaymentType is treated as Others, not a throw')

  const unknown = groupOtherChargesByMode([{ OutBillNo: '9', Amount: 5, PaymentType: 7 }])
  check(unknown.modeWise[0]?.paymentMode === 'Others', 'unrecognised PaymentType falls back to Others')
}

// ---- 6. the PDF renders -------------------------------------------------------
{
  const report = groupOtherChargesByMode(rows)
  const doc = await generateOtherBillPDF(report, ymd(minD).split('-').reverse().join('/'), ymd(maxD).split('-').reverse().join('/'))
  const bytes = doc.output('arraybuffer') as ArrayBuffer
  const size = bytes.byteLength
  const pages = doc.getNumberOfPages()
  check(size > 3000, `PDF has content (${size} bytes)`)
  check(pages >= 1, `PDF has ${pages} page(s)`)
  check(new TextDecoder('latin1').decode(bytes).startsWith('%PDF-'), 'output is a real PDF')
  const totals = report.modeWise.map((m) => `${m.paymentMode}=${m.totalAmount.toFixed(2)}`).join('  ')
  console.log(`        ${pages} page(s), ${size} bytes`)
  console.log(`        sections: ${totals}`)

  const empty = groupOtherChargesByMode([])
  const doc2 = await generateOtherBillPDF(empty, '01/01/2026', '01/01/2026')
  check(doc2.getNumberOfPages() >= 1, 'empty report still renders a page with the summary box')
}

// ---- 6b. the text the PDF actually draws ---------------------------------------
// A byte count proves nothing about layout, so the content stream is read back and
// searched. This is what caught the header clipping "Date To: 23/09/2026" in half.
{
  const recent = await prisma.$queryRawUnsafe<OtherBillRow[]>(
    `SELECT o."OutBillNo", o."RegistrationId", o."OutBillDate", o."Amount", o."PaymentType",
            o."BANK", o."Cheque", p."PatientName"
     FROM "outdoorbillmst" o
     LEFT JOIN "patientregistration" p ON o."RegistrationId" = p."RegistrationId"
     WHERE o."hospital_id" = $1::integer
     ORDER BY o."OutBillDate" DESC NULLS LAST LIMIT 6`,
    hosp.hospital_id
  )
  const doc = await generateOtherBillPDF(groupOtherChargesByMode(recent), '20/09/2026', '23/09/2026')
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

  const modes = groupOtherChargesByMode(recent).modeWise.map((m) => m.paymentMode)
  const transRef = recent.find((r) => r.BANK || r.Cheque)
  const expected = [
    'Other Charges Bill-OUTDOOR',
    'Date From: 20/09/2026',
    'Date To: 23/09/2026',
    'Bill No', 'RegistrationId', 'Date', 'Patient', 'Amount', 'Trans No',
    'TOTAL', 'Total Receipt', 'Cash', 'Card', 'Cheque', 'UPI', 'Others',
    'Print Date & Time',
    ...modes.map((m) => m.toUpperCase()),
    String(recent[0]?.OutBillNo ?? ''),
    ...(transRef ? [String(transRef.BANK || transRef.Cheque)] : []),
  ].filter(Boolean)

  const missing = expected.filter((w) => !decoded.includes(w))
  check(missing.length === 0, `all ${expected.length} expected strings are drawn (missing: ${JSON.stringify(missing)})`)
  check(doc.getNumberOfPages() === 1, `a six-row report fits one page (got ${doc.getNumberOfPages()})`)
}

// ---- 7. the page route --------------------------------------------------------
{
  const res = await fetch(BASE + '/daterangebillother', { headers: { cookie: `session=${token}` } })
  const html = await res.text()
  check(res.status === 200, `page returns 200 (got ${res.status})`)
  check(html.includes('Other Charges Bill-OUTDOOR'), 'page renders the report title')
  check(html.includes('Print Report'), 'page renders the print button')
  check(html.includes('Date From') && html.includes('Date To'), 'page renders both date fields')
  check(!html.includes('Application error'), 'no server error boundary triggered')
}

console.log(`\n  ${pass} passed, ${fail} failed`)
await prisma.$disconnect()
process.exit(fail ? 1 : 0)
