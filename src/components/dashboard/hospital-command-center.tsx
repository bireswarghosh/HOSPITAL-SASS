'use client'

/**
 * Unified hospital command center.
 *
 * This is the "one shot" landing view: it fans out to the same endpoints
 * the individual dashboards use (`/api/opd-dashboard`, `/api/ipd-dashboard`,
 * `/api/diagnostic-dashboard`, `/api/bed/stats`, `/api/app-analysis`) in
 * parallel rather than duplicating their SQL in a new aggregate route. That
 * keeps a single source of truth for every number, so this screen can never
 * disagree with the detailed dashboard behind its link.
 *
 * The three dashboards each duplicate their own `SectionCard` / `CompactStat` /
 * `BarList` / `useCountUp` locally. The copies below are deliberately the same
 * markup and palette so the landing page is visually indistinguishable from the
 * screens it links to.
 */

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  Ambulance,
  Ban,
  BedDouble,
  CalendarDays,
  ClipboardList,
  Coins,
  HeartPulse,
  LayoutDashboard,
  Microscope,
  Package,
  Pill,
  Printer,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Stethoscope,
  TestTube2,
  TrendingUp,
  UserRound,
  Users,
  UserCog,
  VenusAndMars,
  X,
} from 'lucide-react'

/* ------------------------------------------------------------------ types */

type OpdRecord = {
  PVisitId: number
  RegistrationId: string | null
  PVisitDate: string | null
  PatientName: string | null
  PhoneNo: string | null
  Age: number | null
  AgeType: string | null
  Sex: string | null
  DoctorName: string | null
  SpecialityName: string | null
  FinalRecAmt?: number | null
  PatientAdd1?: string | null
  PatientAdd2?: string | null
  PatientAdd3?: string | null
}

type OpdData = {
  records: OpdRecord[]
  totalVisits: number
  totalRevenue: number
  doctorCounts: { DoctorId: number | null; Doctor: string | null; total_patients: number }[]
}

type AdmRecord = {
  AdmitionId: string
  AdmitionNo: string | null
  PatientName: string | null
  AdmitionDate: string | null
  PhoneNo: string | null
  Sex?: string | null
  Company?: string | null
  DepartmentName?: string | null
  DoctorName?: string | null
  Status?: string | null
}

type Compare = {
  today: number
  yesterday: number
  this_month: number
  last_month: number
  this_year: number
  last_year: number
}

type IpdData = {
  totalPatients: number
  totalOpd: number
  insured: number
  totalFemale: number
  totalMale: number
  patientList: AdmRecord[]
  detailedAdmissions?: AdmRecord[]
  statsCompare: Compare
  areas: { Area: string; total_patients: number }[]
  depts: { Department: string; total_patients: number; total_amount: number }[]
}

type DiaCase = {
  CaseId: string
  CaseNo: string | null
  PatientName: string | null
  CaseDate: string | null
  Phone: string | null
  Sex: string | null
  tests: { TestId: string | null; TestName: string | null; Cancel: string | null }[]
}

type DiaData = {
  totalCases: number
  totalTests: number
  cancelledTests: number
  pendingTests: number
  totalGrossAmt: number
  totalNetAmt: number
  statsCompare: Compare
  cases: DiaCase[]
  topTests: { TestName: string; total_tests: number; total_amount: number }[]
}

type BedData = {
  total: number
  vacant: number
  occupied: number
  departments: number
  totalDepartments: number
}

type BedDeptRow = {
  DepartmentId: number
  Department: string | null
  total: number
  occupied: number
  vacant: number
}

type BedRow = {
  BedId: number
  Bed: string | null
  Department?: string | null
  DepartmentId?: number | null
  CurrentAdmitionId: string | null
  CurrentPatient: string | null
  CurrentAdmitionNo: string | null
  CurrentAdmitionDate: string | null
  CurrentPhone: string | null
  Paid: number | null
  Pending: number | null
}

type BedMoneyRow = {
  DepartmentId: number
  Department: string | null
  Paid: number
  Pending: number
  Patients: number
}

/* ------------------------------------------------------- agent sale types */

type AgentOption = { AgentId: number; Agent: string | null }

type AgentSaleTest = {
  TestName?: string | null
  Rate?: number | string | null
  CancelTast?: string | null
}

type AgentSaleCase = {
  CaseId?: string | null
  CaseNo?: string | null
  CaseDate?: string | null
  PatientName?: string | null
  DoctorName?: string | null
  Total?: number | string | null
  DescAmt?: number | string | null
  ReceiptPaid?: number | string | null
  ReceiptDiscount?: number | string | null
  tests?: AgentSaleTest[] | null
}

type AgentSaleGroup = { id: number; name: string; cases: AgentSaleCase[] }

type AppModuleTotal = { total: number; pending: number }

type AppAnalysis = {
  ambulance: AppModuleTotal
  nursing: AppModuleTotal
  diagnostic: { total: number; cancelled: number }
  packages: { total: number; revenue: number }
  prescription: AppModuleTotal
}

type NamedCount = { label: string; value: number; note?: string }

/* ---------------------------------------------------------------- helpers */

const STYLE = { fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 } as const

const BAR_GRADIENTS = [
  'linear-gradient(90deg,#1d4ed8 0%,#3b82f6 55%,#60a5fa 100%)',
  'linear-gradient(90deg,#047857 0%,#10b981 55%,#34d399 100%)',
  'linear-gradient(90deg,#4338ca 0%,#6366f1 55%,#818cf8 100%)',
  'linear-gradient(90deg,#b45309 0%,#f59e0b 55%,#fbbf24 100%)',
  'linear-gradient(90deg,#be185d 0%,#ec4899 55%,#f472b6 100%)',
]

function fmtMoney(v: number): string {
  return '₹' + Math.round(v || 0).toLocaleString('en-IN')
}

/** Compact money for the narrow department tiles (₹12.5K / ₹1.2L / ₹3.4Cr). */
function fmtShortMoney(v: number): string {
  const n = Math.round(v || 0)
  const trim = (s: string) => s.replace(/\.0+$/, '')
  if (n >= 1e7) return `₹${trim((n / 1e7).toFixed(2))}Cr`
  if (n >= 1e5) return `₹${trim((n / 1e5).toFixed(2))}L`
  if (n >= 1e3) return `₹${trim((n / 1e3).toFixed(1))}K`
  return `₹${n}`
}

/* ------------------------------------------------------------------ print */

type ReportCell = { text: string; align?: 'left' | 'center' | 'right'; tone?: 'good' | 'bad'; bold?: boolean; colspan?: number }

type ReportPrintOptions = {
  title: string
  subtitle?: string
  badge?: string
  metaLines?: string[]
  kpis?: Array<{ label: string; value: string; tone?: 'good' | 'bad' }>
  columns: Array<{ label: string; align?: 'left' | 'center' | 'right' }>
  rows: ReportCell[][]
  footer?: ReportCell[]
  emptyText?: string
  signs?: boolean
}

/**
 * Prints any dashboard detail popup as the same letterhead report the rest of
 * the app uses (caseWiseLab, CancelTest, MoneyReceipt): logo + hospital pad
 * from `/api/hospital-settings`, KPI strip, table, totals and signatures.
 */
async function printLetterheadReport(opts: ReportPrintOptions): Promise<void> {
  let settings = {
    hospitalName: 'Hospital',
    address: '',
    phone: '',
    email: '',
    website: '',
    logoTimestamp: Date.now(),
  }
  try {
    const res = await fetch('/api/hospital-settings')
    const json = await res.json()
    if (res.ok && json?.success && json.data) settings = { ...settings, ...json.data }
  } catch {
    // Fall back to the plain hospital name and no contact block.
  }

  const esc = (v: unknown) =>
    String(v ?? '').replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string
    )
  const unitLine = settings.hospitalName.toUpperCase().includes('LORDS')
    ? '<div class="unit">(A UNIT OF MJJ ENTERPRISES PVT. LTD.)</div>'
    : ''
  const logoUrl = `${window.location.origin}/assets/lords.png?t=${settings.logoTimestamp}`
  const addressHtml = esc(settings.address).replace(/\\n/g, '<br/>').replace(/\n/g, '<br/>')
  const printedOn = new Date().toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  const cellHtml = (c: ReportCell, tag: 'td' | 'th' = 'td') => {
    const cls = [c.align && c.align !== 'left' ? c.align : '', c.tone ?? '', c.bold ? 'b' : '']
      .filter(Boolean)
      .join(' ')
    const span = c.colspan && c.colspan > 1 ? ` colspan="${c.colspan}"` : ''
    return `<${tag}${cls ? ` class="${cls}"` : ''}${span}>${esc(c.text)}</${tag}>`
  }

  const head = opts.columns.map((c) => cellHtml({ text: c.label, align: c.align ?? 'left' }, 'th')).join('')
  const body = opts.rows.length
    ? opts.rows
        .map((row) => `<tr>${row.map((c) => cellHtml(c)).join('')}</tr>`)
        .join('')
    : `<tr><td colspan="${opts.columns.length}" class="empty">${esc(opts.emptyText ?? 'No records')}</td></tr>`
  const foot = opts.footer ? `<tfoot><tr>${opts.footer.map((c) => cellHtml({ ...c, bold: true })).join('')}</tr></tfoot>` : ''
  const kpis = opts.kpis?.length
    ? `<div class="kpis">${opts.kpis
        .map(
          (k) =>
            `<div class="kpi ${k.tone ?? ''}"><div class="l">${esc(k.label)}</div><div class="v">${esc(k.value)}</div></div>`
        )
        .join('')}</div>`
    : ''
  const meta = opts.metaLines?.length
    ? opts.metaLines.map((l, i) => (i === 0 ? `<b>${esc(l)}</b>` : esc(l))).join('<br/>')
    : ''
  const signs = opts.signs === false
    ? ''
    : `<div class="sign"><div>Prepared By</div><div>Checked By</div><div>Authorised Signatory</div></div>`

  const html = `<!doctype html><html><head><meta charset="utf-8"/><title>${esc(opts.title)}</title>
<style>
  @page { size: A4 portrait; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .lh { display: flex; align-items: center; gap: 14px; }
  .lh img { width: 76px; height: auto; display: block; }
  .mid { flex: 1; text-align: center; }
  .name { font-size: 21px; font-weight: 800; text-transform: uppercase; letter-spacing: .5px; color: #5b21b6; margin: 0; line-height: 1.15; }
  .unit { font-size: 9.5px; font-weight: 700; letter-spacing: 1px; color: #64748b; margin-top: 2px; }
  .addr { font-size: 10px; line-height: 1.5; color: #475569; margin-top: 5px; }
  .badge { border: 1px solid #c4b5fd; background: #f5f3ff; border-radius: 8px; padding: 8px 12px; text-align: right; color: #5b21b6; font-size: 10px; line-height: 1.5; min-width: 180px; }
  .badge b { display: block; font-size: 12.5px; text-transform: uppercase; letter-spacing: .5px; color: #7c3aed; margin-bottom: 2px; }
  .rule { height: 3px; background: linear-gradient(90deg,#7c3aed,#a855f7,#38bdf8); border-radius: 2px; margin: 7px 0 2px; }
  .rule2 { height: 1px; background: #e2e8f0; margin-bottom: 12px; }
  .title { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 10px; gap: 16px; }
  .title h1 { font-size: 15px; margin: 0; text-transform: uppercase; letter-spacing: .6px; }
  .title .sub { font-size: 10px; color: #64748b; margin-top: 3px; }
  .meta { font-size: 9.5px; color: #64748b; text-align: right; line-height: 1.55; white-space: nowrap; }
  .kpis { display: flex; gap: 8px; margin-bottom: 12px; }
  .kpi { flex: 1; border: 1px solid #e2e8f0; border-radius: 10px; padding: 7px 9px; background: #f8fafc; }
  .kpi .l { font-size: 8.5px; font-weight: 800; letter-spacing: .6px; text-transform: uppercase; color: #94a3b8; }
  .kpi .v { font-size: 14px; font-weight: 800; color: #0f172a; margin-top: 1px; }
  .kpi.good { background: #ecfdf5; border-color: #a7f3d0; } .kpi.good .v { color: #047857; }
  .kpi.bad { background: #fff1f2; border-color: #fecdd3; } .kpi.bad .v { color: #be123c; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5px; }
  thead th { background: #312e81; color: #fff; text-transform: uppercase; letter-spacing: .5px; font-size: 8.5px; padding: 6px 7px; text-align: left; }
  thead th.right { text-align: right; } thead th.center { text-align: center; }
  tbody td { padding: 5.5px 7px; border-bottom: 1px solid #e2e8f0; }
  tbody tr:nth-child(even) td { background: #f8fafc; }
  td.center { text-align: center; color: #64748b; }
  td.right { text-align: right; white-space: nowrap; }
  td.b { font-weight: 700; }
  td.good { color: #047857; } td.bad { color: #be123c; }
  td.empty { text-align: center; color: #94a3b8; padding: 18px 8px; }
  tfoot td { padding: 7px; font-weight: 800; border-top: 2px solid #cbd5e1; background: #f1f5f9; }
  .sign { display: flex; justify-content: space-between; margin-top: 30px; font-size: 9.5px; color: #475569; }
  .sign div { width: 30%; border-top: 1px solid #94a3b8; padding-top: 4px; text-align: center; }
  .foot { margin-top: 12px; font-size: 8.5px; color: #94a3b8; text-align: center; }
</style></head><body>
  <div class="lh">
    <img src="${logoUrl}" alt="Logo"/>
    <div class="mid">
      <div class="name">${esc(settings.hospitalName)}</div>
      ${unitLine}
      <div class="addr">${addressHtml}
        ${settings.email ? `<br/><span>Email: ${esc(settings.email)}${settings.website ? ` &nbsp;|&nbsp; Website: ${esc(settings.website)}` : ''}</span>` : ''}
        ${settings.phone ? `<br/><span>Phone: ${esc(settings.phone)}</span>` : ''}
      </div>
    </div>
    <div class="badge"><b>${esc(opts.badge ?? 'Report')}</b>${printedOn}</div>
  </div>
  <div class="rule"></div><div class="rule2"></div>
  <div class="title">
    <div>
      <h1>${esc(opts.title)}</h1>
      ${opts.subtitle ? `<div class="sub">${esc(opts.subtitle)}</div>` : ''}
    </div>
    ${meta ? `<div class="meta">${meta}</div>` : ''}
  </div>
  ${kpis}
  <table>
    <thead><tr>${head}</tr></thead>
    <tbody>${body}</tbody>
    ${foot}
  </table>
  ${signs}
  <div class="foot">Computer generated report · ${esc(settings.hospitalName)} · ${printedOn}</div>
</body></html>`

  const win = window.open('', '_blank', 'width=1000,height=780')
  if (!win) return
  win.document.open()
  win.document.write(html)
  win.document.close()
  setTimeout(() => {
    win.focus()
    win.print()
  }, 500)
}

