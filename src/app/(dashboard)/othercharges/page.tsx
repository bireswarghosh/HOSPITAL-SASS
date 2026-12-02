'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Eye, HandCoins, Search, X, Sparkles, Phone, MapPin, CalendarDays, User } from 'lucide-react'
import AdmissionChargesDialog from '@/components/other-charges/admission-charges-dialog'
import { todayLocal } from '@/lib/package-window'

type AdmRow = {
  RegistrationId?: string
  AdmitionId?: string
  PatientName?: string | null
  PhoneNo?: string | null
  Age?: number | null
  Sex?: string | null
  Add1?: string | null
  RegistrationDate?: string | null
  GurdianName?: string | null
  Bed?: string | null
  Status?: string | null
  CompanyId?: string | number | null
  DepartmentName?: string | null
  BedDepartment?: string | null
  OtherChargesCount?: number | null
}

const fmtDate = (v: unknown) => (v ? String(v).slice(0, 10) : 'N/A')
const sexLabel = (s: string | null | undefined) =>
  s === 'M' ? 'Male' : s === 'F' ? 'Female' : s === 'O' ? 'Other' : (s ?? '')

const inputCls =
  'h-10 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 text-xs font-semibold text-slate-800 shadow-sm outline-none transition-all placeholder:font-normal placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100'
const filterLabel = 'mb-1.5 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400'

/** Number of other-charge lines already saved against this admission. */
const chargeCount = (row: AdmRow) => {
  const n = Number(row.OtherChargesCount ?? 0)
  return Number.isFinite(n) && n > 0 ? n : 0
}

function initialsOf(name: string | null | undefined) {
  const clean = String(name || '').trim()
  if (!clean) return '–'
  const parts = clean.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

/* ---------------- list filter persistence ---------------- */

/**
 * `localStorage` key for the list filter.
 *
 * The filter is remembered so that reloading the page - or navigating to a
 * charge popup and back - does not silently throw away the range the user
 * narrowed the register down to. Only the Reset button clears it.
 */
const FILTER_KEY = 'occ:list-filter'

type ListFilter = { fromDate: string; toDate: string; name: string; phone: string }

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

/**
 * Both date pickers default to today, so the register opens on the current
 * day's admissions instead of every admission ever recorded.
 */
const defaultFilter = (): ListFilter => ({
  fromDate: todayLocal(),
  toDate: todayLocal(),
  name: '',
  phone: '',
})

/**
 * The filter the user last applied, or null on a first visit.
 *
 * Values are validated rather than trusted. This is untyped input from storage
 * that any other script on the origin - or an older build of this page - may
 * have written, and a malformed `YYYY-MM-DD` would be forwarded straight to the
 * API as `fromDate`/`toDate`. A bad field falls back to its default instead of
 * poisoning the query.
 */
function readStoredFilter(): ListFilter | null {
  if (typeof window === 'undefined') return null
  let parsed: unknown
  try {
    const raw = window.localStorage.getItem(FILTER_KEY)
    if (!raw) return null
    parsed = JSON.parse(raw)
  } catch {
    // Unavailable (private mode, blocked cookies) or corrupt JSON: fall back to
    // the defaults rather than failing the page.
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const p = parsed as Partial<ListFilter>
  const d = defaultFilter()
  let fromDate = typeof p.fromDate === 'string' && ISO_DAY.test(p.fromDate) ? p.fromDate : d.fromDate
  let toDate = typeof p.toDate === 'string' && ISO_DAY.test(p.toDate) ? p.toDate : d.toDate
  // `YYYY-MM-DD` sorts lexically, so a stored range that ended up inverted can
  // be repaired here. Left alone it would swap the `min`/`max` on the two date
  // inputs and make both of them unpickable.
  if (fromDate > toDate) [fromDate, toDate] = [toDate, fromDate]
  return {
    fromDate,
    toDate,
    name: typeof p.name === 'string' ? p.name : '',
    phone: typeof p.phone === 'string' ? p.phone : '',
  }
}

function writeStoredFilter(f: ListFilter) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(FILTER_KEY, JSON.stringify(f))
  } catch {
    // Storage full or blocked: the filter still works for this visit.
  }
}

