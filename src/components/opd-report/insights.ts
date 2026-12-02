import { chargeName } from './grouping'
import type { PaymentBreakdown, ReportRow } from './types'

/**
 * Pure derivations used by the OPD report dashboard tiles. Everything here is
 * computed from the already-filtered row set, so the numbers always agree with
 * the table below them. No React, no formatting decisions (the caller formats).
 */

export type TrendPoint = { key: string; label: string; count: number; amount: number }
export type RankItem = { label: string; count: number; amount: number }
export type PaymentSlice = {
  key: keyof PaymentBreakdown
  label: string
  amount: number
  share: number
}
export type Bucket = { label: string; count: number }

export function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v ?? 0)
  return Number.isFinite(n) ? n : 0
}

export function pct(part: number, whole: number): number {
  return whole > 0 ? (part / whole) * 100 : 0
}

/** Normalises any date-ish value to `YYYY-MM-DD` without timezone drift. */
export function dayKey(v: unknown): string {
  if (v === null || v === undefined || v === '') return ''
  const s = String(v).trim()
  // ISO date or ISO datetime -> take the literal date part (no TZ conversion).
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  // DD-MM-YYYY / DD/MM/YYYY, which `new Date()` cannot parse.
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/)
  if (dmy) {
    const [, d, mo, y] = dmy
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function dayLabel(key: string): string {
  const m = key.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return key
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? m[2]}`
}

function cleanLabel(v: unknown, fallback: string): string {
  const s = String(v ?? '').trim()
  return s && s !== 'null' && s !== 'undefined' ? s : fallback
}

/** Row count + amount per calendar day, ascending. */
export function buildTrend(
  rows: ReportRow[],
  dateOf: (r: ReportRow) => unknown,
  amountOf: (r: ReportRow) => unknown
): TrendPoint[] {
  const map = new Map<string, TrendPoint>()
  rows.forEach((r) => {
    const k = dayKey(dateOf(r))
    if (!k) return
    const cur = map.get(k) ?? { key: k, label: dayLabel(k), count: 0, amount: 0 }
    cur.count += 1
    cur.amount += num(amountOf(r))
    map.set(k, cur)
  })
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key))
}

/** Top-N by amount (ties broken by count then name). */
export function buildRank(
  rows: ReportRow[],
  keyOf: (r: ReportRow) => unknown,
  amountOf: (r: ReportRow) => unknown,
  limit = 5,
  fallback = 'Unassigned'
): RankItem[] {
  const map = new Map<string, RankItem>()
  rows.forEach((r) => {
    const label = cleanLabel(keyOf(r), fallback)
    const cur = map.get(label) ?? { label, count: 0, amount: 0 }
    cur.count += 1
    cur.amount += num(amountOf(r))
    map.set(label, cur)
  })
  return [...map.values()]
    .sort((a, b) => b.amount - a.amount || b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit)
}

export function peakOf(daily: TrendPoint[]): TrendPoint | null {
  if (daily.length === 0) return null
  return daily.reduce((best, d) => (d.count > best.count ? d : best), daily[0])
}

const PAYMENT_ORDER: { key: keyof PaymentBreakdown; label: string }[] = [
  { key: 'cash', label: 'Cash' },
  { key: 'upi', label: 'UPI' },
  { key: 'card', label: 'Card' },
  { key: 'online', label: 'Online / Net' },
  { key: 'cheque', label: 'Cheques' },
]

/** Payment totals converted into % shares, biggest first. */
export function buildPaymentSlices(pb: PaymentBreakdown): PaymentSlice[] {
  const total = PAYMENT_ORDER.reduce((s, m) => s + num(pb[m.key]), 0)
  return PAYMENT_ORDER.map((m) => {
    const amount = num(pb[m.key])
    return { ...m, amount, share: pct(amount, total) }
  }).sort((a, b) => b.amount - a.amount)
}

export function paymentTotal(pb: PaymentBreakdown): number {
  return PAYMENT_ORDER.reduce((s, m) => s + num(pb[m.key]), 0)
}

/* ------------------------------------------------------------------ */
/* Per-tab insight bundles                                            */
/* ------------------------------------------------------------------ */

export type VisitInsights = {
  totalVisits: number
  uniquePatients: number
  repeatVisits: number
  repeatRate: number
  avgBill: number
  avgPerPatient: number
  collectionRate: number
  dueRate: number
  discountRate: number
  regShare: number
  serviceShare: number
  daily: TrendPoint[]
  peakDay: TrendPoint | null
  topDoctors: RankItem[]
  topVisitTypes: RankItem[]
  topCashiers: RankItem[]
}

export function buildVisitInsights(rows: ReportRow[]): VisitInsights {
  const totalVisits = rows.length
  const totalAmount = rows.reduce((s, r) => s + num(r.TotAmount), 0)
  const regCh = rows.reduce((s, r) => s + num(r.RegCh), 0)
  const serviceCh = rows.reduce((s, r) => s + num(r.ServiceCh), 0)
  const discount = rows.reduce((s, r) => s + num(r.Discount), 0)
  const rec = rows.reduce((s, r) => s + num(r.RecAmt), 0)
  const due = rows.reduce((s, r) => s + num(r.DueAmt), 0)

  const patients = new Set<string>()
  rows.forEach((r) => {
    const id = cleanLabel(r.RegistrationId || r.PatientName, '')
    if (id) patients.add(id)
  })
  const uniquePatients = patients.size
  const repeatVisits = Math.max(0, totalVisits - uniquePatients)

  const daily = buildTrend(rows, (r) => r.PVisitDate, (r) => r.TotAmount)

  return {
    totalVisits,
    uniquePatients,
    repeatVisits,
    repeatRate: pct(repeatVisits, totalVisits),
    avgBill: totalVisits > 0 ? totalAmount / totalVisits : 0,
    avgPerPatient: uniquePatients > 0 ? totalAmount / uniquePatients : 0,
    collectionRate: pct(rec, totalAmount),
    dueRate: pct(due, totalAmount),
    discountRate: pct(discount, totalAmount + discount),
    regShare: pct(regCh, totalAmount),
    serviceShare: pct(serviceCh, totalAmount),
    daily,
    peakDay: peakOf(daily),
    topDoctors: buildRank(rows, (r) => r.DoctorName, (r) => r.TotAmount, 5, 'No doctor assigned'),
    topVisitTypes: buildRank(rows, (r) => r.VisitTypeName, (r) => r.TotAmount, 5, 'Not recorded'),
    topCashiers: buildRank(rows, (r) => r.UserName, (r) => r.RecAmt, 5, 'No user assigned'),
  }
}

export type OtherChargeInsights = {
  totalBills: number
  totalItems: number
  avgBill: number
  collectionRate: number
  dueRate: number
  discountRate: number
  daily: TrendPoint[]
  peakDay: TrendPoint | null
  topCategories: RankItem[]
  topDepartments: RankItem[]
  /** Sum of all bill line items, for comparing against the bill grand total. */
  lineItemTotal: number
  /**
   * `lineItemTotal - grandTotal`. Non-zero on legacy data where a few bills
   * carry line items that do not add up to their own header amount. Surfaced
   * rather than silently "fixed" so the discrepancy stays visible.
   */
  lineItemGap: number
  billsNotReconciled: number
}

export function buildOtherChargeInsights(rows: ReportRow[]): OtherChargeInsights {
  const totalBills = rows.length
  const subtotal = rows.reduce((s, r) => s + num(r.Amount), 0)
  const gTotal = rows.reduce((s, r) => s + num(r.GTotal), 0)
  const disc = rows.reduce((s, r) => s + num(r.DiscAmt), 0)
  const paid = rows.reduce((s, r) => s + num(r.paidamt), 0)
  const due = rows.reduce((s, r) => s + num(r.dueamt), 0)

  let totalItems = 0
  let lineItemTotal = 0
  let billsNotReconciled = 0
  const catMap = new Map<string, RankItem>()
  rows.forEach((r) => {
    const items = r.items || []
    let billItems = 0
    items.forEach((item) => {
      totalItems += 1
      billItems += num(item.Amount)
      const name = chargeName(item) || 'Unnamed charge'
      const cur = catMap.get(name) ?? { label: name, count: 0, amount: 0 }
      cur.count += num(item.Qty) || 1
      cur.amount += num(item.Amount)
      catMap.set(name, cur)
    })
    lineItemTotal += billItems
    if (items.length > 0 && Math.abs(billItems - num(r.Amount)) > 0.5) billsNotReconciled += 1
  })

  const daily = buildTrend(rows, (r) => r.OutBillDate, (r) => r.GTotal)

  return {
    totalBills,
    totalItems,
    avgBill: totalBills > 0 ? gTotal / totalBills : 0,
    collectionRate: pct(paid, gTotal),
    dueRate: pct(due, gTotal),
    discountRate: pct(disc, subtotal),
    daily,
    peakDay: peakOf(daily),
    topCategories: [...catMap.values()]
      .sort((a, b) => b.amount - a.amount || b.count - a.count)
      .slice(0, 5),
    topDepartments: buildRank(rows, (r) => r.department, (r) => r.GTotal, 5, 'Unassigned'),
    lineItemTotal,
    lineItemGap: lineItemTotal - gTotal,
    billsNotReconciled,
  }
}

export type PatientInsights = {
  totalPatients: number
  totalBills: number
  avgBillsPerPatient: number
  returningPatients: number
  returningRate: number
  maxBills: number
  ageBuckets: Bucket[]
  genderSplit: Bucket[]
  topPatients: RankItem[]
}

const AGE_BANDS: { label: string; min: number; max: number }[] = [
  { label: '0-12', min: 0, max: 12 },
  { label: '13-25', min: 13, max: 25 },
  { label: '26-40', min: 26, max: 40 },
  { label: '41-60', min: 41, max: 60 },
  { label: '60+', min: 61, max: Number.MAX_SAFE_INTEGER },
]

export function buildPatientInsights(rows: ReportRow[]): PatientInsights {
  const totalPatients = rows.length
  const bills = rows.map((r) => num(r.billCount))
  const totalBills = bills.reduce((s, b) => s + b, 0)
  const returningPatients = bills.filter((b) => b > 1).length
  const maxBills = bills.length ? Math.max(...bills) : 0

  const ageCounts = new Map<string, number>()
  AGE_BANDS.forEach((b) => ageCounts.set(b.label, 0))
  let unknownAge = 0
  rows.forEach((r) => {
    const age = num(r.Age)
    if (age <= 0) {
      unknownAge += 1
      return
    }
    const band = AGE_BANDS.find((b) => age >= b.min && age <= b.max)
    if (band) ageCounts.set(band.label, (ageCounts.get(band.label) ?? 0) + 1)
  })

  const genderCounts = new Map<string, number>()
  rows.forEach((r) => {
    const raw = String(r.Sex ?? '').trim().toLowerCase()
    const label = raw === 'm' || raw === 'male' ? 'Male' : raw === 'f' || raw === 'female' ? 'Female' : raw ? 'Other' : 'Not recorded'
    genderCounts.set(label, (genderCounts.get(label) ?? 0) + 1)
  })

  const patientMap = new Map<string, RankItem>()
  rows.forEach((r) => {
    const name = cleanLabel(r.PatientName, 'Unnamed patient')
    const cur = patientMap.get(name) ?? { label: name, count: 0, amount: 0 }
    cur.count += 1
    cur.amount += num(r.billCount)
    patientMap.set(name, cur)
  })

  return {
    totalPatients,
    totalBills,
    avgBillsPerPatient: totalPatients > 0 ? totalBills / totalPatients : 0,
    returningPatients,
    returningRate: pct(returningPatients, totalPatients),
    maxBills,
    ageBuckets: [
      ...AGE_BANDS.map((b) => ({ label: b.label, count: ageCounts.get(b.label) ?? 0 })),
      ...(unknownAge > 0 ? [{ label: 'Not recorded', count: unknownAge }] : []),
    ],
    genderSplit: [...genderCounts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count),
    topPatients: [...patientMap.values()]
      .sort((a, b) => b.amount - a.amount || b.count - a.count)
      .slice(0, 5),
  }
}