function fmtDate(v: string | null | undefined): string {
  if (!v) return '—'
  return String(v).slice(0, 10)
}

function useCountUp(target: number, duration = 1.1): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    let raf = 0
    const start = performance.now()
    const from = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / (duration * 1000))
      const eased = 1 - Math.pow(1 - t, 3)
      setN(Math.round(from + (target - from) * eased))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])
  return n
}

function useBarWidth(targetPct: number, delayMs = 0, duration = 1000): number {
  const [w, setW] = useState(0)
  useEffect(() => {
    let raf = 0
    const timer = setTimeout(() => {
      const start = performance.now()
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration)
        setW((1 - Math.pow(1 - t, 3)) * targetPct)
        if (t < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }, delayMs)
    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(raf)
    }
  }, [targetPct, delayMs, duration])
  return w
}

/** First hex colour of a CSS gradient, used to tint the card border. */
function firstHexColor(gradient: string, fallback = '#6366f1'): string {
  return /#[0-9a-f]{6}/i.exec(gradient)?.[0] ?? fallback
}

/* -------------------------------------------------------------- primitives */

function CompactStat({
  icon,
  gradient,
  label,
  value,
  hint,
  loading,
  onClick,
}: {
  icon: React.ReactNode
  gradient: string
  label: string
  value: string
  hint: string
  loading: boolean
  /** When set the card becomes a button that opens the matching detail popup. */
  onClick?: () => void
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      style={{ borderColor: `${firstHexColor(gradient)}66` }}
      className={`group relative overflow-hidden rounded-2xl border-2 bg-white/55 p-4 text-left shadow-[0_16px_40px_-24px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5 backdrop-blur-xl ${
        onClick ? 'transition-all hover:-translate-y-0.5 hover:border-indigo-300/70 hover:shadow-md active:scale-[0.99]' : ''
      }`}
    >
      <div
        className="absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-20 blur-2xl"
        style={{ background: gradient }}
        aria-hidden
      />
      <div className="relative flex items-start gap-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-md"
          style={{ background: gradient }}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[10px] font-bold tracking-wider text-slate-400 uppercase">
            {label}
          </div>
          <div className="truncate text-2xl font-black tracking-tight text-slate-800">
            {loading ? '—' : value}
          </div>
          <div className="truncate text-[10px] font-semibold text-slate-400">{hint}</div>
        </div>
      </div>
      {onClick && (
        <span className="absolute right-3 top-3 text-[9px] font-black tracking-wider text-indigo-400 uppercase opacity-0 transition group-hover:opacity-100">
          Details
        </span>
      )}
    </Tag>
  )
}