export default function OtherChargesPage() {
  const router = useRouter()
  const [rows, setRows] = useState<AdmRow[]>([])
  const [loading, setLoading] = useState(true)
  // Seeded empty on purpose: the mount effect below restores the stored filter
  // (or today's defaults) and `filterReady` stops the persist effect from
  // writing these empty values back over it.
  const [searchName, setSearchName] = useState('')
  const [searchPhone, setSearchPhone] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [filterReady, setFilterReady] = useState(false)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [limit] = useState(100)
  const [chargeRow, setChargeRow] = useState<AdmRow | null>(null)
  const [chargeReadOnly, setChargeReadOnly] = useState(false)

  /** Charges = editable popup, View = the same popup with editing removed. */
  const openCharges = (row: AdmRow, readOnly: boolean) => {
    setChargeReadOnly(readOnly)
    setChargeRow(row)
  }

  /**
   * `override` exists because the state setters have not landed by the time a
   * Reset click calls `load`, so the closure would still see the filters being
   * replaced and would re-issue the query the user just dismissed.
   */
  const load = useCallback(
    async (p = 1, override?: ListFilter) => {
      const f = override ?? { fromDate, toDate, name: searchName, phone: searchPhone }
      setLoading(true)
      try {
        const qs = new URLSearchParams({ page: String(p), limit: String(limit) })
        if (f.name.trim()) qs.set('name', f.name.trim())
        if (f.phone.trim()) qs.set('phone', f.phone.trim())
        if (f.fromDate) qs.set('fromDate', f.fromDate)
        if (f.toDate) qs.set('toDate', f.toDate)
        const j = await fetch(`/api/admissions?${qs.toString()}`).then((r) => r.json())
        if (!j.success) {
          setRows([])
          setTotal(0)
          setTotalPages(1)
          return
        }
        const all: AdmRow[] = (j.data ?? []).map((x: AdmRow) => ({
          ...x,
          RegistrationId: x.RegistrationId ?? x.AdmitionId,
        }))
        setTotal(j.pagination?.total ?? 0)
        setTotalPages(j.pagination?.totalPages ?? 1)
        setRows(all)
        setPage(j.pagination?.page ?? p)
      } catch {
        setRows([])
      } finally {
        setLoading(false)
      }
    },
    [limit, searchName, searchPhone, fromDate, toDate]
  )

  // Tracks the range the current results were loaded for, so the auto-apply
  // effect below only fires on a genuine date change and not on the restore.
  const prevDates = useRef({ from: '', to: '' })

  useEffect(() => {
    // Restore the filter the user last applied, falling back to today for both
    // ends of the range. This is the only place the filter is seeded, which is
    // what stops a reload (or any other re-render) from resetting what the user
    // applied - the Search button and Reset are the only things that change it
    // afterwards.
    const next = readStoredFilter() ?? defaultFilter()
    // Deferred to a task for two reasons: the first paint happens before the
    // request goes out, and the setters are not called synchronously in the
    // effect body, which would cascade an extra render on every mount.
    const t = setTimeout(() => {
      setSearchName(next.name)
      setSearchPhone(next.phone)
      setFromDate(next.fromDate)
      setToDate(next.toDate)
      setFilterReady(true)
      // Seed the guard with the range just loaded, otherwise the auto-apply
      // effect sees the restore as a date change and fetches a second time.
      prevDates.current = { from: next.fromDate, to: next.toDate }
      void load(1, next)
      // Deep link (parity with the legacy `/other-charges` screen, which was
      // opened with `location.state.admissionId`): `?admissionId=A-..%2F26-27`
      // or `?admissionId=..&view=1` auto-opens the charge popup for that
      // admission, e.g. from PatientWiseDueDetails or a bookmarked URL.
      try {
        const qs = new URLSearchParams(window.location.search)
        const deepId = (qs.get('admissionId') ?? '').trim()
        if (deepId) {
          setChargeReadOnly(qs.get('view') === '1' || qs.get('readOnly') === '1')
          setChargeRow({ AdmitionId: deepId })
        }
      } catch {
        // Non-browser or malformed query: list still loads normally.
      }
    }, 0)
    return () => clearTimeout(t)
    // Initial load only; the filter buttons re-run `load` explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    // Gated on `filterReady` so this cannot fire with the empty defaults and
    // overwrite the value the mount effect just read back.
    if (!filterReady) return
    writeStoredFilter({ fromDate, toDate, name: searchName, phone: searchPhone })
  }, [filterReady, fromDate, toDate, searchName, searchPhone])

  // Auto-show results the moment a date is picked (mount is covered above).
  useEffect(() => {
    if (!filterReady) return
    if (prevDates.current.from === fromDate && prevDates.current.to === toDate) return
    prevDates.current = { from: fromDate, to: toDate }
    const t = setTimeout(() => void load(1), 0)
    return () => clearTimeout(t)
  }, [filterReady, fromDate, toDate, load])

  /** The only thing that clears the filter: back to both dates = today. */
  const resetFilter = () => {
    const d = defaultFilter()
    setSearchName(d.name)
    setSearchPhone(d.phone)
    setFromDate(d.fromDate)
    setToDate(d.toDate)
    // Seed the auto-apply guard with the range just fetched. Without this the
    // effect above reads the reset as a date change and issues a second,
    // identical request.
    prevDates.current = { from: d.fromDate, to: d.toDate }
    void load(1, d)
  }

  const filtered = rows

  return (
    <div className="flex h-[calc(100vh-32px)] flex-col gap-3 lg:h-[calc(100vh-112px)]" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}>
      {/* ── Hero ── */}
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#0d0803] px-5 py-4 text-white shadow-xl shadow-amber-950/30 sm:px-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.4)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="orb left-[4%] top-[-110%] h-[15rem] w-[15rem] bg-amber-500/30" />
          <div className="orb right-[10%] top-[-70%] h-[11rem] w-[11rem] bg-orange-600/25" style={{ animationDelay: '-4s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center gap-3">
          <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-lg shadow-amber-500/40">
            <HandCoins className="h-6 w-6" />
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0d0803] bg-emerald-400" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-black tracking-tight">
              Other{' '}
              <span className="bg-gradient-to-r from-amber-300 to-orange-300 bg-clip-text text-transparent">
                Charges
              </span>
            </h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-amber-100/80">
              <Sparkles className="h-3 w-3 shrink-0" />
              <span className="tabular-nums">IPD admissions · {filtered.length} shown of {total.toLocaleString('en-IN')}</span>
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => router.push('/Opd_Other_Charges')}
              title="Open OPD Other Charges billing"
              className="inline-flex h-9 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 text-[11px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.97]"
            >
              <HandCoins className="h-3.5 w-3.5" /> Billing
            </button>
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.07] px-4 text-[11px] font-black text-amber-100/90 backdrop-blur transition-all hover:bg-white/15 hover:text-white active:scale-[0.97]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
          </div>
        </div>
      </div>

      {/* ── Related links (parity map: legacy sidebar + due-details shortcuts) ── */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-3xl border border-amber-100 bg-amber-50/60 px-4 py-2 text-[11px] font-bold text-slate-600">
        <span className="font-black uppercase tracking-[0.12em] text-amber-600/80">Related:</span>
        <a href="/OtherChargesMaster" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Charge Master</a>
        <a href="/CompanyWiseOtherChargesRate" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Company-wise Rates</a>
        <a href="/PatientWiseDueDetails" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Patient Due Details</a>
        <a href="/PatientRegistrationList" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Admission List</a>
        <a href="/fina-bill-list2" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Final Bill Query</a>
        <span className="ml-auto hidden font-mono font-semibold text-slate-400 md:inline">deep link: ?admissionId=A-000953%2F26-27&amp;view=1</span>
      </div>

      {/* ── Search ── */}
      <div className="shrink-0 rounded-3xl border border-white bg-white p-4 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)] sm:p-5">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="min-w-[160px] flex-1">
            <label className={filterLabel}>Search by Name</label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className={`${inputCls} pl-10`} value={searchName} onChange={(e) => setSearchName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load(1)} placeholder="Patient name…" />
            </div>
          </div>
          <div className="min-w-[140px] flex-1">
            <label className={filterLabel}>Search by Phone</label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className={`${inputCls} pl-10 font-mono tabular-nums`} value={searchPhone} onChange={(e) => setSearchPhone(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load(1)} placeholder="Phone…" />
            </div>
          </div>
          <div className="min-w-[150px] flex-1">
            <label className={filterLabel}>From Date</label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input type="date" className={`${inputCls} pl-10 tabular-nums`} value={fromDate} max={toDate || undefined} onChange={(e) => setFromDate(e.target.value)} />
            </div>
          </div>
          <div className="min-w-[150px] flex-1">
            <label className={filterLabel}>To Date</label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input type="date" className={`${inputCls} pl-10 tabular-nums`} value={toDate} min={fromDate || undefined} onChange={(e) => setToDate(e.target.value)} />
            </div>
          </div>
          <button
            type="button"
            onClick={() => load(1)}
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 text-[11px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <Search className="h-3.5 w-3.5" /> Search
          </button>
          <button
            type="button"
            onClick={resetFilter}
            title="Clear the filter and show both dates as today"
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-5 text-[11px] font-black text-slate-500 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.97]"
          >
            <X className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* ── Table ── */}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-28px_rgba(15,23,42,0.3)]">
        <div className="scroll-warm min-h-0 flex-1 overflow-auto">
          <table className="w-full min-w-[1320px] border-collapse text-xs">
            <thead className="sticky top-0 z-10">
              <tr className="bg-gradient-to-r from-amber-950 via-orange-900 to-amber-950 text-left text-[10px] font-black uppercase tracking-[0.12em] text-white shadow-[0_2px_0_0_rgba(251,191,36,0.55)]">
                <th className="px-3 py-3">Actions</th>
                <th className="px-3 py-3">Admission ID</th>
                <th className="px-3 py-3">Patient Name</th>
                <th className="px-3 py-3">Phone</th>
                <th className="px-3 py-3 text-center">Age</th>
                <th className="px-3 py-3">Gender</th>
                <th className="px-3 py-3">Address</th>
                <th className="px-3 py-3">Admission Date</th>
                <th className="px-3 py-3 text-center">Charges Added</th>
                <th className="px-3 py-3">Guardian</th>
                <th className="px-3 py-3">Bed</th>
                <th className="px-3 py-3 text-center">Status</th>
                <th className="px-3 py-3">Company</th>
                <th className="px-3 py-3">Department</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [0, 1, 2, 3].map((i) => (
                  <tr key={i} className="border-b border-slate-50 last:border-0">
                    <td className="px-3 py-2.5"><div className="flex animate-pulse gap-1.5"><div className="h-7 w-24 rounded-xl bg-slate-200" /><div className="h-7 w-16 rounded-xl bg-slate-100" /></div></td>
                    <td className="px-3 py-2.5"><div className="h-3.5 w-20 animate-pulse rounded bg-slate-100" /></td>
                    <td className="px-3 py-2.5">
                      <div className="flex animate-pulse items-center gap-2">
                        <div className="h-8 w-8 rounded-xl bg-slate-200" />
                        <div className="h-3.5 w-28 rounded bg-slate-200" />
                      </div>
                    </td>
                    <td className="px-3 py-2.5" colSpan={11}><div className="h-3.5 w-full animate-pulse rounded bg-slate-50" /></td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={14} className="px-3 py-14 text-center">
                    <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-500">
                      <HandCoins className="h-6 w-6" />
                    </span>
                    <p className="mt-3 text-sm font-black text-slate-700">No records found</p>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-400">Try widening the search filters.</p>
                  </td>
                </tr>
              ) : (
                filtered.map((row, i) => (
                  <tr key={`${row.RegistrationId}-${i}`} className={`group border-b border-slate-50 transition-colors last:border-0 ${i % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-amber-50/60`}>
                    <td className="whitespace-nowrap px-2.5 py-1.5">
                      <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100/80 p-1 ring-1 ring-slate-200/60 transition-colors group-hover:bg-white group-hover:shadow-sm">
                        <button
                          type="button"
                          onClick={() => openCharges(row, false)}
                          title="Open this admission's other charges"
                          className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 px-2.5 py-1.5 text-[11px] font-black text-white shadow-md shadow-amber-500/30 transition-all hover:brightness-110 active:scale-95"
                        >
                          <HandCoins className="h-3.5 w-3.5" /> Charges
                        </button>
                        <button
                          type="button"
                          onClick={() => openCharges(row, true)}
                          title="View charges (read only)"
                          className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-cyan-500 hover:text-white hover:shadow-md hover:shadow-cyan-500/30"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-[11px] font-black text-orange-700">{row.AdmitionId ?? row.RegistrationId ?? '-'}</td>
                    <td className="px-2.5 py-1.5">
                      <span className="flex items-center gap-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-[10px] font-black text-white shadow-md shadow-orange-500/25">
                          {initialsOf(row.PatientName)}
                        </span>
                        <span className="truncate font-bold text-slate-900">{row.PatientName ?? '-'}</span>
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-[11px] font-semibold tabular-nums text-slate-600">{row.PhoneNo ?? '-'}</td>
                    <td className="px-2.5 py-1.5 text-center">
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-black tabular-nums text-slate-600 ring-1 ring-slate-200">
                        {row.Age ?? '-'}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 font-semibold text-slate-600">{sexLabel(row.Sex) || '-'}</td>
                    <td className="max-w-[170px] truncate px-2.5 py-1.5 font-medium text-slate-500" title={row.Add1 ?? ''}>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 shrink-0 text-slate-300" /> {row.Add1 || '-'}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 font-semibold tabular-nums text-slate-600">{fmtDate(row.RegistrationDate)}</td>
                    <td className="px-2.5 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => openCharges(row, false)}
                        title={
                          chargeCount(row) > 0
                            ? `${chargeCount(row)} other charge${chargeCount(row) === 1 ? '' : 's'} added`
                            : 'No other charges added yet'
                        }
                        className={`inline-flex min-w-[42px] items-center justify-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black tabular-nums transition-all active:scale-95 ${
                          chargeCount(row) > 0
                            ? 'bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/25 hover:brightness-110'
                            : 'bg-slate-100 text-slate-300 ring-1 ring-slate-200'
                        }`}
                      >
                        {chargeCount(row) > 0 && <span className="h-1 w-1 rounded-full bg-white" />}
                        {chargeCount(row)}
                      </button>
                    </td>
                    <td className="max-w-[130px] truncate px-2.5 py-1.5 font-semibold text-slate-600" title={row.GurdianName ?? ''}>{row.GurdianName || '-'}</td>
                    <td className="px-2.5 py-1.5">
                      {row.Bed ? (
                        <span className="rounded-lg bg-violet-100 px-2 py-0.5 font-mono text-[11px] font-black text-violet-700">{row.Bed}</span>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 text-center">
                      <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-2.5 py-0.5 text-[10px] font-black text-white shadow-md shadow-emerald-500/25">
                        <span className="h-1 w-1 rounded-full bg-white" />
                        {row.Status ?? 'Active'}
                      </span>
                    </td>
                    <td className="max-w-[90px] truncate px-2.5 py-1.5 font-semibold text-slate-500">{String(row.CompanyId ?? '-')}</td>
                    <td className="max-w-[130px] truncate px-2.5 py-1.5 font-semibold text-slate-500" title={String(row.DepartmentName ?? row.BedDepartment ?? '')}>{row.DepartmentName ?? row.BedDepartment ?? '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* pagination */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-gradient-to-r from-amber-50/60 via-white to-orange-50/60 px-4 py-2.5">
          <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
            Page <strong className="font-black text-slate-900">{page}</strong> of{' '}
            <strong className="font-black text-slate-900">{totalPages}</strong> · {filtered.length} shown
            {total > 0 && <> of <strong className="font-black text-slate-900">{total.toLocaleString('en-IN')}</strong></>}
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => load(page - 1)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-1.5 text-[11px] font-black text-slate-600 shadow-sm transition-all hover:border-amber-300 hover:text-amber-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => load(page + 1)}
              className="rounded-xl bg-slate-900 px-4 py-1.5 text-[11px] font-black text-white shadow-md transition-all hover:bg-gradient-to-r hover:from-amber-500 hover:to-orange-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* IPD other-charges popup. `View` opens the exact same popup with every
          mutating control removed. */}
      {chargeRow?.AdmitionId && (
        <AdmissionChargesDialog
          admissionId={chargeRow.AdmitionId}
          readOnly={chargeReadOnly}
          onClose={() => setChargeRow(null)}
        />
      )}
    </div>
  )
}