function SectionCard({
  title,
  badge,
  icon,
  href,
  gradient = 'linear-gradient(135deg,#4f46e5,#7c3aed)',
  children,
}: {
  title: string
  badge?: string
  icon?: React.ReactNode
  href?: string
  gradient?: string
  children: React.ReactNode
}) {
  const heading = (
    <div className="flex min-w-0 items-center gap-2">
      {icon}
      <h3 className="truncate text-[11px] font-black tracking-wider text-white uppercase">{title}</h3>
      {badge && (
        <span className="shrink-0 rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] font-black text-white">
          {badge}
        </span>
      )}
    </div>
  )

  return (
    <section
      className="flex min-h-0 flex-col overflow-hidden rounded-2xl border-2 bg-white/55 shadow-[0_18px_45px_-24px_rgba(15,23,42,0.45)] ring-1 ring-slate-900/5 backdrop-blur-xl"
      style={{ borderColor: `${firstHexColor(gradient)}66` }}
    >
      <div
        className="flex items-center justify-between gap-2 px-4 py-2.5"
        style={{ background: gradient }}
      >
        {href ? (
          <Link href={href} className="transition-opacity hover:opacity-80">
            {heading}
          </Link>
        ) : (
          heading
        )}
        {href && (
          <Link
            href={href}
            className="shrink-0 rounded-full border border-white/30 px-2.5 py-0.5 text-[10px] font-bold text-white transition hover:bg-white/10"
          >
            Open
          </Link>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col p-4">{children}</div>
    </section>
  )
}

function BarList({
  items,
  colors = BAR_GRADIENTS,
  empty = 'No data in range',
}: {
  items: NamedCount[]
  colors?: string[]
  empty?: string
}) {
  const max = Math.max(...items.map((i) => i.value), 1)
  if (!items.length) {
    return <p className="py-6 text-center text-[11px] font-semibold text-slate-400">{empty}</p>
  }
  return (
    <div className="space-y-2.5">
      {items.map((it, i) => (
        <BarRow
          key={it.label}
          label={it.label}
          value={it.value}
          note={it.note}
          pct={Math.round((it.value / max) * 100)}
          color={colors[i % colors.length]}
          delay={i * 120}
          rank={i}
        />
      ))}
    </div>
  )
}

function BarRow({
  label,
  value,
  note,
  pct,
  color,
  delay,
  rank,
}: {
  label: string
  value: number
  note?: string
  pct: number
  color: string
  delay: number
  rank: number
}) {
  const w = useBarWidth(pct, delay, 1000)
  const medal = ['🥇', '🥈', '🥉'][rank]
  return (
    <div>
      <div className="mb-1 flex items-center gap-2 text-[11px] font-bold text-slate-700">
        <span className="w-4 shrink-0 text-center">
          {medal ?? <span className="text-slate-300">#{rank + 1}</span>}
        </span>
        <span className="truncate">{label}</span>
        <span className="ml-auto shrink-0 font-black text-slate-800">
          {value.toLocaleString('en-IN')}
          <span className="font-semibold text-slate-400"> │ {pct}%</span>
        </span>
        {note && (
          <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 font-black text-emerald-700 tabular-nums">
            {note}
          </span>
        )}
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 shadow-inner">
        <div
          className="bar-sheen relative h-full overflow-hidden rounded-full"
          style={{ width: `${w}%`, background: color }}
        />
      </div>
    </div>
  )
}

/**
 * Status split as horizontal bars: one bar per status, scaled against the
 * largest slice so a lopsided split still reads clearly, with the share of the
 * total shown next to every count.
 */
function StatusBars({
  slices,
  total,
  caption,
  loading,
}: {
  slices: { label: string; value: number; color: string }[]
  total: number
  caption: string
  loading: boolean
}) {
  const sum = slices.reduce((s, x) => s + x.value, 0)
  const max = Math.max(...slices.map((s) => s.value), 1)
  const cTotal = useCountUp(total)

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-2xl font-black tracking-tight text-slate-800 tabular-nums">
          {loading ? '—' : cTotal.toLocaleString('en-IN')}
        </span>
        <span className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">{caption}</span>
      </div>
      <div className="space-y-3">
        {slices.map((s) => {
          const share = sum > 0 ? (s.value / sum) * 100 : 0
          return (
            <div key={s.label}>
              <div className="mb-1 flex items-center gap-2 text-[11px] font-bold text-slate-700">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                <span>{s.label}</span>
                <span className="ml-auto shrink-0 tabular-nums">
                  {loading ? '—' : s.value.toLocaleString('en-IN')}
                  <span className="ml-1.5 font-semibold text-slate-400">{share.toFixed(0)}%</span>
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-slate-100 shadow-inner">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: loading ? '0%' : `${(s.value / max) * 100}%`,
                    background: s.color,
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------- module card */

type ModuleCardProps = {
  title: string
  subtitle: string
  href: string
  icon: React.ReactNode
  gradient: string
  children: React.ReactNode
}

function ModuleCard({
  title,
  subtitle,
  href,
  icon,
  gradient,
  children,
}: ModuleCardProps) {
  return (
    <section
      className="flex min-h-0 flex-col overflow-hidden rounded-2xl border-2 bg-white/55 shadow-[0_18px_45px_-24px_rgba(15,23,42,0.45)] ring-1 ring-slate-900/5 backdrop-blur-xl"
      style={{ borderColor: `${firstHexColor(gradient)}66` }}
    >
      <div
        className="relative flex items-center justify-between gap-2 px-4 py-3 text-white"
        style={{ background: gradient }}
      >
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-white/25" />
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/25 shadow-md">
            {icon}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-[12px] font-black tracking-wider uppercase">{title}</h3>
            <p className="truncate text-[10px] font-semibold text-white/80">{subtitle}</p>
          </div>
        </div>
        <Link
          href={href}
          className="shrink-0 rounded-full border border-white/50 px-2.5 py-1 text-[10px] font-bold transition hover:bg-white hover:text-slate-900"
        >
          Detail
        </Link>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">{children}</div>
    </section>
  )
}

function MiniStat({
  label,
  value,
  tone,
  loading,
  onClick,
}: {
  label: string
  value: string
  tone: string
  loading?: boolean
  /** Makes the tile a button that opens the matching detail popup. */
  onClick?: () => void
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`rounded-xl border border-white/70 bg-white/50 px-3 py-2 text-left backdrop-blur-md ${
        onClick ? 'w-full transition hover:border-indigo-200 hover:bg-white/85 hover:shadow-sm active:scale-[0.98]' : ''
      }`}
    >
      <div className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
        {label}
      </div>
      <div className={`truncate text-lg font-black ${tone}`}>{loading ? '—' : value}</div>
    </Tag>
  )
}

/**
 * Department wise bed availability, one compact card per department.
 * Clicking a card opens the occupied-bed popup below.
 */
function BedDeptGrid({
  rows,
  loading,
  onSelect,
  money,
}: {
  rows: BedDeptRow[]
  loading: boolean
  onSelect: (dept: BedDeptRow) => void
  money?: Record<number, BedMoneyRow> | null
}) {
  if (loading) {
    return <p className="py-6 text-center text-[11px] font-semibold text-slate-400">Loading beds…</p>
  }
  if (!rows.length) {
    return <p className="py-6 text-center text-[11px] font-semibold text-slate-400">No bed inventory</p>
  }

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
      {rows.map((r) => {
        const pct = r.total > 0 ? Math.round((r.occupied / r.total) * 100) : 0
        const tone =
          pct >= 80
            ? { pill: 'bg-rose-100 text-rose-700', bar: 'linear-gradient(90deg,#e11d48,#fb7185)' }
            : pct >= 50
              ? { pill: 'bg-amber-100 text-amber-700', bar: 'linear-gradient(90deg,#d97706,#fbbf24)' }
              : { pill: 'bg-emerald-100 text-emerald-700', bar: 'linear-gradient(90deg,#059669,#34d399)' }
        return (
          <button
            key={r.DepartmentId}
            type="button"
            onClick={() => onSelect(r)}
            title={`${r.Department ?? 'Unassigned'} — view occupied beds`}
            className="group rounded-xl border border-white/70 bg-white/65 p-2 text-left backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-white/90 hover:shadow-md active:scale-[0.98]"
          >
            <div className="flex items-start justify-between gap-1">
              <span className="line-clamp-2 text-[10px] leading-tight font-black tracking-wide text-slate-500 uppercase">
                {r.Department || 'Unassigned'}
              </span>
              <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-black tabular-nums ${tone.pill}`}>
                {pct}%
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1 tabular-nums">
              <span className="text-lg leading-none font-black text-slate-800">{r.occupied}</span>
              <span className="text-[11px] font-bold text-slate-400">/ {r.total}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 shadow-inner">
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: tone.bar }} />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] font-black tabular-nums">
              {money ? (
                <>
                  <span className="text-emerald-600" title="Total paid">
                    {fmtShortMoney(money[r.DepartmentId]?.Paid ?? 0)} paid
                  </span>
                  <span className="text-rose-600" title="Total pending">
                    {fmtShortMoney(money[r.DepartmentId]?.Pending ?? 0)} due
                  </span>
                </>
              ) : (
                <span className="text-slate-300">— paid · — due</span>
              )}
            </div>
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ modals */

function ModalShell({
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide = true,
  accent = 'from-indigo-600 via-violet-600 to-fuchsia-600',
  zIndex = 120,
}: {
  title: React.ReactNode
  subtitle?: React.ReactNode
  onClose: () => void
  children: React.ReactNode
  footer?: React.ReactNode
  wide?: boolean
  accent?: string
  zIndex?: number
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      style={{ zIndex }}
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className={`fade-in flex max-h-[80vh] w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-white shadow-2xl ${
          wide ? 'max-w-5xl' : 'max-w-2xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`flex items-start justify-between gap-3 bg-gradient-to-r ${accent} px-4 py-3 text-white`}>
          <div className="min-w-0">
            <h3 className="truncate text-[13px] font-black tracking-wider uppercase">{title}</h3>
            {subtitle && <div className="mt-0.5 text-[11px] font-semibold text-white/80 tabular-nums">{subtitle}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/40 text-white transition hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2.5 text-[11px] font-bold text-slate-500">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

const PAY_MODE: Record<string, string> = {
  '0': 'Cash',
  '1': 'Cheque',
  '2': 'Card',
  '3': 'UPI',
  '4': 'Online',
}

type PatientBill = {
  admission: {
    AdmitionId: string
    AdmitionNo: string
    PatientName: string
    AdmitionDate: string | null
    PhoneNo: string
    Department: string
    Bed: string
  }
  Paid: number
  Pending: number
  Gross: number
  receipts: Array<Record<string, unknown>>
  heads: Array<{ SlNo: number; HeadName: string; Amount1: number }>
}

/**
 * Payment detail behind one patient's Paid or Pending figure.
 * `view` decides which half is shown first, so the cell a user clicked is the
 * one that opens on top.
 */
function PatientMoneyPopup({
  row,
  view,
  onClose,
}: {
  row: BedRow
  view: 'paid' | 'pending'
  onClose: () => void
}) {
  const [bill, setBill] = useState<PatientBill | null>(null)
  const [error, setError] = useState<string | null>(null)
  const admissionId = String(row.CurrentAdmitionId ?? '')

  useEffect(() => {
    let active = true
    fetch(`/api/bed-status/patient-bill?admissionId=${encodeURIComponent(admissionId)}`)
      .then((r) => r.json())
      .then((res) => {
        if (!active) return
        if (res?.success) setBill(res.data as PatientBill)
        else setError(res?.error || 'Could not load the bill')
      })
      .catch(() => {
        if (active) setError('Could not reach the billing service.')
      })
    return () => {
      active = false
    }
  }, [admissionId])

  const receipts = bill?.receipts ?? []
  const heads = (bill?.heads ?? []).filter((h) => Number(h.Amount1) !== 0)
  const chargesTotal = (bill?.heads ?? []).reduce((s, h) => s + Number(h.Amount1 ?? 0), 0)

  return (
    <ModalShell
      zIndex={140}
      accent={view === 'paid' ? 'from-emerald-600 via-teal-600 to-cyan-600' : 'from-rose-600 via-red-600 to-orange-500'}
      title={view === 'paid' ? 'Money receipts' : 'Pending charges'}
      subtitle={
        <>
          {row.CurrentPatient || 'Patient'} · {row.CurrentAdmitionNo || admissionId}
        </>
      }
      onClose={onClose}
      footer={
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 tabular-nums">
              Paid <strong className="font-black">{fmtMoney(bill?.Paid ?? row.Paid ?? 0)}</strong>
            </span>
            <span className="rounded-full bg-rose-50 px-2.5 py-1 text-rose-700 tabular-nums">
              Pending <strong className="font-black">{fmtMoney(bill?.Pending ?? row.Pending ?? 0)}</strong>
            </span>
          </div>
          <Link
            href={`/admissionreg?admissionId=${encodeURIComponent(admissionId)}&mode=view`}
            className="rounded-full bg-indigo-100 px-3 py-1 font-black text-indigo-700 transition hover:bg-indigo-200"
          >
            Open admission
          </Link>
        </>
      }
    >
      {error ? (
        <p className="px-4 py-8 text-center text-[12px] font-semibold text-red-600">{error}</p>
      ) : !bill ? (
        <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">Loading bill…</p>
      ) : view === 'paid' ? (
        receipts.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">
            No advance receipts recorded for this admission.
          </p>
        ) : (
          <table className="min-w-full text-[11px]">
            <thead className="sticky top-0 bg-slate-100 text-[10px] font-black tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2 text-left">Date</th>
                <th className="px-3 py-2 text-left">Receipt No</th>
                <th className="px-3 py-2 text-left">Mode</th>
                <th className="px-3 py-2 text-left">Bank / Cheque</th>
                <th className="px-3 py-2 text-left">Narration</th>
                <th className="px-3 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {receipts.map((r, i) => (
                <tr key={String(r.MoneyreeciptId ?? i)} className="border-b border-slate-100 last:border-0 hover:bg-emerald-50/50">
                  <td className="px-3 py-2 whitespace-nowrap text-slate-600 tabular-nums">{fmtDate(String(r.ReceiptDate ?? ''))}</td>
                  <td className="px-3 py-2 font-bold whitespace-nowrap text-slate-800">
                    {String(r.MoneyreeciptNo ?? r.MoneyreeciptId ?? '—')}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-slate-600">
                    {PAY_MODE[String(r.PaymentType ?? '')] ?? '—'}
                  </td>
                  <td className="px-3 py-2 text-slate-600">
                    {[r.Bank, r.Cheque].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="px-3 py-2 text-slate-500">{String(r.Narration ?? '—')}</td>
                  <td className="px-3 py-2 text-right font-black whitespace-nowrap text-emerald-700 tabular-nums">
                    {fmtMoney(Number(r.Amount ?? 0))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      ) : heads.length === 0 ? (
        <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">
          No charges have accrued yet.
        </p>
      ) : (
        <div className="p-4">
          <table className="min-w-full text-[11px]">
            <thead className="bg-slate-100 text-[10px] font-black tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2 text-left">Charge head</th>
                <th className="px-3 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {heads.map((h) => (
                <tr key={h.SlNo} className="border-b border-slate-100 last:border-0 hover:bg-rose-50/40">
                  <td className="px-3 py-2 font-bold text-slate-700">{h.HeadName}</td>
                  <td className="px-3 py-2 text-right font-black whitespace-nowrap text-slate-800 tabular-nums">
                    {fmtMoney(Number(h.Amount1 ?? 0))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-3 text-[11px] font-bold">
            <div className="flex items-center justify-between text-slate-600">
              <span>Total charges</span>
              <span className="tabular-nums">{fmtMoney(chargesTotal)}</span>
            </div>
            <div className="flex items-center justify-between text-emerald-700">
              <span>Less advance receipts</span>
              <span className="tabular-nums">− {fmtMoney(bill.Paid)}</span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 text-[13px] font-black text-rose-700">
              <span>Net pending</span>
              <span className="tabular-nums">{fmtMoney(bill.Pending)}</span>
            </div>
          </div>
        </div>
      )}
    </ModalShell>
  )
}

type AdmissionDetail = {
  AdmitionId: string
  AdmitionNo: string | null
  AdmitionDate: string | null
  AdmitionTime: string | null
  PatientName: string | null
  PhoneNo: string | null
  Age: number | null
  AgeType: string | null
  Sex: string | null
  Add1: string | null
  Status: string | null
  MStatus: string | null
  Remarks: string | null
  GurdianName: string | null
  Company: string | null
  CashLess: string | null
  CashLessName: string | null
  AreaName: string | null
  Bed: string | null
  DepartmentName: string | null
  DoctorName: string | null
  Package: string | null
  BedRate: number | null
  DayCareYN: string | null
}

/** Read-only admission summary, opened from the Bed Status patient rows. */
function AdmissionPopup({ admissionId, onClose }: { admissionId: string; onClose: () => void }) {
  const [adm, setAdm] = useState<AdmissionDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [printing, setPrinting] = useState(false)

  useEffect(() => {
    let active = true
    fetch(`/api/admissions/${encodeURIComponent(admissionId)}`)
      .then((r) => r.json())
      .then((res) => {
        if (!active) return
        const detail = (res?.data as { admission?: AdmissionDetail } | undefined)?.admission
        if (res?.success && detail) setAdm(detail)
        else setError(res?.message || 'Admission not found')
      })
      .catch(() => {
        if (active) setError('Could not reach the admission service.')
      })
    return () => {
      active = false
    }
  }, [admissionId])

  const detailRows: Array<[string, string]> = adm
    ? [
        ['Admission No', adm.AdmitionNo || adm.AdmitionId],
        ['Admission Date', `${fmtDate(adm.AdmitionDate)}${adm.AdmitionTime ? ` · ${adm.AdmitionTime}` : ''}`],
        ['Patient', adm.PatientName || '—'],
        ['Age / Sex', `${adm.Age ?? '—'}${adm.AgeType ?? ''} / ${adm.Sex || '—'}`],
        ['Phone', adm.PhoneNo || '—'],
        ['Address', adm.Add1 || '—'],
        ['Area', adm.AreaName || '—'],
        ['Guardian', adm.GurdianName || '—'],
        ['Department', adm.DepartmentName || '—'],
        ['Bed', adm.Bed || '—'],
        ['Under care doctor', adm.DoctorName || '—'],
        ['Insurance', adm.CashLessName || (adm.Company === 'Y' ? 'Company / TPA' : '—')],
        ['Status', adm.Status || '—'],
        ['Remarks', adm.Remarks || '—'],
      ]
    : []

  const print = async () => {
    if (printing || !adm) return
    setPrinting(true)
    try {
      await printLetterheadReport({
        title: 'Admission Detail',
        subtitle: adm.PatientName || '',
        badge: 'Admission',
        metaLines: [`Adm. No: ${adm.AdmitionNo || adm.AdmitionId}`],
        columns: [{ label: 'Field' }, { label: 'Detail' }],
        rows: detailRows.map(([k, v]) => [
          { text: k, bold: true },
          { text: v },
        ]),
        signs: false,
        emptyText: 'No admission data.',
      })
    } finally {
      setPrinting(false)
    }
  }

  return (
    <ModalShell
      zIndex={140}
      title={adm?.AdmitionNo || admissionId}
      subtitle={adm ? `${adm.PatientName || 'Patient'}${adm.Bed ? ` · ${adm.Bed}` : ''}` : 'Admission detail'}
      accent="from-slate-800 via-slate-700 to-slate-800"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={print}
            disabled={printing || !adm}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1 font-black text-white shadow-sm transition hover:bg-slate-900 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" />
            {printing ? 'Preparing…' : 'Print'}
          </button>
          <Link
            href={`/admissionreg?admissionId=${encodeURIComponent(admissionId)}&mode=view`}
            className="rounded-full bg-slate-100 px-3 py-1 font-black text-slate-700 transition hover:bg-slate-200"
          >
            Open full form
          </Link>
        </>
      }
    >
      {error ? (
        <p className="px-4 py-8 text-center text-[12px] font-semibold text-red-600">{error}</p>
      ) : !adm ? (
        <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">Loading admission…</p>
      ) : (
        <div className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-2">
          {detailRows.map(([label, value]) => (
            <div key={label} className="min-w-0 border-b border-slate-100 pb-2 last:border-0">
              <div className="text-[9.5px] font-black tracking-wider text-slate-400 uppercase">{label}</div>
              <div className="truncate text-[12px] font-bold text-slate-800" title={value}>
                {value}
              </div>
            </div>
          ))}
        </div>
      )}
    </ModalShell>
  )
}

/** All / occupied / vacant beds across every department, from the KPI tiles. */
function BedListPopup({
  mode,
  onClose,
}: {
  mode: 'all' | 'occupied' | 'vacant'
  onClose: () => void
}) {
  const [rows, setRows] = useState<BedRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [printing, setPrinting] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/bed-status/beds')
      .then((r) => r.json())
      .then((res) => {
        if (!active) return
        if (res?.success) setRows(res.data as BedRow[])
        else setError(res?.error || res?.message || 'Could not load beds')
      })
      .catch(() => {
        if (active) setError('Could not reach the bed service.')
      })
    return () => {
      active = false
    }
  }, [])

  const all = rows ?? []
  const occupiedAll = all.filter((r) => r.CurrentAdmitionId)
  const vacantAll = all.filter((r) => !r.CurrentAdmitionId)
  const shown = mode === 'occupied' ? occupiedAll : mode === 'vacant' ? vacantAll : all
  const loading = rows === null && !error
  const title = mode === 'occupied' ? 'Occupied Beds' : mode === 'vacant' ? 'Vacant Beds' : 'All Beds'
  const accent =
    mode === 'occupied'
      ? 'from-rose-600 via-red-600 to-orange-500'
      : mode === 'vacant'
        ? 'from-emerald-600 via-teal-600 to-cyan-600'
        : 'from-indigo-600 via-violet-600 to-fuchsia-600'

  const print = async () => {
    if (printing || shown.length === 0) return
    setPrinting(true)
    try {
      await printLetterheadReport({
        title,
        subtitle: 'Chargeable beds across all departments',
        badge: 'Bed Status',
        metaLines: [`Shown: ${shown.length}`, `Total beds: ${all.length}`],
        kpis: [
          { label: 'Total Beds', value: String(all.length) },
          { label: 'Occupied', value: String(occupiedAll.length), tone: 'bad' },
          { label: 'Vacant', value: String(vacantAll.length), tone: 'good' },
        ],
        columns: [
          { label: 'Bed' },
          { label: 'Department' },
          { label: 'Status' },
          { label: 'Patient' },
          { label: 'Adm. No' },
          { label: 'Admitted' },
          { label: 'Phone' },
        ],
        rows: shown.map((r) => [
          { text: r.Bed || '—', bold: true },
          { text: r.Department || '—' },
          { text: r.CurrentAdmitionId ? 'Occupied' : 'Vacant', tone: r.CurrentAdmitionId ? 'bad' : 'good' },
          { text: r.CurrentPatient || '—' },
          { text: r.CurrentAdmitionNo || '—' },
          { text: fmtDate(r.CurrentAdmitionDate) },
          { text: r.CurrentPhone || '—' },
        ]),
        emptyText: 'No beds match this filter.',
      })
    } finally {
      setPrinting(false)
    }
  }

  return (
    <ModalShell
      title={title}
      subtitle={loading ? 'Loading…' : `${shown.length} bed${shown.length === 1 ? '' : 's'}`}
      accent={accent}
      onClose={onClose}
      footer={
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700 tabular-nums">
              Total <strong className="font-black">{all.length}</strong>
            </span>
            <span className="rounded-full bg-rose-50 px-2.5 py-1 text-rose-700 tabular-nums">
              Occupied <strong className="font-black">{occupiedAll.length}</strong>
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 tabular-nums">
              Vacant <strong className="font-black">{vacantAll.length}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={print}
              disabled={printing || shown.length === 0}
              className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1 font-black text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              {printing ? 'Preparing…' : 'Print'}
            </button>
            <Link href="/bed-status" className="rounded-full bg-indigo-100 px-3 py-1 font-black text-indigo-700 transition hover:bg-indigo-200">
              Open Bed Status
            </Link>
          </div>
        </>
      }
    >
      {error ? (
        <p className="px-4 py-8 text-center text-[12px] font-semibold text-red-600">{error}</p>
      ) : loading ? (
        <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">Loading beds…</p>
      ) : shown.length === 0 ? (
        <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">
          No beds match this filter.
        </p>
      ) : (
        <table className="min-w-full text-[11px]">
          <thead className="sticky top-0 bg-slate-100 text-[10px] font-black tracking-wider text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2 text-left">Bed</th>
              <th className="px-3 py-2 text-left">Department</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-left">Patient</th>
              <th className="px-3 py-2 text-left">Adm. No</th>
              <th className="px-3 py-2 text-left">Admitted</th>
              <th className="px-3 py-2 text-left">Phone</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.BedId} className="border-b border-slate-100 last:border-0 hover:bg-indigo-50/60">
                <td className="px-3 py-2 font-black whitespace-nowrap text-slate-800">{r.Bed || '—'}</td>
                <td className="px-3 py-2 text-slate-600">{r.Department || '—'}</td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                      r.CurrentAdmitionId ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {r.CurrentAdmitionId ? 'Occupied' : 'Vacant'}
                  </span>
                </td>
                <td className="px-3 py-2 font-bold text-slate-700">{r.CurrentPatient || '—'}</td>
                <td className="px-3 py-2 whitespace-nowrap text-slate-500">{r.CurrentAdmitionNo || '—'}</td>
                <td className="px-3 py-2 whitespace-nowrap text-slate-500 tabular-nums">
                  {fmtDate(r.CurrentAdmitionDate)}
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-slate-500 tabular-nums">{r.CurrentPhone || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </ModalShell>
  )
}

/** Occupied beds in one department, loaded on demand from /api/bed-status/beds. */
function BedDeptPopup({ dept, onClose }: { dept: BedDeptRow; onClose: () => void }) {
  const [rows, setRows] = useState<BedRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [moneyFor, setMoneyFor] = useState<{ row: BedRow; view: 'paid' | 'pending' } | null>(null)
  const [admFor, setAdmFor] = useState<string | null>(null)
  const [printing, setPrinting] = useState(false)

  useEffect(() => {
    let active = true
    fetch(`/api/bed-status/beds?DepartmentId=${dept.DepartmentId}&withBills=1`)
      .then((r) => r.json())
      .then((res) => {
        if (!active) return
        if (res?.success) setRows(res.data as BedRow[])
        else setError(res?.error || 'Could not load beds')
      })
      .catch(() => {
        if (active) setError('Could not reach the bed service.')
      })
    return () => {
      active = false
    }
  }, [dept.DepartmentId])

  const occupied = (rows ?? []).filter((r) => r.CurrentAdmitionId)
  const loading = rows === null && !error
  const pct = dept.total > 0 ? Math.round((dept.occupied / dept.total) * 100) : 0
  const totals = occupied.reduce(
    (acc, r) => ({ paid: acc.paid + (r.Paid ?? 0), pending: acc.pending + (r.Pending ?? 0) }),
    { paid: 0, pending: 0 }
  )

  /** Prints this department as a letterhead report (shared helper). */
  const printReport = async () => {
    if (occupied.length === 0 || printing) return
    setPrinting(true)
    try {
      await printLetterheadReport({
        title: `Bed Status & Occupancy — ${dept.Department || 'Unassigned'}`,
        subtitle: 'Occupied beds with collected and outstanding amounts',
        badge: 'Bed Status',
        metaLines: [
          `Department: ${dept.Department || 'Unassigned'}`,
          `Occupied / Total: ${occupied.length} / ${dept.total}`,
        ],
        kpis: [
          { label: 'Total Beds', value: String(dept.total) },
          { label: 'Occupied', value: String(dept.occupied) },
          { label: 'Vacant', value: String(Math.max(dept.total - dept.occupied, 0)) },
          { label: 'Total Paid', value: fmtMoney(totals.paid), tone: 'good' as const },
          { label: 'Total Pending', value: fmtMoney(totals.pending), tone: 'bad' as const },
        ],
        columns: [
          { label: '#', align: 'center' as const },
          { label: 'Bed' },
          { label: 'Patient' },
          { label: 'Adm. No' },
          { label: 'Admitted' },
          { label: 'Phone' },
          { label: 'Paid', align: 'right' as const },
          { label: 'Pending', align: 'right' as const },
        ],
        rows: occupied.map((r, i) => [
          { text: String(i + 1), align: 'center' as const },
          { text: r.Bed || '—', bold: true },
          { text: r.CurrentPatient || '—', bold: true },
          { text: r.CurrentAdmitionNo || r.CurrentAdmitionId || '—' },
          { text: fmtDate(r.CurrentAdmitionDate) },
          { text: r.CurrentPhone || '—' },
          { text: r.Paid === null ? '—' : fmtMoney(r.Paid), align: 'right' as const, tone: 'good' as const },
          { text: r.Pending === null ? '—' : fmtMoney(r.Pending), align: 'right' as const, tone: 'bad' as const },
        ]),
        footer: [
          { text: `Total — ${occupied.length} occupied patient${occupied.length === 1 ? '' : 's'}`, colspan: 6 },
          { text: fmtMoney(totals.paid), align: 'right' as const, tone: 'good' as const },
          { text: fmtMoney(totals.pending), align: 'right' as const, tone: 'bad' as const },
        ],
      })
    } finally {
      setPrinting(false)
    }
  }

  return (
    <>
      <ModalShell
        title={dept.Department || 'Unassigned'}
        subtitle={
          <>
            {dept.occupied} occupied / {dept.total} beds · {pct}% full
          </>
        }
        onClose={onClose}
        footer={
          <>
            <span className="tabular-nums">
              {loading || error ? '—' : `${occupied.length} occupied record${occupied.length === 1 ? '' : 's'}`}
            </span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <button
                type="button"
                onClick={printReport}
                disabled={printing || loading || occupied.length === 0}
                title="Print this department as a letterhead report"
                className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1 font-black text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Printer className="h-3.5 w-3.5" />
                {printing ? 'Preparing…' : 'Print'}
              </button>
              <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 tabular-nums">
                Total paid <strong className="font-black">{fmtMoney(totals.paid)}</strong>
              </span>
              <span className="flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-rose-700 tabular-nums">
                Total pending <strong className="font-black">{fmtMoney(totals.pending)}</strong>
              </span>
              <Link href="/bed-status" className="rounded-full bg-indigo-100 px-3 py-1 font-black text-indigo-700 transition hover:bg-indigo-200">
                Open Bed Status
              </Link>
            </div>
          </>
        }
      >
        {error ? (
          <p className="px-4 py-8 text-center text-[12px] font-semibold text-red-600">{error}</p>
        ) : loading ? (
          <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">
            Loading beds and bills…
          </p>
        ) : occupied.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">
            No occupied beds in this department.
          </p>
        ) : (
          <table className="min-w-full text-[11px]">
            <thead className="sticky top-0 bg-slate-100 text-[10px] font-black tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2 text-left">Bed</th>
                <th className="px-3 py-2 text-left">Patient</th>
                <th className="px-3 py-2 text-left">Adm. No</th>
                <th className="px-3 py-2 text-left">Admitted</th>
                <th className="px-3 py-2 text-right">Paid</th>
                <th className="px-3 py-2 text-right">Pending</th>
                <th className="px-3 py-2 text-left">Phone</th>
              </tr>
            </thead>
            <tbody>
              {occupied.map((r) => (
                <tr key={r.BedId} className="border-b border-slate-100 last:border-0 hover:bg-indigo-50/60">
                  <td className="px-3 py-2 font-black whitespace-nowrap text-slate-800">{r.Bed || '—'}</td>
                  <td className="px-3 py-2 font-bold text-slate-700">{r.CurrentPatient || '—'}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {r.CurrentAdmitionId ? (
                      <button
                        type="button"
                        onClick={() => setAdmFor(String(r.CurrentAdmitionId))}
                        className="font-bold text-indigo-600 underline decoration-dotted underline-offset-2 transition hover:text-indigo-800"
                        title="View admission detail"
                      >
                        {r.CurrentAdmitionNo || r.CurrentAdmitionId}
                      </button>
                    ) : (
                      <span className="font-semibold text-slate-500">{r.CurrentAdmitionNo || '—'}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-semibold whitespace-nowrap text-slate-500 tabular-nums">
                    {fmtDate(r.CurrentAdmitionDate)}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={r.Paid === null}
                      onClick={() => setMoneyFor({ row: r, view: 'paid' })}
                      title="View money receipts"
                      className="font-black text-emerald-700 underline decoration-dotted underline-offset-2 transition hover:text-emerald-900 disabled:cursor-default disabled:no-underline disabled:text-slate-400 tabular-nums"
                    >
                      {r.Paid === null ? '—' : fmtMoney(r.Paid)}
                    </button>
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={r.Pending === null}
                      onClick={() => setMoneyFor({ row: r, view: 'pending' })}
                      title="View pending charges"
                      className={`font-black underline decoration-dotted underline-offset-2 transition hover:opacity-80 disabled:cursor-default disabled:no-underline tabular-nums ${
                        r.Pending && r.Pending > 0 ? 'text-rose-600' : 'text-slate-400'
                      }`}
                    >
                      {r.Pending === null ? '—' : fmtMoney(r.Pending)}
                    </button>
                  </td>
                  <td className="px-3 py-2 font-semibold whitespace-nowrap text-slate-500 tabular-nums">
                    {r.CurrentPhone || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ModalShell>
      {moneyFor && (
        <PatientMoneyPopup row={moneyFor.row} view={moneyFor.view} onClose={() => setMoneyFor(null)} />
      )}
      {admFor && <AdmissionPopup admissionId={admFor} onClose={() => setAdmFor(null)} />}
    </>
  )
}

/** OPD visits behind the "OPD Visits" KPI. */
function OpdVisitsPopup({ records, onClose }: { records: OpdRecord[]; onClose: () => void }) {
  return (
    <ModalShell
      title="OPD Visits"
      subtitle={`${records.length} visit${records.length === 1 ? '' : 's'} in the selected range`}
      accent="from-sky-600 via-blue-600 to-indigo-600"
      onClose={onClose}
      footer={
        <Link href="/table-data" className="rounded-full bg-sky-100 px-3 py-1 font-black text-sky-700 transition hover:bg-sky-200">
          Open visit list
        </Link>
      }
    >
      {records.length === 0 ? (
        <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">No OPD visits in range.</p>
      ) : (
        <table className="min-w-full text-[11px]">
          <thead className="sticky top-0 bg-slate-100 text-[10px] font-black tracking-wider text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2 text-left">Date</th>
              <th className="px-3 py-2 text-left">Patient</th>
              <th className="px-3 py-2 text-left">Doctor</th>
              <th className="px-3 py-2 text-left">Speciality</th>
              <th className="px-3 py-2 text-left">Phone</th>
            </tr>
          </thead>
          <tbody>
            {records.slice(0, 500).map((r) => (
              <tr key={r.PVisitId} className="border-b border-slate-100 last:border-0 hover:bg-sky-50/60">
                <td className="px-3 py-2 whitespace-nowrap text-slate-500 tabular-nums">{fmtDate(r.PVisitDate)}</td>
                <td className="px-3 py-2 font-bold text-slate-800">{r.PatientName || '—'}</td>
                <td className="px-3 py-2 text-slate-600">{r.DoctorName || '—'}</td>
                <td className="px-3 py-2 text-slate-600">{r.SpecialityName || '—'}</td>
                <td className="px-3 py-2 whitespace-nowrap text-slate-500 tabular-nums">{r.PhoneNo || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </ModalShell>
  )
}

/** Admissions behind the "Admissions" KPI and the IPD card. */
function AdmissionsPopup({ records, onClose }: { records: AdmRecord[]; onClose: () => void }) {
  const [printing, setPrinting] = useState(false)

  const print = async () => {
    if (printing) return
    setPrinting(true)
    try {
      await printLetterheadReport({
        title: 'IPD Admissions',
        subtitle: 'Admissions in the selected range',
        badge: 'Admissions',
        metaLines: [`Total admissions: ${records.length}`],
        kpis: [{ label: 'Admissions', value: String(records.length) }],
        columns: [
          { label: 'Adm. No' },
          { label: 'Patient' },
          { label: 'Admitted' },
          { label: 'Department' },
          { label: 'Doctor' },
          { label: 'Phone' },
        ],
        rows: records.map((r) => [
          { text: r.AdmitionNo || r.AdmitionId || '—', bold: true },
          { text: r.PatientName || '—' },
          { text: fmtDate(r.AdmitionDate) },
          { text: r.DepartmentName || '—' },
          { text: r.DoctorName || '—' },
          { text: r.PhoneNo || '—' },
        ]),
        emptyText: 'No admissions in range.',
      })
    } finally {
      setPrinting(false)
    }
  }

  return (
    <ModalShell
      title="Admissions"
      subtitle={`${records.length} admission${records.length === 1 ? '' : 's'} in the selected range`}
      accent="from-emerald-600 via-teal-600 to-cyan-600"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={print}
            disabled={printing || records.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 font-black text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" />
            {printing ? 'Preparing…' : 'Print'}
          </button>
          <Link href="/PatientRegistrationList" className="rounded-full bg-emerald-100 px-3 py-1 font-black text-emerald-700 transition hover:bg-emerald-200">
            Open admission list
          </Link>
        </>
      }
    >
      {records.length === 0 ? (
        <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">No admissions in range.</p>
      ) : (
        <table className="min-w-full text-[11px]">
          <thead className="sticky top-0 bg-slate-100 text-[10px] font-black tracking-wider text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2 text-left">Adm. No</th>
              <th className="px-3 py-2 text-left">Patient</th>
              <th className="px-3 py-2 text-left">Admitted</th>
              <th className="px-3 py-2 text-left">Department</th>
              <th className="px-3 py-2 text-left">Doctor</th>
              <th className="px-3 py-2 text-left">Phone</th>
            </tr>
          </thead>
          <tbody>
            {records.slice(0, 500).map((r) => (
              <tr key={r.AdmitionId} className="border-b border-slate-100 last:border-0 hover:bg-emerald-50/60">
                <td className="px-3 py-2 whitespace-nowrap">
                  {r.AdmitionId ? (
                    <Link
                      href={`/admissionreg?admissionId=${encodeURIComponent(r.AdmitionId)}&mode=view`}
                      className="font-bold text-indigo-600 underline decoration-dotted underline-offset-2 transition hover:text-indigo-800"
                      title="Open admission data"
                    >
                      {r.AdmitionNo || r.AdmitionId}
                    </Link>
                  ) : (
                    <span className="font-bold text-slate-700">{r.AdmitionNo || '—'}</span>
                  )}
                </td>
                <td className="px-3 py-2 font-bold text-slate-800">{r.PatientName || '—'}</td>
                <td className="px-3 py-2 whitespace-nowrap text-slate-500 tabular-nums">{fmtDate(r.AdmitionDate)}</td>
                <td className="px-3 py-2 text-slate-600">{r.DepartmentName || '—'}</td>
                <td className="px-3 py-2 text-slate-600">{r.DoctorName || '—'}</td>
                <td className="px-3 py-2 whitespace-nowrap text-slate-500 tabular-nums">{r.PhoneNo || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </ModalShell>
  )
}

/** Insured (company-backed) admissions behind the IPD card's "Insured" tile. */
function InsuredPopup({ records, onClose }: { records: AdmRecord[]; onClose: () => void }) {
  const [printing, setPrinting] = useState(false)

  const print = async () => {
    if (printing) return
    setPrinting(true)
    try {
      await printLetterheadReport({
        title: 'Insured Admissions',
        subtitle: 'Company-backed admissions in the selected range',
        badge: 'Insured',
        metaLines: [`Insured admissions: ${records.length}`],
        kpis: [{ label: 'Insured', value: String(records.length), tone: 'good' }],
        columns: [
          { label: 'Adm. No' },
          { label: 'Patient' },
          { label: 'Admitted' },
          { label: 'Department' },
          { label: 'Doctor' },
          { label: 'Phone' },
        ],
        rows: records.map((r) => [
          { text: r.AdmitionNo || r.AdmitionId || '—', bold: true },
          { text: r.PatientName || '—' },
          { text: fmtDate(r.AdmitionDate) },
          { text: r.DepartmentName || '—' },
          { text: r.DoctorName || '—' },
          { text: r.PhoneNo || '—' },
        ]),
        emptyText: 'No insured admissions in range.',
      })
    } finally {
      setPrinting(false)
    }
  }

  return (
    <ModalShell
      title="Insured Admissions"
      subtitle={`${records.length} insured admission${records.length === 1 ? '' : 's'} in the selected range`}
      accent="from-amber-600 via-orange-600 to-rose-500"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={print}
            disabled={printing || records.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-600 px-3 py-1 font-black text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" />
            {printing ? 'Preparing…' : 'Print'}
          </button>
          <Link href="/PatientRegistrationList" className="rounded-full bg-amber-100 px-3 py-1 font-black text-amber-700 transition hover:bg-amber-200">
            Open admission list
          </Link>
        </>
      }
    >
      {records.length === 0 ? (
        <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">
          No insured admissions in range.
        </p>
      ) : (
        <table className="min-w-full text-[11px]">
          <thead className="sticky top-0 bg-slate-100 text-[10px] font-black tracking-wider text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2 text-left">Adm. No</th>
              <th className="px-3 py-2 text-left">Patient</th>
              <th className="px-3 py-2 text-left">Admitted</th>
              <th className="px-3 py-2 text-left">Department</th>
              <th className="px-3 py-2 text-left">Doctor</th>
              <th className="px-3 py-2 text-left">Phone</th>
            </tr>
          </thead>
          <tbody>
            {records.slice(0, 500).map((r) => (
              <tr key={r.AdmitionId} className="border-b border-slate-100 last:border-0 hover:bg-amber-50/60">
                <td className="px-3 py-2 whitespace-nowrap">
                  {r.AdmitionId ? (
                    <Link
                      href={`/admissionreg?admissionId=${encodeURIComponent(r.AdmitionId)}&mode=view`}
                      className="font-bold text-indigo-600 underline decoration-dotted underline-offset-2 transition hover:text-indigo-800"
                      title="Open admission data"
                    >
                      {r.AdmitionNo || r.AdmitionId}
                    </Link>
                  ) : (
                    <span className="font-bold text-slate-700">{r.AdmitionNo || '—'}</span>
                  )}
                </td>
                <td className="px-3 py-2 font-bold text-slate-800">{r.PatientName || '—'}</td>
                <td className="px-3 py-2 whitespace-nowrap text-slate-500 tabular-nums">{fmtDate(r.AdmitionDate)}</td>
                <td className="px-3 py-2 text-slate-600">{r.DepartmentName || '—'}</td>
                <td className="px-3 py-2 text-slate-600">{r.DoctorName || '—'}</td>
                <td className="px-3 py-2 whitespace-nowrap text-slate-500 tabular-nums">{r.PhoneNo || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </ModalShell>
  )
}

/** Diagnostic cases behind the Diagnostics card's "Cases" tile. */
function DiagCasesPopup({ cases, onClose }: { cases: DiaCase[]; onClose: () => void }) {
  const [printing, setPrinting] = useState(false)

  const cancelledOf = (c: DiaCase) =>
    c.tests.filter((t) => String(t.Cancel) === '1' || String(t.Cancel) === 'Y').length

  const print = async () => {
    if (printing) return
    setPrinting(true)
    try {
      await printLetterheadReport({
        title: 'Diagnostic Cases',
        subtitle: 'Laboratory cases in the selected range',
        badge: 'Cases',
        metaLines: [`Total cases: ${cases.length}`],
        kpis: [
          { label: 'Cases', value: String(cases.length) },
          { label: 'Tests', value: String(cases.reduce((s, c) => s + c.tests.length, 0)) },
          { label: 'Cancelled', value: String(cases.reduce((s, c) => s + cancelledOf(c), 0)), tone: 'bad' },
        ],
        columns: [
          { label: 'Case No' },
          { label: 'Patient' },
          { label: 'Date' },
          { label: 'Sex' },
          { label: 'Tests', align: 'right' },
          { label: 'Cancelled', align: 'right' },
          { label: 'Phone' },
        ],
        rows: cases.map((c) => [
          { text: c.CaseNo || c.CaseId || '—', bold: true },
          { text: c.PatientName || '—' },
          { text: fmtDate(c.CaseDate) },
          { text: c.Sex || '—', align: 'center' as const },
          { text: String(c.tests.length), align: 'right' as const },
          { text: String(cancelledOf(c)), align: 'right' as const, tone: 'bad' as const },
          { text: c.Phone || '—' },
        ]),
        emptyText: 'No diagnostic cases in range.',
      })
    } finally {
      setPrinting(false)
    }
  }

  return (
    <ModalShell
      title="Diagnostic Cases"
      subtitle={`${cases.length} case${cases.length === 1 ? '' : 's'} in the selected range`}
      accent="from-sky-600 via-cyan-600 to-teal-500"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={print}
            disabled={printing || cases.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-3 py-1 font-black text-white shadow-sm transition hover:bg-sky-700 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" />
            {printing ? 'Preparing…' : 'Print'}
          </button>
          <Link href="/CaseList" className="rounded-full bg-sky-100 px-3 py-1 font-black text-sky-700 transition hover:bg-sky-200">
            Open case list
          </Link>
        </>
      }
    >
      {cases.length === 0 ? (
        <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">No diagnostic cases in range.</p>
      ) : (
        <table className="min-w-full text-[11px]">
          <thead className="sticky top-0 bg-slate-100 text-[10px] font-black tracking-wider text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2 text-left">Case No</th>
              <th className="px-3 py-2 text-left">Patient</th>
              <th className="px-3 py-2 text-left">Date</th>
              <th className="px-3 py-2 text-center">Sex</th>
              <th className="px-3 py-2 text-right">Tests</th>
              <th className="px-3 py-2 text-right">Cancelled</th>
              <th className="px-3 py-2 text-left">Phone</th>
            </tr>
          </thead>
          <tbody>
            {cases.slice(0, 500).map((c) => (
              <tr key={c.CaseId} className="border-b border-slate-100 last:border-0 hover:bg-sky-50/60">
                <td className="px-3 py-2 font-bold whitespace-nowrap text-slate-800">{c.CaseNo || c.CaseId || '—'}</td>
                <td className="px-3 py-2 font-bold text-slate-700">{c.PatientName || '—'}</td>
                <td className="px-3 py-2 whitespace-nowrap text-slate-500 tabular-nums">{fmtDate(c.CaseDate)}</td>
                <td className="px-3 py-2 text-center text-slate-500">{c.Sex || '—'}</td>
                <td className="px-3 py-2 text-right font-black text-slate-700 tabular-nums">{c.tests.length}</td>
                <td className="px-3 py-2 text-right font-black text-rose-600 tabular-nums">{cancelledOf(c)}</td>
                <td className="px-3 py-2 whitespace-nowrap text-slate-500 tabular-nums">{c.Phone || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </ModalShell>
  )
}

/** Same arithmetic the Agent Wise Sale Report screen uses, so totals match. */
function agentCaseTotals(c: AgentSaleCase) {
  const num = (v: unknown) => {
    const n = Number.parseFloat(String(v ?? ''))
    return Number.isFinite(n) ? n : 0
  }
  const tests = c.tests ?? []
  let cancel = 0
  for (const t of tests) if (String(t.CancelTast ?? '') === '1') cancel += num(t.Rate)
  const bill = num(c.Total)
  const disc = Math.max(num(c.DescAmt), num(c.ReceiptDiscount))
  const net = Math.max(0, bill - cancel - disc)
  const receipt = num(c.ReceiptPaid)
  return { net, receipt, balance: Math.max(0, net - receipt), testCount: tests.length }
}

function agentGroupTotals(group: AgentSaleGroup) {
  return group.cases.reduce(
    (acc, c) => {
      const t = agentCaseTotals(c)
      return { net: acc.net + t.net, receipt: acc.receipt + t.receipt, balance: acc.balance + t.balance }
    },
    { net: 0, receipt: 0, balance: 0 }
  )
}

/** One active agent's sales for the selected range, with letterhead printing. */
function AgentSalePopup({ group, onClose }: { group: AgentSaleGroup; onClose: () => void }) {
  const [printing, setPrinting] = useState(false)
  const totals = agentGroupTotals(group)

  const print = async () => {
    if (printing) return
    setPrinting(true)
    try {
      await printLetterheadReport({
        title: `Agent Wise Sale — ${group.name}`,
        subtitle: 'Diagnostic cases against this agent',
        badge: 'Agent Sales',
        metaLines: [`Agent: ${group.name}`, `Net: ${fmtMoney(totals.net)}`],
        kpis: [
          { label: 'Cases', value: String(group.cases.length) },
          { label: 'Net Amount', value: fmtMoney(totals.net) },
          { label: 'Received', value: fmtMoney(totals.receipt), tone: 'good' },
          { label: 'Balance', value: fmtMoney(totals.balance), tone: 'bad' },
        ],
        columns: [
          { label: 'Case No' },
          { label: 'Date' },
          { label: 'Patient' },
          { label: 'Doctor' },
          { label: 'Tests', align: 'right' as const },
          { label: 'Net', align: 'right' as const },
          { label: 'Received', align: 'right' as const },
          { label: 'Balance', align: 'right' as const },
        ],
        rows: group.cases.map((c) => {
          const t = agentCaseTotals(c)
          return [
            { text: String(c.CaseNo ?? c.CaseId ?? '—'), bold: true },
            { text: fmtDate(c.CaseDate ?? null) },
            { text: String(c.PatientName ?? '—') },
            { text: String(c.DoctorName ?? '—') },
            { text: String(t.testCount), align: 'right' as const },
            { text: fmtMoney(t.net), align: 'right' as const },
            { text: fmtMoney(t.receipt), align: 'right' as const, tone: 'good' as const },
            { text: fmtMoney(t.balance), align: 'right' as const, tone: 'bad' as const },
          ]
        }),
        footer: [
          { text: `Total — ${group.cases.length} case${group.cases.length === 1 ? '' : 's'}`, colspan: 5 },
          { text: fmtMoney(totals.net), align: 'right' as const },
          { text: fmtMoney(totals.receipt), align: 'right' as const, tone: 'good' as const },
          { text: fmtMoney(totals.balance), align: 'right' as const, tone: 'bad' as const },
        ],
        emptyText: 'No sales for this agent in the selected range.',
      })
    } finally {
      setPrinting(false)
    }
  }

  return (
    <ModalShell
      title={`Agent Sale — ${group.name}`}
      subtitle={`${group.cases.length} case${group.cases.length === 1 ? '' : 's'} · Net ${fmtMoney(totals.net)}`}
      accent="from-violet-600 via-purple-600 to-fuchsia-600"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={print}
            disabled={printing}
            className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-3 py-1 font-black text-white shadow-sm transition hover:bg-violet-700 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" />
            {printing ? 'Preparing…' : 'Print'}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 tabular-nums">
              Received <strong className="font-black">{fmtMoney(totals.receipt)}</strong>
            </span>
            <span className="rounded-full bg-rose-50 px-2.5 py-1 text-rose-700 tabular-nums">
              Balance <strong className="font-black">{fmtMoney(totals.balance)}</strong>
            </span>
            <Link href="/AgentWiseSaleReport" className="rounded-full bg-violet-100 px-3 py-1 font-black text-violet-700 transition hover:bg-violet-200">
              Open report
            </Link>
          </div>
        </>
      }
    >
      {group.cases.length === 0 ? (
        <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">
          No sales for this agent in the selected range.
        </p>
      ) : (
        <table className="min-w-full text-[11px]">
          <thead className="sticky top-0 bg-slate-100 text-[10px] font-black tracking-wider text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2 text-left">Case No</th>
              <th className="px-3 py-2 text-left">Date</th>
              <th className="px-3 py-2 text-left">Patient</th>
              <th className="px-3 py-2 text-left">Doctor</th>
              <th className="px-3 py-2 text-right">Tests</th>
              <th className="px-3 py-2 text-right">Net</th>
              <th className="px-3 py-2 text-right">Received</th>
              <th className="px-3 py-2 text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {group.cases.map((c, i) => {
              const t = agentCaseTotals(c)
              return (
                <tr key={`${c.CaseId ?? c.CaseNo ?? i}`} className="border-b border-slate-100 last:border-0 hover:bg-violet-50/60">
                  <td className="px-3 py-2 font-bold whitespace-nowrap text-slate-800">{c.CaseNo || c.CaseId || '—'}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-slate-500 tabular-nums">{fmtDate(c.CaseDate ?? null)}</td>
                  <td className="px-3 py-2 font-semibold text-slate-700">{c.PatientName || '—'}</td>
                  <td className="px-3 py-2 text-slate-600">{c.DoctorName || '—'}</td>
                  <td className="px-3 py-2 text-right text-slate-500 tabular-nums">{t.testCount}</td>
                  <td className="px-3 py-2 text-right font-black whitespace-nowrap text-slate-800 tabular-nums">{fmtMoney(t.net)}</td>
                  <td className="px-3 py-2 text-right font-black whitespace-nowrap text-emerald-700 tabular-nums">{fmtMoney(t.receipt)}</td>
                  <td className="px-3 py-2 text-right font-black whitespace-nowrap text-rose-600 tabular-nums">{fmtMoney(t.balance)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </ModalShell>
  )
}

/* ------------------------------------------------------------------- page */

const PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'month', label: 'This Month' },
] as const

type PresetId = (typeof PRESETS)[number]['id']

function fmt(d: Date): string {
  return d.toISOString().split('T')[0]
}

function rangeFor(id: PresetId): [string, string] {
  const now = new Date()
  const today = fmt(now)
  switch (id) {
    case 'yesterday': {
      const y = new Date(now)
      y.setDate(now.getDate() - 1)
      return [fmt(y), fmt(y)]
    }
    case '7d': {
      const s = new Date(now)
      s.setDate(now.getDate() - 6)
      return [fmt(s), today]
    }
    case '30d': {
      const s = new Date(now)
      s.setDate(now.getDate() - 29)
      return [fmt(s), today]
    }
    case 'month': {
      const first = new Date(now.getFullYear(), now.getMonth(), 1)
      return [fmt(first), today]
    }
    default:
      return [today, today]
  }
}

export default function HospitalCommandCenter({
  userName,
  hospitalName,
}: {
  userName: string
  hospitalName: string
}) {
  const [appliedStart, setAppliedStart] = useState(() => rangeFor('today')[0])
  const [appliedEnd, setAppliedEnd] = useState(() => rangeFor('today')[1])
  const [draftFrom, setDraftFrom] = useState(appliedStart)
  const [draftTo, setDraftTo] = useState(appliedEnd)
  const [preset, setPreset] = useState<PresetId>('today')

  const [opd, setOpd] = useState<OpdData | null>(null)
  const [ipd, setIpd] = useState<IpdData | null>(null)
  const [dia, setDia] = useState<DiaData | null>(null)
  const [beds, setBeds] = useState<BedData | null>(null)
  const [bedDepts, setBedDepts] = useState<BedDeptRow[] | null>(null)
  const [bedMoney, setBedMoney] = useState<Record<number, BedMoneyRow> | null>(null)
  const [agentGroups, setAgentGroups] = useState<AgentSaleGroup[] | null>(null)
  const [agentNotice, setAgentNotice] = useState<string | null>(null)
  const [activeAgent, setActiveAgent] = useState<AgentSaleGroup | null>(null)
  const [activeDept, setActiveDept] = useState<BedDeptRow | null>(null)
  const [metricPopup, setMetricPopup] = useState<'opd' | 'admissions' | null>(null)
  const [bedList, setBedList] = useState<'all' | 'occupied' | 'vacant' | null>(null)
  const [miniPopup, setMiniPopup] = useState<'dia-cases' | 'ipd-admissions' | 'ipd-insured' | null>(null)
  const [app, setApp] = useState<AppAnalysis | null>(null)

  const [error, setError] = useState<string | null>(null)
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const [syncedAt, setSyncedAt] = useState<string>('')
  const [refreshTick, setRefreshTick] = useState(0)

  const requestKey = `${appliedStart}|${appliedEnd}|${refreshTick}`
  // Derived rather than stored, so changing the range cannot trip
  // react-hooks/set-state-in-effect: the fetch callback is what settles it.
  const loading = settledKey !== requestKey

  /**
   * All five sources are requested in one parallel fan-out. Each response is
   * validated on its own so a single failing module degrades that panel instead
   * of blanking the whole board. setState only ever runs inside these async
   * callbacks, and the cleanup flag drops responses from superseded requests.
   */
  useEffect(() => {
    let active = true
    const key = `${appliedStart}|${appliedEnd}|${refreshTick}`
    const qs = `fromDate=${appliedStart}&toDate=${appliedEnd}`

    Promise.all([
      fetch(`/api/opd-dashboard?${qs}&limit=800`).then((r) => r.json()),
      fetch(`/api/ipd-dashboard?${qs}&listLimit=200&detailLimit=400`).then((r) => r.json()),
      fetch(`/api/diagnostic-dashboard?${qs}&caseLimit=250&detailLimit=400&topLimit=6`).then((r) =>
        r.json()
      ),
      // Beds are counted the same way as /bed-status: chargeable beds only
      // (BedCh > 0), so the KPI and the Bed Status card can never disagree.
      fetch('/api/bed/stats?excludeZeroCh=1').then((r) => r.json()),
      fetch('/api/bed-status/summary').then((r) => r.json()),
      fetch(`/api/app-analysis?${qs}`).then((r) => r.json()),
    ])
      .then(([opdRes, ipdRes, diaRes, bedRes, bedDeptRes, appRes]) => {
        if (!active) return
        const failures: string[] = []
        if (!opdRes?.success) failures.push('OPD')
        if (!ipdRes?.success) failures.push('IPD')
        if (!diaRes?.success) failures.push('Diagnostics')
        if (!bedRes?.success) failures.push('Beds')
        if (!appRes?.success) failures.push('App')

        setOpd(opdRes?.success ? opdRes.data : null)
        setIpd(ipdRes?.success ? ipdRes.data : null)
        setDia(diaRes?.success ? diaRes.data : null)
        setBeds(bedRes?.success ? bedRes.data : null)
        setBedDepts(
          bedDeptRes?.success
            ? [...((bedDeptRes.data ?? []) as BedDeptRow[])].sort((a, b) => b.total - a.total)
            : null
        )
        setApp(appRes?.success ? (appRes.data as AppAnalysis) : null)
        setError(failures.length ? `Could not load: ${failures.join(', ')}` : null)
        setSyncedAt(
          new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
        )
      })
      .catch(() => {
        if (active) setError('Could not reach the dashboard services.')
      })
      .finally(() => {
        if (active) setSettledKey(key)
      })

    return () => {
      active = false
    }
  }, [appliedStart, appliedEnd, refreshTick])

  /**
   * Department money runs the Final Bill engine for every occupied bed, so it
   * is requested on its own instead of blocking the bed counts. Tiles show a
   * placeholder until it lands.
   */
  useEffect(() => {
    let active = true
    fetch('/api/bed-status/money')
      .then((r) => r.json())
      .then((res) => {
        if (!active || !res?.success) return
        const byDept: Record<number, BedMoneyRow> = {}
        for (const row of res.data as BedMoneyRow[]) byDept[row.DepartmentId] = row
        setBedMoney(byDept)
      })
      .catch(() => {
        /* tile keeps the placeholder */
      })
    return () => {
      active = false
    }
  }, [refreshTick])

  /**
   * Agent sales: only active agents (AgentMaster `Active = 1`) are listed, and
   * the report endpoint caps a request at 31 days, so longer custom ranges show
   * a notice instead of a misleading zero. Runs separately from the main board.
   */
  useEffect(() => {
    let active = true
    const span = Math.round(
      Math.abs(
        new Date(`${appliedEnd}T00:00:00`).getTime() - new Date(`${appliedStart}T00:00:00`).getTime()
      ) / 86400000
    )

    const load = async () => {
      try {
        const [agentsRes, reportRes] = await Promise.all([
          fetch('/api/agents?page=1&limit=1000&status=active')
            .then((r) => r.json())
            .catch(() => null),
          span > 31
            ? Promise.resolve(null)
            : fetch(
                `/api/case-dtl-01/agent-wise-report?fromDate=${appliedStart}&toDate=${appliedEnd}`
              )
                .then((r) => r.json())
                .catch(() => null),
        ])
        if (!active) return

        const agents = (agentsRes?.success ? agentsRes.data : []) as AgentOption[]
        const report = (reportRes?.success ? reportRes.data : []) as Array<{
          agentId: number | null
          agentName: string | null
          cases: AgentSaleCase[] | null
        }>
        const byId = new Map<number, (typeof report)[number]>()
        for (const g of report) byId.set(Number(g.agentId ?? 0), g)

        const merged: AgentSaleGroup[] = agents.map((a) => ({
          id: a.AgentId,
          name: a.Agent || 'Agent',
          cases: byId.get(a.AgentId)?.cases ?? [],
        }))
        merged.sort(
          (a, b) => agentGroupTotals(b).net - agentGroupTotals(a).net || a.name.localeCompare(b.name)
        )

        setAgentGroups(merged)
        setAgentNotice(
          span > 31
            ? 'Agent sales support up to 31 days — pick a shorter range.'
            : reportRes
              ? null
              : 'Agent sales could not be loaded.'
        )
      } catch {
        if (active) {
          setAgentGroups([])
          setAgentNotice('Agent sales could not be loaded.')
        }
      }
    }

    load()
    return () => {
      active = false
    }
  }, [appliedStart, appliedEnd, refreshTick])

  const applyPreset = (id: PresetId) => {
    const [f, t] = rangeFor(id)
    setPreset(id)
    setDraftFrom(f)
    setDraftTo(t)
    setAppliedStart(f)
    setAppliedEnd(t)
  }

  const commitCustomRange = () => {
    setPreset('today' as PresetId)
    setAppliedStart(draftFrom)
    setAppliedEnd(draftTo)
  }

  const days = useMemo(() => {
    const s = new Date(`${appliedStart}T00:00:00`).getTime()
    const e = new Date(`${appliedEnd}T00:00:00`).getTime()
    return Math.max(Math.round(Math.abs(e - s) / 86400000) + 1, 1)
  }, [appliedStart, appliedEnd])

  /* ------------------------------------------------------------ derived */

  const opdVisits = opd?.totalVisits ?? 0
  const ipdAdmits = ipd?.totalPatients ?? 0
  const diaCases = dia?.totalCases ?? 0
  const totalEncounters = opdVisits + ipdAdmits + diaCases

  const opdRevenue = opd?.totalRevenue ?? 0
  const diaRevenue = dia?.totalGrossAmt ?? 0
  // IPD billing is not exposed by /api/ipd-dashboard, so this is deliberately
  // labelled OPD + Lab rather than presented as the hospital's whole takings.
  const combinedRevenue = opdRevenue + diaRevenue

  const bedOccupancy = beds && beds.total > 0 ? (beds.occupied / beds.total) * 100 : 0
  const bedMoneyTotals = useMemo(() => {
    let paid = 0
    let pending = 0
    for (const row of Object.values(bedMoney ?? {})) {
      paid += Number(row.Paid ?? 0)
      pending += Number(row.Pending ?? 0)
    }
    return { paid, pending }
  }, [bedMoney])

  const cEncounters = useCountUp(totalEncounters)
  const cRevenue = useCountUp(combinedRevenue)
  const cVisits = useCountUp(opdVisits)
  const cAdmits = useCountUp(ipdAdmits)
  const cCases = useCountUp(diaCases)
  const cTests = useCountUp(dia?.totalTests ?? 0)
  const cOpdRev = useCountUp(opdRevenue)
  const cDiaRev = useCountUp(diaRevenue)
  const cInsured = useCountUp(ipd?.insured ?? 0)
  const cCancelled = useCountUp(dia?.cancelledTests ?? 0)
  const cPending = useCountUp(dia?.pendingTests ?? 0)

  const cAmbTotal = useCountUp(app?.ambulance.total ?? 0)
  const cAmbPending = useCountUp(app?.ambulance.pending ?? 0)
  const cNurTotal = useCountUp(app?.nursing.total ?? 0)
  const cNurPending = useCountUp(app?.nursing.pending ?? 0)
  const cAppDiaTotal = useCountUp(app?.diagnostic.total ?? 0)
  const cAppDiaCancelled = useCountUp(app?.diagnostic.cancelled ?? 0)
  const cPkgTotal = useCountUp(app?.packages.total ?? 0)
  const cPkgRevenue = useCountUp(Math.round(app?.packages.revenue ?? 0))
  const cRxTotal = useCountUp(app?.prescription.total ?? 0)
  const cRxPending = useCountUp(app?.prescription.pending ?? 0)

  const reportedTests = Math.max((dia?.totalTests ?? 0) - (dia?.cancelledTests ?? 0) - (dia?.pendingTests ?? 0), 0)

  const specialityWise = useMemo<NamedCount[]>(() => {
    const m = new Map<string, { visits: number; amount: number }>()
    for (const r of opd?.records ?? []) {
      const k = r.SpecialityName || 'General'
      const cur = m.get(k) ?? { visits: 0, amount: 0 }
      cur.visits += 1
      cur.amount += Number(r.FinalRecAmt ?? 0)
      m.set(k, cur)
    }
    return [...m.entries()]
      .map(([label, v]) => ({ label, value: v.visits, note: fmtMoney(v.amount) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5)
  }, [opd])

  const doctorTop = useMemo<NamedCount[]>(
    () =>
      (opd?.doctorCounts ?? [])
        .filter((d) => d.Doctor)
        .map((d) => ({ label: d.Doctor as string, value: d.total_patients }))
        .slice(0, 5),
    [opd]
  )

  const deptTop = useMemo<NamedCount[]>(
    () =>
      (ipd?.depts ?? []).map((d) => ({
        label: d.Department,
        value: d.total_patients,
        note: fmtMoney(Number(d.total_amount ?? 0)),
      })).slice(0, 5),
    [ipd]
  )

  const areaTop = useMemo<NamedCount[]>(
    () => (ipd?.areas ?? []).map((a) => ({ label: a.Area, value: a.total_patients })).slice(0, 5),
    [ipd]
  )

  const testTop = useMemo<NamedCount[]>(
    () =>
      (dia?.topTests ?? []).map((t) => ({
        label: t.TestName,
        value: t.total_tests,
        note: fmtMoney(Number(t.total_amount ?? 0)),
      })).slice(0, 5),
    [dia]
  )

  // IPD and Diagnostics both ship a pre-aggregated 6-bucket comparison that is
  // computed from CURRENT_DATE windows, not the selected range. OPD has none, so
  // the facility trend uses the two that do and says so.
  const ipdCmp = ipd?.statsCompare
  const diaCmp = dia?.statsCompare
  const cmpTodayPrev = {
    current: (ipdCmp?.today ?? 0) + (diaCmp?.today ?? 0),
    previous: (ipdCmp?.yesterday ?? 0) + (diaCmp?.yesterday ?? 0),
  }
  const cmpMonth = {
    current: (ipdCmp?.this_month ?? 0) + (diaCmp?.this_month ?? 0),
    previous: (ipdCmp?.last_month ?? 0) + (diaCmp?.last_month ?? 0),
  }
  const cmpDiff = cmpTodayPrev.current - cmpTodayPrev.previous
  const cmpPct =
    cmpTodayPrev.previous === 0
      ? cmpTodayPrev.current === 0
        ? 0
        : 100
      : Number(((cmpDiff / cmpTodayPrev.previous) * 100).toFixed(1))

  const genderSplit = useMemo(() => {
    const f = ipd?.totalFemale ?? 0
    const m = ipd?.totalMale ?? 0
    return { f, m, total: f + m }
  }, [ipd])

  return (
    <div className="relative flex min-h-0 flex-col gap-3" style={STYLE}>
      {/* Soft colour wash behind the board so the translucent (glass) cards have
          something to refract; it stays behind everything and ignores pointers. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-24 top-28 h-72 w-72 rounded-full bg-indigo-400/25 blur-3xl" />
        <div className="absolute right-[-4rem] top-1/3 h-80 w-80 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="absolute bottom-24 left-1/3 h-72 w-72 rounded-full bg-emerald-400/15 blur-3xl" />
      </div>
      {/* ---------------------------------------------------------- header */}
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#070a16] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-indigo-600/50" />
          <div className="orb bottom-[-8rem] left-[28%] h-64 w-64 bg-cyan-500/35" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-fuchsia-500/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-400 shadow-lg shadow-indigo-500/40">
                <LayoutDashboard className="h-7 w-7 text-white" />
              </div>
              <span className="absolute -right-1 -bottom-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 ring-4 ring-[#070a16]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-amber-950" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black tracking-[0.28em] text-cyan-300 uppercase">
                Live · {hospitalName}
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                Hospital{' '}
                <span className="bg-gradient-to-r from-cyan-300 via-indigo-300 to-fuchsia-300 bg-clip-text text-transparent">
                  Command Center
                </span>
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-semibold text-slate-300">
                <span className="truncate">Welcome, {userName}</span>
                <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 font-black tabular-nums">
                  {days} day range
                </span>
                <span className="flex shrink-0 items-center gap-1 tabular-nums">
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-300" />
                  {totalEncounters.toLocaleString('en-IN')} encounters
                </span>
              </p>
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="flex shrink-0 rounded-2xl border border-white/10 bg-white/[0.06] p-1 backdrop-blur">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-black whitespace-nowrap transition-all ${
                    preset === p.id
                      ? 'bg-white text-slate-900 shadow'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <label className="dt-field dt-field-dark shrink-0 !gap-1 !px-2 !py-1.5 [&_input]:!w-[102px] [&_input]:!text-[11px]" title="From date">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-white/80" />
              <input
                type="date"
                value={draftFrom}
                max={draftTo || undefined}
                onChange={(e) => setDraftFrom(e.target.value)}
              />
            </label>
            <span className="shrink-0 text-xs font-black text-white/50">→</span>
            <label className="dt-field dt-field-dark shrink-0 !gap-1 !px-2 !py-1.5 [&_input]:!w-[102px] [&_input]:!text-[11px]" title="To date">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-white/80" />
              <input
                type="date"
                value={draftTo}
                min={draftFrom || undefined}
                onChange={(e) => setDraftTo(e.target.value)}
              />
            </label>

            <button
              type="button"
              onClick={commitCustomRange}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-2xl bg-white px-4 text-[12px] font-black whitespace-nowrap text-slate-900 shadow-lg transition-all hover:bg-cyan-50 active:scale-[0.97]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Load
            </button>
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              title="Refresh current range"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.07] text-slate-200 backdrop-blur transition-all hover:bg-white/15 hover:text-white active:scale-95"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => applyPreset('today')}
              title="Reset to today"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.07] text-slate-200 backdrop-blur transition-all hover:bg-white/15 hover:text-white active:scale-95"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative mt-3 flex items-center justify-between gap-2 text-[11px] font-bold">
          <span className="truncate text-slate-400 tabular-nums">
            {fmtDate(appliedStart)} → {fmtDate(appliedEnd)}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 whitespace-nowrap text-slate-300 tabular-nums backdrop-blur">
            <span className="relative flex h-1.5 w-1.5">
              <span className={`absolute inline-flex h-full w-full rounded-full ${loading ? 'animate-ping bg-cyan-400 opacity-60' : 'bg-emerald-400'}`} />
              <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${loading ? 'bg-cyan-400' : 'bg-emerald-400'}`} />
            </span>
            {loading ? 'SYNCING…' : `LAST SYNC ${syncedAt || '—'}`}
          </span>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-[11px] font-bold text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* -------------------------------------------------- unified KPI row */}
      <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-3 xl:grid-cols-6">
        <CompactStat
          icon={<Activity className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#7c3aed,#4c1d95)"
          label="Total Encounters"
          value={cEncounters.toLocaleString('en-IN')}
          hint="OPD + IPD + Lab"
          loading={loading}
        />
        <CompactStat
          icon={<Coins className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#f59e0b,#b45309)"
          label="Revenue (OPD + Lab)"
          value={fmtMoney(cRevenue)}
          hint="IPD billing excluded"
          loading={loading}
        />
        <CompactStat
          icon={<Stethoscope className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#3b82f6,#1d4ed8)"
          label="OPD Visits"
          value={cVisits.toLocaleString('en-IN')}
          hint={`${days > 0 ? (opdVisits / days).toFixed(1) : 0} per day`}
          loading={loading}
          onClick={() => setMetricPopup('opd')}
        />
        <CompactStat
          icon={<BedDouble className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#10b981,#047857)"
          label="Admissions"
          value={cAdmits.toLocaleString('en-IN')}
          hint={`${cInsured.toLocaleString('en-IN')} insured`}
          loading={loading}
          onClick={() => setMetricPopup('admissions')}
        />
        <CompactStat
          icon={<Microscope className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#0ea5e9,#0369a1)"
          label="Lab Cases"
          value={cCases.toLocaleString('en-IN')}
          hint={`${cTests.toLocaleString('en-IN')} tests`}
          loading={loading}
        />
        <CompactStat
          icon={<Users className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#ec4899,#be185d)"
          label="Bed Occupancy"
          value={loading ? '—' : `${bedOccupancy.toFixed(1)}%`}
          hint={
            beds
              ? `${beds.occupied}/${beds.total} beds · ${beds.vacant} vacant`
              : 'Bed inventory'
          }
          loading={loading}
        />
      </div>

      {/* --------------------------------------------- quick create actions */}
      <div className="grid shrink-0 grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { label: 'New Visit', hint: 'OPD entry', href: '/visit_entry', icon: <ClipboardList className="h-5 w-5" />, gradient: 'from-sky-500 to-blue-600', border: 'border-sky-300/80', shadow: 'hover:shadow-sky-500/30' },
          { label: 'New Case', hint: 'Lab case', href: '/CaseEntry', icon: <Microscope className="h-5 w-5" />, gradient: 'from-violet-500 to-purple-600', border: 'border-violet-300/80', shadow: 'hover:shadow-violet-500/30' },
          { label: 'New Receipt', hint: 'Collect payment', href: '/MoneyReceipt', icon: <ReceiptText className="h-5 w-5" />, gradient: 'from-emerald-500 to-teal-600', border: 'border-emerald-300/80', shadow: 'hover:shadow-emerald-500/30' },
          { label: 'New Registration', hint: 'Patient record', href: '/PatientRegistrationList', icon: <UserRound className="h-5 w-5" />, gradient: 'from-amber-500 to-orange-500', border: 'border-amber-300/80', shadow: 'hover:shadow-amber-500/30' },
        ].map((a) => (
          <Link
            key={a.label}
            href={a.href}
            className={`group flex items-center gap-3 rounded-2xl border-2 bg-white/55 p-3.5 shadow-[0_14px_35px_-22px_rgba(15,23,42,0.45)] ring-1 ring-slate-900/5 backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:bg-white/80 hover:shadow-lg ${a.border} ${a.shadow}`}
          >
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md ${a.gradient}`}>
              {a.icon}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-black text-slate-800">{a.label}</span>
              <span className="block truncate text-[10px] font-semibold text-slate-400">{a.hint}</span>
            </span>
          </Link>
        ))}
      </div>

      {/* --------------------------------------------- bed status (full row) */}
      <div className="grid min-h-0 grid-cols-1 gap-3">
        <ModuleCard
          title="Bed Status"
          subtitle="Live availability by department"
          href="/bed-status"
          icon={<BedDouble className="h-4 w-4" />}
          gradient="linear-gradient(135deg,#6366f1,#4338ca)"
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <MiniStat
              label="Total Beds"
              value={(beds?.total ?? 0).toLocaleString('en-IN')}
              tone="text-indigo-700"
              loading={loading}
              onClick={() => setBedList('all')}
            />
            <MiniStat
              label="Occupied"
              value={(beds?.occupied ?? 0).toLocaleString('en-IN')}
              tone="text-rose-700"
              loading={loading}
              onClick={() => setBedList('occupied')}
            />
            <MiniStat
              label="Vacant"
              value={(beds?.vacant ?? 0).toLocaleString('en-IN')}
              tone="text-emerald-700"
              loading={loading}
              onClick={() => setBedList('vacant')}
            />
            <MiniStat
              label="Total Paid"
              value={fmtShortMoney(bedMoneyTotals.paid)}
              tone="text-emerald-700"
              loading={!bedMoney}
            />
            <MiniStat
              label="Total Pending"
              value={fmtShortMoney(bedMoneyTotals.pending)}
              tone="text-rose-700"
              loading={!bedMoney}
            />
          </div>
          <div>
            <p className="mb-1.5 text-[10px] font-black tracking-wider text-slate-400 uppercase">
              Department wise · click for occupied beds
            </p>
            <BedDeptGrid rows={bedDepts ?? []} loading={loading} onSelect={setActiveDept} money={bedMoney} />
          </div>
        </ModuleCard>
      </div>

      {/* ----------------------------- module panels, one row of three */}
      <div className="grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-3">
        {/* OPD */}
        <ModuleCard
          title="Outpatient (OPD)"
          subtitle="Visits, collection and demand"
          href="/OpdDashboard"
          icon={<Stethoscope className="h-4 w-4" />}
          gradient="linear-gradient(135deg,#3b82f6,#1d4ed8)"
        >
          <div className="grid grid-cols-2 gap-2">
            <MiniStat label="Visits" value={cVisits.toLocaleString('en-IN')} tone="text-sky-700" loading={loading} />
            <MiniStat label="Collection" value={fmtMoney(cOpdRev)} tone="text-blue-700" loading={loading} />
          </div>
          <div>
            <p className="mb-1.5 text-[10px] font-black tracking-wider text-slate-400 uppercase">
              Speciality wise
            </p>
            <BarList items={specialityWise} empty="No OPD visits in range" />
          </div>
        </ModuleCard>

        {/* IPD */}
        <ModuleCard
          title="Inpatient (IPD)"
          subtitle="Admissions and departments"
          href="/IpdDashboard"
          icon={<BedDouble className="h-4 w-4" />}
          gradient="linear-gradient(135deg,#10b981,#047857)"
        >
          <div className="grid grid-cols-2 gap-2">
            <MiniStat
              label="Admissions"
              value={cAdmits.toLocaleString('en-IN')}
              tone="text-emerald-700"
              loading={loading}
              onClick={() => setMiniPopup('ipd-admissions')}
            />
            <MiniStat
              label="Insured"
              value={cInsured.toLocaleString('en-IN')}
              tone="text-amber-600"
              onClick={() => setMiniPopup('ipd-insured')}
            />
          </div>
          <div>
            <p className="mb-1.5 text-[10px] font-black tracking-wider text-slate-400 uppercase">
              Top departments
            </p>
            <BarList
              items={deptTop}
              colors={[BAR_GRADIENTS[1], BAR_GRADIENTS[0], BAR_GRADIENTS[2], BAR_GRADIENTS[3], BAR_GRADIENTS[4]]}
              empty="No admissions in range"
            />
          </div>
        </ModuleCard>

        {/* Diagnostics */}
        <ModuleCard
          title="Diagnostics"
          subtitle="Laboratory cases and test status"
          href="/DiagnosticDashboard"
          icon={<Microscope className="h-4 w-4" />}
          gradient="linear-gradient(135deg,#0ea5e9,#0369a1)"
        >
          <div className="grid grid-cols-2 gap-2">
            <MiniStat
              label="Cases"
              value={cCases.toLocaleString('en-IN')}
              tone="text-sky-700"
              loading={loading}
              onClick={() => setMiniPopup('dia-cases')}
            />
            <MiniStat label="Gross" value={fmtMoney(cDiaRev)} tone="text-emerald-700" loading={loading} />
          </div>
          <div>
            <p className="mb-1.5 text-[10px] font-black tracking-wider text-slate-400 uppercase">
              Most performed tests
            </p>
            <BarList items={testTop} empty="No lab activity in range" />
          </div>
        </ModuleCard>
      </div>

      {/* ------------------------------------------ active agent sales */}
      <div className="grid min-h-0 grid-cols-1 gap-3">
        <ModuleCard
          title="Agent Wise Sale"
          subtitle="Active agents · selected range"
          href="/AgentWiseSaleReport"
          icon={<UserCog className="h-4 w-4" />}
          gradient="linear-gradient(135deg,#8b5cf6,#6d28d9)"
        >
          {agentNotice && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-700">
              {agentNotice}
            </p>
          )}
          {agentGroups === null ? (
            <p className="py-4 text-center text-[11px] font-semibold text-slate-400">Loading agents…</p>
          ) : agentGroups.length === 0 ? (
            <p className="py-4 text-center text-[11px] font-semibold text-slate-400">No active agents</p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {agentGroups.map((g) => {
                const t = agentGroupTotals(g)
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setActiveAgent(g)}
                    title={`${g.name} — view sale report`}
                    className="group rounded-xl border border-white/70 bg-white/65 p-2 text-left backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-violet-300 hover:bg-white/90 hover:shadow-md active:scale-[0.98]"
                  >
                    <div className="line-clamp-2 text-[10px] leading-tight font-black tracking-wide text-slate-500 uppercase">
                      {g.name}
                    </div>
                    <div className="mt-1 flex items-baseline gap-1 tabular-nums">
                      <span className="text-lg leading-none font-black text-slate-800">
                        {g.cases.length}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400">
                        case{g.cases.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] font-black tabular-nums">
                      <span className="text-violet-700">{fmtShortMoney(t.net)} net</span>
                      <span className={t.balance > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                        {fmtShortMoney(t.balance)} due
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </ModuleCard>
      </div>

      {/* --------------------------------------------- app analysis (booking app) */}
      <div className="flex shrink-0 items-center gap-2 px-0.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-md">
          <Smartphone className="h-4 w-4" />
        </span>
        <h2 className="text-[13px] font-black tracking-wider text-slate-800 uppercase">
          App Analysis
        </h2>
        <span className="truncate text-[11px] font-semibold text-slate-400">
          Booking App · {fmtDate(appliedStart)} → {fmtDate(appliedEnd)}
        </span>
      </div>
      <div className="grid min-h-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {/* Ambulance Booking */}
        <ModuleCard
          title="Ambulance Booking"
          subtitle="Pickup requests"
          href="/pickup-requests"
          icon={<Ambulance className="h-4 w-4" />}
          gradient="linear-gradient(135deg,#f43f5e,#b91c1c)"
        >
          <div className="grid grid-cols-2 gap-2">
            <MiniStat label="Total" value={cAmbTotal.toLocaleString('en-IN')} tone="text-rose-700" loading={loading} />
            <MiniStat label="Pending" value={cAmbPending.toLocaleString('en-IN')} tone="text-amber-600" loading={loading} />
          </div>
        </ModuleCard>

        {/* Nursing Booking */}
        <ModuleCard
          title="Nursing Booking"
          subtitle="Home-care bookings"
          href="/nursing-bookings"
          icon={<HeartPulse className="h-4 w-4" />}
          gradient="linear-gradient(135deg,#14b8a6,#047857)"
        >
          <div className="grid grid-cols-2 gap-2">
            <MiniStat label="Total" value={cNurTotal.toLocaleString('en-IN')} tone="text-teal-700" loading={loading} />
            <MiniStat label="Pending" value={cNurPending.toLocaleString('en-IN')} tone="text-amber-600" loading={loading} />
          </div>
        </ModuleCard>

        {/* Diagnostic Bookings */}
        <ModuleCard
          title="Diagnostic Bookings"
          subtitle="Lab booking register"
          href="/DiagnosticBookingList"
          icon={<Microscope className="h-4 w-4" />}
          gradient="linear-gradient(135deg,#f59e0b,#c2410c)"
        >
          <div className="grid grid-cols-2 gap-2">
            <MiniStat label="Total" value={cAppDiaTotal.toLocaleString('en-IN')} tone="text-amber-700" loading={loading} />
            <MiniStat label="Cancelled" value={cAppDiaCancelled.toLocaleString('en-IN')} tone="text-red-600" loading={loading} />
          </div>
        </ModuleCard>

        {/* Package Booking List */}
        <ModuleCard
          title="Package Booking List"
          subtitle="Health package sales"
          href="/PackageManagement"
          icon={<Package className="h-4 w-4" />}
          gradient="linear-gradient(135deg,#8b5cf6,#a21caf)"
        >
          <div className="grid grid-cols-2 gap-2">
            <MiniStat label="Purchases" value={cPkgTotal.toLocaleString('en-IN')} tone="text-violet-700" loading={loading} />
            <MiniStat label="Revenue" value={fmtMoney(cPkgRevenue)} tone="text-emerald-700" loading={loading} />
          </div>
        </ModuleCard>

        {/* Prescription Delivery */}
        <ModuleCard
          title="Prescription Delivery"
          subtitle="Medicine doorstep delivery"
          href="/prescription-delivery"
          icon={<Pill className="h-4 w-4" />}
          gradient="linear-gradient(135deg,#06b6d4,#0369a1)"
        >
          <div className="grid grid-cols-2 gap-2">
            <MiniStat label="Total" value={cRxTotal.toLocaleString('en-IN')} tone="text-cyan-700" loading={loading} />
            <MiniStat label="Pending" value={cRxPending.toLocaleString('en-IN')} tone="text-amber-600" loading={loading} />
          </div>
        </ModuleCard>
      </div>

      {/* ------------------------------------------ charts + mix + trend */}
      <div className="grid min-h-0 grid-cols-1 gap-3 md:grid-cols-2">
        <SectionCard
          title="Doctor Patient Traffic"
          badge="TOP 5"
          href="/OpdDashboard"
          gradient="linear-gradient(135deg,#3b82f6,#1d4ed8)"
          icon={<Stethoscope className="h-4 w-4" />}
        >
          <BarList items={doctorTop} empty="No consultation data in range" />
        </SectionCard>

        <SectionCard
          title="Top Admission Areas"
          badge="TOP 5"
          href="/IpdDashboard"
          gradient="linear-gradient(135deg,#10b981,#047857)"
          icon={<BedDouble className="h-4 w-4" />}
        >
          <BarList
            items={areaTop}
            colors={[BAR_GRADIENTS[1], BAR_GRADIENTS[2], BAR_GRADIENTS[0], BAR_GRADIENTS[4], BAR_GRADIENTS[3]]}
            empty="No area data in range"
          />
        </SectionCard>

        <SectionCard
          title="Test Status Split"
          badge="BAR"
          gradient="linear-gradient(135deg,#0ea5e9,#0369a1)"
          icon={<TestTube2 className="h-4 w-4" />}
        >
          <StatusBars
            total={dia?.totalTests ?? 0}
            caption="Total Tests"
            loading={loading}
            slices={[
              { label: 'Reported', value: reportedTests, color: '#10b981' },
              { label: 'Pending', value: dia?.pendingTests ?? 0, color: '#f59e0b' },
              { label: 'Cancelled', value: dia?.cancelledTests ?? 0, color: '#ef4444' },
            ]}
          />
        </SectionCard>

        <SectionCard
          title="Facility Trend"
          badge="D / M"
          gradient="linear-gradient(135deg,#8b5cf6,#6d28d9)"
          icon={<TrendingUp className="h-4 w-4" />}
        >
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-slate-100 bg-slate-50 px-2 py-2 text-center">
              <div className="text-lg font-black text-sky-700">{cmpTodayPrev.current}</div>
              <div className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
                Today
              </div>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 px-2 py-2 text-center">
              <div
                className={`text-lg font-black ${cmpDiff >= 0 ? 'text-emerald-600' : 'text-red-500'}`}
              >
                {cmpDiff >= 0 ? '+' : ''}
                {cmpDiff}
              </div>
              <div className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
                Diff
              </div>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 px-2 py-2 text-center">
              <div
                className={`text-lg font-black ${cmpDiff >= 0 ? 'text-emerald-600' : 'text-red-500'}`}
              >
                {cmpDiff >= 0 ? '+' : ''}
                {cmpPct}%
              </div>
              <div className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
                Change
              </div>
            </div>
          </div>

          <div className="mt-1 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
              <span>Yesterday</span>
              <span>{cmpTodayPrev.previous}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-slate-100 shadow-inner">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${cmpTodayPrev.previous > 0 ? Math.min(100, (cmpTodayPrev.previous / Math.max(cmpTodayPrev.current, cmpTodayPrev.previous, 1)) * 100) : 0}%`,
                  background: 'linear-gradient(90deg,#4338ca,#6366f1,#818cf8)',
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
              <span>Today</span>
              <span>{cmpTodayPrev.current}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-slate-100 shadow-inner">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${cmpTodayPrev.current > 0 ? Math.min(100, (cmpTodayPrev.current / Math.max(cmpTodayPrev.current, cmpTodayPrev.previous, 1)) * 100) : 0}%`,
                  background: 'linear-gradient(90deg,#0369a1,#0ea5e9,#38bdf8)',
                }}
              />
            </div>
          </div>

          <div className="mt-auto grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 text-center">
            <div>
              <div className="text-sm font-black text-slate-800">{cmpMonth.current}</div>
              <div className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
                Month vs {cmpMonth.previous}
              </div>
            </div>
            <div>
              <div className="text-sm font-black text-slate-800">
                {genderSplit.f}/{genderSplit.m}
              </div>
              <div className="text-[10px] font-bold tracking-wide text-slate-400 uppercase">
                Female / Male
              </div>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* ------------------------------------------------- footer summary */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/60 bg-white/55 px-4 py-3 text-[11px] font-bold text-slate-500 shadow-[0_14px_35px_-24px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5 backdrop-blur-xl">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <Ban className="h-3.5 w-3.5 text-rose-500" />
            Cancelled tests <strong className="text-slate-800">{loading ? '—' : cCancelled.toLocaleString('en-IN')}</strong>
          </span>
          <span className="flex items-center gap-1.5">
            <TestTube2 className="h-3.5 w-3.5 text-amber-500" />
            Pending tests <strong className="text-slate-800">{loading ? '—' : cPending.toLocaleString('en-IN')}</strong>
          </span>
          <span className="flex items-center gap-1.5">
            <VenusAndMars className="h-3.5 w-3.5 text-violet-500" />
            Gender F/M{' '}
            <strong className="text-slate-800">
              {loading ? '—' : `${genderSplit.f}/${genderSplit.m}`}
            </strong>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-slate-400">Drill down:</span>
          <Link
            href="/OpdDashboard"
            className="rounded-full bg-sky-100 px-2.5 py-1 font-black text-sky-700 transition hover:bg-sky-200"
          >
            OPD
          </Link>
          <Link
            href="/IpdDashboard"
            className="rounded-full bg-emerald-100 px-2.5 py-1 font-black text-emerald-700 transition hover:bg-emerald-200"
          >
            IPD
          </Link>
          <Link
            href="/DiagnosticDashboard"
            className="rounded-full bg-violet-100 px-2.5 py-1 font-black text-violet-700 transition hover:bg-violet-200"
          >
            Diagnostics
          </Link>
          <Link
            href="/bed-status"
            className="rounded-full bg-amber-100 px-2.5 py-1 font-black text-amber-700 transition hover:bg-amber-200"
          >
            Bed Status
          </Link>
        </div>
      </div>

      {activeDept && <BedDeptPopup dept={activeDept} onClose={() => setActiveDept(null)} />}
      {metricPopup === 'opd' && (
        <OpdVisitsPopup records={opd?.records ?? []} onClose={() => setMetricPopup(null)} />
      )}
      {metricPopup === 'admissions' && (
        <AdmissionsPopup
          records={ipd?.detailedAdmissions ?? ipd?.patientList ?? []}
          onClose={() => setMetricPopup(null)}
        />
      )}
      {miniPopup === 'dia-cases' && (
        <DiagCasesPopup cases={dia?.cases ?? []} onClose={() => setMiniPopup(null)} />
      )}
      {miniPopup === 'ipd-admissions' && (
        <AdmissionsPopup
          records={ipd?.detailedAdmissions ?? ipd?.patientList ?? []}
          onClose={() => setMiniPopup(null)}
        />
      )}
      {miniPopup === 'ipd-insured' && (
        <InsuredPopup
          records={(ipd?.detailedAdmissions ?? ipd?.patientList ?? []).filter((r) => r.Company === 'Y')}
          onClose={() => setMiniPopup(null)}
        />
      )}
      {activeAgent && <AgentSalePopup group={activeAgent} onClose={() => setActiveAgent(null)} />}
      {bedList && <BedListPopup mode={bedList} onClose={() => setBedList(null)} />}
    </div>
  )
}
