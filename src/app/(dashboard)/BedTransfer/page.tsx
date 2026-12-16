'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BedDouble,
  CalendarDays,
  Check,
  DoorOpen,
  Eye,
  Filter,
  Loader2,
  MapPin,
  MessageCircle,
  PencilLine,
  Phone,
  RotateCcw,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react'
import { todayLocal } from '@/lib/package-window'
import BedTransferDetail from '@/components/bed-transfer/bed-transfer-detail'

/**
 * `/BedTransfer` - the IPD patient list you pick a bed transfer from.
 *
 * Port of the legacy `src/components/indoor/BedTransferList.jsx`, which drove
 * `GET /admission` and `GET /admission/search` against the `admition` table.
 * Row actions open the shared `BedTransferDetail` in a popup; the
 * `/Bed-Transfer/[id]/view|edit` route renders the same component for
 * deep links (legacy detail screen).
 *
 * The legacy search block had three radios - By Name, By Phone, By Reg No - and
 * then ignored all three, sending every query to the same free-text endpoint.
 * Here the radio picks the field, so the label above the box is true.
 *
 * The legacy date filter held two `YYYY-MM-DD` values in state and rendered an
 * empty `<div class="input-group">` for them, so it was never reachable. The
 * range is wired up here and is remembered across navigation and reloads - see
 * the filter persistence note below.
 */

/* ------------------------------------------------------------------ types -- */

type AdmRow = {
  AdmitionId: string
  AdmitionNo?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  RegistrationDate?: string | null
  Bed?: string | null
  DepartmentName?: string | null
  Status?: string | null
  Add1?: string | null
  Age?: number | null
  Sex?: string | null
}

type SearchField = 'name' | 'phone' | 'reg'

type StatusCount = { Status: string; count: number }

type FreeBed = {
  BedId: number
  Bed: string
  DepartmentId?: number | null
  DepartmentName?: string | null
  BedCh?: number | null
  TotalCh?: number | null
  /** Open transfer rows still pointing at this bed, despite `Vacant = 'Y'`. */
  OpenHolds?: number | null
}

const inputCls =
  'h-10 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 text-xs font-semibold text-slate-800 shadow-sm outline-none transition-all placeholder:font-normal placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100'
const filterLabel = 'mb-1.5 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400'

const fmtDate = (v: unknown) => (v ? String(v).slice(0, 10) : '-')

const sexLabel = (s: string | null | undefined) =>
  s === 'M' ? 'Male' : s === 'F' ? 'Female' : s === 'O' ? 'Other' : s ?? ''

/** `admition.Status` is a one-letter code; `C` is the in-treatment state and
 *  `O` the discharged one. No dictionary exists in either codebase, so these
 *  are read off the codes and the raw value is kept in the tooltip. */
const isDischarged = (s: string | null | undefined) =>
  String(s ?? '').trim().toUpperCase() === 'O'

/** The only values `admition.Status` holds, so the filter always offers both
 *  even before the breakdown has loaded. */
const STATUS_CODES = ['C', 'O']

/** Sentinel for "no status set". It has to differ from the empty string, which
 *  means "All", or the two options share a key and both light up as selected. */
const NULL_STATUS = 'null'

/** Avatar tones picked by a hash of the admission id, so a patient keeps the
 *  same colour on every page and in every session. Discharged rows are left
 *  grey on purpose - the colour should never compete with the status. */
const AVATAR_TONES = [
  'from-amber-400 to-orange-500 ring-orange-400/30',
  'from-rose-400 to-pink-500 ring-rose-400/30',
  'from-violet-400 to-purple-500 ring-violet-400/30',
  'from-sky-400 to-blue-500 ring-sky-400/30',
  'from-emerald-400 to-teal-500 ring-emerald-400/30',
  'from-indigo-400 to-violet-500 ring-indigo-400/30',
  'from-fuchsia-400 to-pink-500 ring-fuchsia-400/30',
  'from-teal-400 to-cyan-500 ring-teal-400/30',
]

function toneFor(id: string): string {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return AVATAR_TONES[Math.abs(h) % AVATAR_TONES.length]
}

const statusLabel = (code: string) => {
  const c = String(code ?? '').trim().toUpperCase()
  if (c === 'O') return 'Discharged'
  if (c === 'C') return 'In Treatment'
  return c || 'Unknown'
}

function initialsOf(name: string | null | undefined) {
  const clean = String(name || '').trim()
  if (!clean) return '?'
  const parts = clean.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const fmtDay = (v: string) => {
  const d = String(v ?? '').trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return v || '-'
  const [y, m, dd] = d.split('-')
  return `${dd} ${MONTHS[Number(m) - 1] ?? m} ${y}`
}

async function readJson(res: Response) {
  const j = await res.json().catch(() => null)
  if (!res.ok || !j?.success) throw new Error(j?.message || `Request failed (${res.status})`)
  return j
}

/* ---------------- filter persistence ---------------- */

/**
 * `localStorage` key for the list filter.
 *
 * The filter survives navigation and reloads, and is only dropped by the Reset
 * button. That is the point of it: a nurse narrowing the register by a date
 * range, opening a patient, and coming back should not silently be looking at
 * the whole of today again.
 */
const FILTER_KEY = 'bedtransfer:list-filter'

type ListFilter = {
  field: SearchField
  search: string
  fromDate: string
  toDate: string
  /** Empty means every status. */
  status: string
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const FIELDS: SearchField[] = ['name', 'phone', 'reg']

/** The register opens on today rather than every admission ever recorded. */
const defaultFilter = (): ListFilter => ({
  field: 'name',
  search: '',
  fromDate: todayLocal(),
  toDate: todayLocal(),
  status: '',
})

/**
 * The filter the user last applied, or null on a first visit.
 *
 * Values are validated rather than trusted: this is untyped input from storage
 * that any other script on the origin - or an older build of this page - may
 * have written, and a malformed `YYYY-MM-DD` would be forwarded straight to the
 * API. A bad field falls back to its default instead of poisoning the query.
 */
function readStoredFilter(): ListFilter | null {
  if (typeof window === 'undefined') return null
  let parsed: unknown
  try {
    const raw = window.localStorage.getItem(FILTER_KEY)
    if (!raw) return null
    parsed = JSON.parse(raw)
  } catch {
    // Unavailable (private mode, blocked cookies) or corrupt JSON.
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const p = parsed as Partial<ListFilter>
  const d = defaultFilter()
  let fromDate = typeof p.fromDate === 'string' && ISO_DAY.test(p.fromDate) ? p.fromDate : d.fromDate
  let toDate = typeof p.toDate === 'string' && ISO_DAY.test(p.toDate) ? p.toDate : d.toDate
  // `YYYY-MM-DD` sorts lexically, so a stored range that ended up inverted can
  // be repaired here; left alone it would swap the `min`/`max` on the two date
  // inputs and make both of them unpickable.
  if (fromDate > toDate) [fromDate, toDate] = [toDate, fromDate]
  return {
    field: FIELDS.includes(p.field as SearchField) ? (p.field as SearchField) : d.field,
    search: typeof p.search === 'string' ? p.search : '',
    fromDate,
    toDate,
    // Capped to the one-letter code the column actually holds, so a stale or
    // hand-edited value cannot become an arbitrary filter string.
    status:
      typeof p.status === 'string' && /^[A-Za-z0-9_-]{0,8}$/.test(p.status) ? p.status : d.status,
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

function clearStoredFilter() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(FILTER_KEY)
  } catch {
    // Nothing to do; Reset still resets the on-screen state.
  }
}

export default function BedTransferListPage() {
  const router = useRouter()

  const [rows, setRows] = useState<AdmRow[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [statuses, setStatuses] = useState<StatusCount[]>([])

  // The single filter object drives both the query and the persisted copy.
  const [filter, setFilter] = useState<ListFilter>(() => defaultFilter())
  const [ready, setReady] = useState(false)

  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  /* Bed Status popup */
  const [bedsOpen, setBedsOpen] = useState(false)
  const [freeBeds, setFreeBeds] = useState<FreeBed[]>([])
  const [bedsLoading, setBedsLoading] = useState(false)
  const [bedQuery, setBedQuery] = useState('')
  const [bedDept, setBedDept] = useState('all')

  const flash = useCallback((tone: 'ok' | 'bad', text: string) => {
    setNotice({ tone, text })
    window.setTimeout(() => setNotice(null), 4500)
  }, [])

  const load = useCallback(
    async (targetPage: number, f: ListFilter) => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ page: String(targetPage), limit: '20' })
        const q = f.search.trim()
        // The radio decides which field the box searches, instead of all three
        // quietly hitting one free-text endpoint.
        if (q) params.set(f.field === 'name' ? 'name' : f.field === 'phone' ? 'phone' : 'search', q)
        if (f.fromDate) params.set('fromDate', f.fromDate)
        if (f.toDate) params.set('toDate', f.toDate)
        if (f.status) params.set('status', f.status)
        const j = await readJson(await fetch(`/api/admissions?${params.toString()}`))
        setRows(j.data ?? [])
        setTotal(Number(j.pagination?.total ?? 0))
        setTotalPages(Number(j.pagination?.totalPages ?? 0))
        setPage(Number(j.pagination?.page ?? targetPage))
        // The breakdown always covers every status for the current search and
        // date range, so the option list stays complete while one is selected.
        setStatuses(Array.isArray(j.statuses) ? j.statuses : [])
      } catch (e) {
        setRows([])
        setTotal(0)
        setTotalPages(0)
        flash('bad', (e as Error).message)
      } finally {
        setLoading(false)
      }
    },
    [flash]
  )

  /* First visit: restore the stored filter, or fall back to today.
     Deferred by a tick because reading storage and seeding state in the effect
     body would cascade a render before anything had been fetched. */
  useEffect(() => {
    const t = setTimeout(() => {
      const restored = readStoredFilter() ?? defaultFilter()
      // Deep link (parity with legacy row navigation into the detail screen):
      // `?admissionId=<id>` presets the register to that admission, e.g. from
      // PatientWiseDueDetails or a bookmarked URL.
      let next = restored
      try {
        const deepId = new URLSearchParams(window.location.search).get('admissionId')?.trim()
        if (deepId) next = { ...restored, field: 'reg', search: deepId }
      } catch {
        // Non-browser or malformed query: list still loads normally.
      }
      setFilter(next)
      setReady(true)
      void load(1, next)
    }, 0)
    return () => clearTimeout(t)
    // Initial load only; Search, Reset and the pager re-run `load` explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* Persist after the first render, so restoring does not immediately overwrite
     the stored copy with the empty seed state. */
  useEffect(() => {
    if (ready) writeStoredFilter(filter)
  }, [filter, ready])

  const apply = (patch: Partial<ListFilter>) => {
    const next = { ...filter, ...patch }
    setFilter(next)
    void load(1, next)
  }

  const resetFilter = () => {
    // The only path that forgets the filter.
    clearStoredFilter()
    const d = defaultFilter()
    setFilter(d)
    void load(1, d)
  }

  const open = (row: AdmRow, mode: 'view' | 'edit') => {
    // View / edit open as a popup over the register (legacy navigated to
    // `/Bed-Transfer/[id]/[mode]`, which still works as a deep link).
    setPopup({ admissionId: row.AdmitionId, mode })
  }

  /* View / edit popup. Escape dismisses and the page behind must not scroll. */
  const [popup, setPopup] = useState<{ admissionId: string; mode: 'view' | 'edit' } | null>(null)
  useEffect(() => {
    if (!popup) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopup(null)
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [popup])

  const closePopup = useCallback(() => {
    // A transfer may have moved the patient, so the register reloads behind
    // the popup as it closes.
    setPopup(null)
    void load(page, filter)
  }, [load, page, filter])

  /* Status options, including the ones with no rows in the current range. */
  const statusOptions = useMemo(() => {
    const counts = new Map<string, number>()
    let unmatched = 0
    for (const s of statuses) {
      const code = String(s.Status ?? '').trim().toUpperCase()
      const n = Number(s.count) || 0
      if (!code) {
        unmatched += n
        continue
      }
      counts.set(code, (counts.get(code) ?? 0) + n)
    }

    // "All" is the total ignoring the status filter, which is exactly the sum
    // of the breakdown - not `total`, which already has the filter applied.
    const options = [{ code: '', label: 'All', count: statuses.reduce((n, s) => n + (Number(s.count) || 0), 0) }]

    const rank = (code: string) => (code === 'C' ? 0 : code === 'O' ? 1 : 2)
    for (const code of [...counts.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))) {
      options.push({ code, label: statusLabel(code), count: counts.get(code) ?? 0 })
    }
    // The column only ever holds C and O, so the in-treatment and discharged
    // options are always offered even before the first response lands.
    for (const code of STATUS_CODES) {
      if (!options.some((o) => o.code === code)) {
        options.push({ code, label: statusLabel(code), count: 0 })
      }
    }
    if (unmatched > 0) options.push({ code: NULL_STATUS, label: 'No status', count: unmatched })
    return options
  }, [statuses])

  /** Opens the popup and pulls the free beds on demand rather than on mount. */
  const openBeds = useCallback(async () => {
    setBedsOpen(true)
    if (freeBeds.length > 0) return
    setBedsLoading(true)
    try {
      const j = await readJson(await fetch('/api/admition-beds/vacant?scope=all'))
      setFreeBeds(j.beds ?? [])
    } catch (e) {
      flash('bad', (e as Error).message)
    } finally {
      setBedsLoading(false)
    }
  }, [freeBeds.length, flash])

  /**
   * The popup is a read-only board, not a transfer entry point.
   *
   * It deliberately does not act on a bed: the popup is not scoped to a
   * patient, so acting on one would mean guessing which patient was meant and
   * could move the wrong person into a bed. Transferring is done from a row's
   * edit action, where the patient is explicit.
   */
  const sendWhatsApp = useCallback(
    async (row: AdmRow) => {
      let phone = String(row.PhoneNo ?? '').replace(/\D/g, '')
      if (!phone) {
        flash('bad', `${row.PatientName ?? 'This patient'} has no phone number on file.`)
        return
      }
      if (phone.length === 10) phone = `91${phone}`

      setBusyId(row.AdmitionId)
      try {
        await readJson(
          await fetch('/api/whatsapp-settings/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contactNo: phone,
              messageType: 'template',
              templateName: 'bed_allocation',
              templateComponents: [
                {
                  type: 'body',
                  parameters: [
                    { type: 'text', text: row.PatientName || 'Patient' },
                    { type: 'text', text: row.DepartmentName || 'General Ward' },
                    { type: 'text', text: row.Bed || 'N/A' },
                  ],
                },
              ],
              recipientRole: 'patient',
              recipientName: row.PatientName || 'Patient',
            }),
          })
        )
        flash('ok', `Bed allocation sent to ${row.PatientName ?? 'the patient'}.`)
      } catch (e) {
        flash('bad', `WhatsApp failed: ${(e as Error).message}`)
      } finally {
        setBusyId(null)
      }
    },
    [flash]
  )

  const canPrev = page > 1 && !loading
  const canNext = page < totalPages && total > 0 && !loading

  /* Free beds, narrowed by the popup's own search and department chips. */
  const shownBeds = freeBeds.filter((b) => {
    if (bedDept !== 'all' && String(b.DepartmentId ?? '') !== bedDept) return false
    const q = bedQuery.trim().toLowerCase()
    if (!q) return true
    return (
      String(b.Bed ?? '').toLowerCase().includes(q) ||
      String(b.DepartmentName ?? '').toLowerCase().includes(q)
    )
  })
  const bedDepts = Array.from(
    freeBeds.reduce((m, b) => {
      if (b.DepartmentId != null) m.set(String(b.DepartmentId), b.DepartmentName ?? 'Unassigned')
      return m
    }, new Map<string, string>())
  ).sort((a, b) => a[1].localeCompare(b[1]))

  /** Beds the grid calls free but that a transfer row still says are held. */
  const contested = shownBeds.filter((b) => Number(b.OpenHolds ?? 0) > 0)

  return (
    <div
      className="flex h-[calc(100vh-32px)] flex-col gap-3 lg:h-[calc(100vh-112px)]"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}
    >
      {/* Hero */}
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#0d0803] px-5 py-4 text-white shadow-xl shadow-amber-950/30 sm:px-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.4)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="orb left-[4%] top-[-110%] h-[15rem] w-[15rem] bg-amber-500/30" />
          <div className="orb right-[10%] top-[-70%] h-[11rem] w-[11rem] bg-orange-600/25" style={{ animationDelay: '-4s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center gap-4">
          <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-lg shadow-amber-500/40">
            <BedDouble className="h-7 w-7" />
            <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#0d0803] bg-emerald-400" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.2em] text-amber-300/80">
              <Sparkles className="h-3 w-3" /> IPD
            </p>
            <h1 className="mt-0.5 text-xl font-black tracking-tight">
              Bed{' '}
              <span className="bg-gradient-to-r from-amber-300 to-orange-300 bg-clip-text text-transparent">
                Transfer
              </span>
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-amber-100/80">
              <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 font-black tabular-nums ring-1 ring-white/10">
                {rows.length} of {total.toLocaleString('en-IN')} shown
              </span>
              <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 ring-1 ring-white/10">
                {fmtDay(filter.fromDate)} &ndash; {fmtDay(filter.toDate)}
              </span>
              {filter.search && (
                <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 font-black text-amber-100 ring-1 ring-amber-300/30">
                  “{filter.search}”
                </span>
              )}
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={openBeds}
              className="inline-flex h-9 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 px-4 text-[11px] font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.97]"
            >
              <DoorOpen className="h-3.5 w-3.5" /> Available Beds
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

      {/* ── Related links (parity map: legacy sidebar + bed-master board) ── */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-3xl border border-amber-100 bg-amber-50/60 px-4 py-2 text-[11px] font-bold text-slate-600">
        <span className="font-black uppercase tracking-[0.12em] text-amber-600/80">Related:</span>
        <a href="/BedMaster" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Bed Master</a>
        <a href="/bed-status" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Bed Status</a>
        <a href="/PatientRegistrationList" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Admission List</a>
        <a href="/discharge" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Discharge</a>
        <a href="/PatientWiseDueDetails" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Patient Due Details</a>
        <span className="ml-auto hidden font-mono font-semibold text-slate-400 md:inline">deep link: ?admissionId=…</span>
      </div>

      {notice && (
        <div
          className={`rise-in flex shrink-0 items-center gap-2 rounded-2xl px-4 py-2.5 text-[11px] font-black ${
            notice.tone === 'ok'
              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
              : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
          }`}
        >
          {notice.tone === 'ok' ? <Check className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          {notice.text}
        </div>
      )}

      {/* Filter */}
      <div className="shrink-0 rounded-3xl border border-white bg-white p-4 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)] sm:p-5">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="min-w-[220px] flex-1">
            <label className={filterLabel}>Search</label>
            <div className="relative">
              {filter.field === 'phone' ? (
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              ) : filter.field === 'reg' ? (
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              ) : (
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              )}
              <input
                className={`${inputCls} pl-10 ${filter.field === 'phone' ? 'font-mono tabular-nums' : ''}`}
                value={filter.search}
                onChange={(e) => setFilter((f) => ({ ...f, search: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') apply({ search: filter.search })
                }}
                placeholder={
                  filter.field === 'name'
                    ? 'Patient name'
                    : filter.field === 'phone'
                      ? 'Phone number'
                      : 'Admission / registration no'
                }
              />
            </div>
          </div>

          <div className="min-w-[150px] flex-1">
            <label className={filterLabel}>From Date</label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="date"
                className={`${inputCls} pl-10 tabular-nums`}
                value={filter.fromDate}
                max={filter.toDate || undefined}
                onChange={(e) => apply({ fromDate: e.target.value })}
              />
            </div>
          </div>
          <div className="min-w-[150px] flex-1">
            <label className={filterLabel}>To Date</label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="date"
                className={`${inputCls} pl-10 tabular-nums`}
                value={filter.toDate}
                min={filter.fromDate || undefined}
                onChange={(e) => apply({ toDate: e.target.value })}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => apply({ search: filter.search })}
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 text-[11px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <Search className="h-3.5 w-3.5" /> Search
          </button>
          <button
            type="button"
            onClick={resetFilter}
            title="Clear the saved filter and show today"
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-5 text-[11px] font-black text-slate-500 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.97]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>

        {/* Segmented control instead of radios, so the active field is obvious. */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <Filter className="h-3 w-3 text-slate-300" />
          {(
            [
              ['name', 'By Name'],
              ['phone', 'By Phone'],
              ['reg', 'By Reg No'],
            ] as [SearchField, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => apply({ field: value, search: '' })}
              className={`rounded-xl px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.1em] transition-all ${
                filter.field === value
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30'
                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
          {/* Status axis, beside the field axis. Every status the column can
              hold is always listed - a status with no match in the current date
              range shows 0 rather than disappearing, so the full set of choices
              stays visible and the counts can be trusted. */}
          <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />
          <span className="text-[10px] font-black uppercase tracking-[0.1em] text-slate-400">
            Status
          </span>
          {statusOptions.map((o) => (
            <button
              key={o.code}
              type="button"
              title={o.code ? `Status code ${o.code}` : 'Rows with no status set'}
              onClick={() => apply({ status: o.code })}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.1em] transition-all ${
                filter.status === o.code
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30'
                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
              }`}
            >
              {o.label}
              <span
                className={`rounded-md px-1 py-px text-[9px] font-black tabular-nums ${
                  filter.status === o.code ? 'bg-white/25 text-white' : 'bg-white text-slate-400'
                }`}
              >
                {o.count}
              </span>
            </button>
          ))}
          <span className="ml-auto text-[10px] font-bold text-slate-400">
            Filter is kept until you press Reset
          </span>
        </div>
      </div>

      {/* Table */}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-28px_rgba(15,23,42,0.3)]">
        <div className="scroll-warm min-h-0 flex-1 overflow-auto">
          <table className="w-full min-w-[1000px] border-collapse text-xs">
            <thead className="sticky top-0 z-10">
              <tr className="bg-gradient-to-r from-amber-950 via-orange-900 to-amber-950 text-left text-[10px] font-black uppercase tracking-[0.12em] text-white shadow-[0_2px_0_0_rgba(251,191,36,0.55)]">
                <th className="border-l-[3px] border-l-transparent px-3 py-3">Actions</th>
                <th className="px-3 py-3">Patient</th>
                <th className="px-3 py-3">Registration No</th>
                <th className="px-3 py-3">Admission Date</th>
                <th className="px-3 py-3">Phone No</th>
                <th className="px-3 py-3">Bed</th>
                <th className="px-3 py-3">Department</th>
                <th className="px-3 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-3 py-14 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-500" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-14 text-center">
                    <p className="text-slate-400">No admissions found for this filter.</p>
                    <button
                      type="button"
                      onClick={resetFilter}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-[10px] font-black text-slate-500 transition-all hover:bg-slate-200"
                    >
                      <RotateCcw className="h-3 w-3" /> Clear the filter
                    </button>
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const busy = busyId === row.AdmitionId
                  const out = isDischarged(row.Status)
                  return (
                    /* A 3px rail on the leading edge encodes the status, which
                       keeps the colour free to be decorative in the cells, and
                       zebra banding carries the eye across 8 columns. */
                    <tr
                      key={row.AdmitionId}
                      className={`group border-b border-slate-100 transition-colors last:border-0 ${
                        out ? 'border-l-[3px] border-l-slate-300' : 'border-l-[3px] border-l-emerald-400'
                      } odd:bg-white even:bg-slate-50/70 hover:bg-gradient-to-r hover:from-amber-50 hover:to-white`}
                    >
                      <td className="whitespace-nowrap px-2.5 py-1.5">
                        <span className="inline-flex gap-1">
                          <button
                            type="button"
                            title="View transfer history"
                            onClick={() => open(row, 'view')}
                            className="rounded-lg p-1.5 text-cyan-500 transition-all hover:bg-cyan-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Transfer bed"
                            onClick={() => open(row, 'edit')}
                            className="rounded-lg p-1.5 text-violet-500 transition-all hover:bg-violet-50"
                          >
                            <PencilLine className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Send bed allocation on WhatsApp"
                            disabled={busy}
                            onClick={() => sendWhatsApp(row)}
                            className="rounded-lg p-1.5 text-emerald-600 transition-all hover:bg-emerald-50 disabled:opacity-40"
                          >
                            {busy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <MessageCircle className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <span className="flex items-center gap-2">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-[10px] font-black text-white shadow-sm ring-1 ${
                              out ? 'from-slate-300 to-slate-400 text-slate-600 ring-slate-200' : toneFor(row.AdmitionId)
                            }`}
                          >
                            {initialsOf(row.PatientName)}
                          </span>
                          <span className="min-w-0">
                            <span
                              className={`block truncate font-bold ${
                                out ? 'text-slate-500' : 'text-slate-800'
                              }`}
                            >
                              {row.PatientName ?? '-'}
                            </span>
                            <span className="block text-[10px] font-semibold text-slate-400">
                              {row.Age ?? '-'}
                              {row.Age ? 'yrs' : ''} {sexLabel(row.Sex)}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <span className="rounded-lg bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-black tabular-nums text-indigo-700 ring-1 ring-inset ring-indigo-100">
                          {row.AdmitionNo ?? '-'}
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2 py-0.5 font-semibold tabular-nums text-slate-600 ring-1 ring-inset ring-slate-100">
                          <CalendarDays className="h-3 w-3 shrink-0 text-amber-400" />
                          {fmtDate(row.RegistrationDate)}
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5">
                        {row.PhoneNo ? (
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold tabular-nums text-teal-700">
                            <Phone className="h-3 w-3 shrink-0 text-teal-400" />
                            {row.PhoneNo}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5">
                        {row.Bed ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-mono text-[11px] font-black ${
                              out
                                ? 'bg-slate-100 text-slate-400 ring-1 ring-inset ring-slate-200'
                                : 'bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-sm shadow-violet-500/30'
                            }`}
                          >
                            <BedDouble className="h-3 w-3" />
                            {row.Bed}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td
                        className="max-w-[150px] truncate px-2.5 py-1.5"
                        title={row.DepartmentName ?? ''}
                      >
                        {row.DepartmentName ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 ring-1 ring-inset ring-sky-100">
                            <MapPin className="h-3 w-3 shrink-0 text-sky-400" />
                            <span className="truncate">{row.DepartmentName}</span>
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-center">
                        <span
                          title={`admition.Status = "${row.Status ?? ''}"`}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black ring-1 ${
                            out
                              ? 'bg-slate-200 text-slate-600 ring-slate-300'
                              : 'bg-gradient-to-r from-emerald-400 to-teal-500 text-white shadow-sm shadow-emerald-500/30 ring-emerald-400/40'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              out ? 'bg-slate-500' : 'bg-white'
                            }`}
                          />
                          {out ? 'Discharged' : 'In Treatment'}
                        </span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3">
          <span className="text-[11px] font-bold text-slate-500">
            {loading && !ready ? 'Loading…' : `Page ${page} of ${totalPages || 1}`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => load(page - 1, filter)}
              disabled={!canPrev}
              className="inline-flex h-8 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 text-[11px] font-black text-slate-600 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Previous
            </button>
            <button
              type="button"
              onClick={() => load(page + 1, filter)}
              disabled={!canNext}
              className="inline-flex h-8 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 text-[11px] font-black text-slate-600 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Bed Status popup: free beds only */}
      {bedsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBedsOpen(false)
          }}
        >
          <div className="rise-in flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            {/* header */}
            <div className="relative shrink-0 overflow-hidden bg-[#0d0803] px-5 py-4 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.4)_1px,transparent_1px)] [background-size:30px_30px] [mask-image:radial-gradient(ellipse_80%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
                <div className="orb left-[6%] top-[-120%] h-[12rem] w-[12rem] bg-emerald-500/25" />
                <div className="orb right-[8%] top-[-80%] h-[10rem] w-[10rem] bg-teal-600/20" />
              </div>
              <div className="relative flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-lg shadow-emerald-500/40">
                  <DoorOpen className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-black tracking-tight">Available Beds</h2>
                  <p className="mt-0.5 text-[10px] font-semibold text-amber-100/80">
                    Beds marked available in Bed Master ·{' '}
                    <span className="tabular-nums">
                      {bedsLoading ? '…' : `${shownBeds.length} of ${freeBeds.length}`}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBedsOpen(false)}
                  title="Close"
                  className="ml-auto rounded-xl p-1.5 text-white/70 transition-all hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* search + department chips */}
            <div className="shrink-0 space-y-2.5 border-b border-slate-100 px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  className={inputCls}
                  value={bedQuery}
                  onChange={(e) => setBedQuery(e.target.value)}
                  placeholder="Search a bed or a department…"
                />
              </div>
              <div className="scroll-warm flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setBedDept('all')}
                  className={`rounded-xl px-2.5 py-1 text-[10px] font-black transition-all ${
                    bedDept === 'all'
                      ? 'bg-slate-800 text-white'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                >
                  All ({freeBeds.length})
                </button>
                {bedDepts.map(([id, name]) => {
                  const n = freeBeds.filter((b) => String(b.DepartmentId) === id).length
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setBedDept(id)}
                      className={`rounded-xl px-2.5 py-1 text-[10px] font-black transition-all ${
                        bedDept === id
                          ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                      }`}
                    >
                      {name} ({n})
                    </button>
                  )
                })}
              </div>
            </div>

            {/* beds */}
            <div className="scroll-warm min-h-0 flex-1 overflow-auto bg-slate-50/60 px-5 py-4">
              {bedsLoading ? (
                <div className="flex h-32 items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
                </div>
              ) : shownBeds.length === 0 ? (
                <div className="flex h-32 flex-col items-center justify-center gap-1.5 text-center">
                  <DoorOpen className="h-6 w-6 text-slate-300" />
                  <p className="text-[11px] font-bold text-slate-400">
                    {freeBeds.length === 0
                      ? 'No beds are marked available in Bed Master.'
                      : 'No bed matches this search.'}
                  </p>
                </div>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {shownBeds.map((b) => (
                    <div
                      key={b.BedId}
                      className="flex flex-col gap-1.5 rounded-2xl border border-emerald-100 bg-white p-3 shadow-sm"
                    >
                      <span className="flex items-center gap-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-md shadow-emerald-500/30">
                          <BedDouble className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-mono text-xs font-black text-slate-800">
                            {b.Bed}
                          </span>
                          <span className="block truncate text-[10px] font-bold text-slate-400">
                            {b.DepartmentName ?? 'Unassigned'}
                          </span>
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-200">
                          Available
                        </span>
                        {b.BedCh != null && Number(b.BedCh) > 0 && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 font-mono text-[9px] font-black tabular-nums text-amber-700 ring-1 ring-amber-200">
                            {Number(b.BedCh).toLocaleString('en-IN')} / day
                          </span>
                        )}
                        {Number(b.OpenHolds ?? 0) > 0 && (
                          <span
                            title="Bed Master marks this bed available, but an open transfer row still records a patient in it. Verify before moving anyone in."
                            className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[9px] font-black text-rose-600 ring-1 ring-rose-200"
                          >
                            <AlertTriangle className="h-2.5 w-2.5" /> Check first
                          </span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-100 px-5 py-3">
              <p className="flex flex-wrap items-center gap-2 text-[10px] font-bold text-slate-400">
                Read-only view. To move a patient, use the edit action on their row.
                {contested.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-rose-500">
                    <AlertTriangle className="h-3 w-3" />
                    {contested.length} bed{contested.length === 1 ? '' : 's'} flagged &ldquo;check
                    first&rdquo;
                  </span>
                )}
              </p>
              <button
                type="button"
                onClick={() => setBedsOpen(false)}
                className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 text-[11px] font-black text-slate-600 transition-all hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" /> Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── View / edit popup ── */}
      {popup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-4"
          onClick={closePopup}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Bed transfer"
            className="rise-in flex h-[96vh] w-[97vw] max-w-[1680px] flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-amber-300 via-orange-400 to-rose-400 p-1 shadow-2xl shadow-orange-950/40"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[20px] bg-white">
            <div
              className={`relative shrink-0 overflow-hidden px-4 py-3 text-white ${
                popup.mode === 'view'
                  ? 'bg-gradient-to-r from-sky-600 via-blue-700 to-indigo-900'
                  : 'bg-gradient-to-r from-amber-500 via-orange-600 to-rose-700'
              }`}
            >
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.4)_1px,transparent_1px)] [background-size:30px_30px] [mask-image:radial-gradient(ellipse_80%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
                <div className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/20 blur-2xl" />
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/60 to-transparent" />
              </div>
              <div className="relative flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white shadow-lg ring-1 ring-white/30 backdrop-blur">
                  <BedDouble className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-[15px] font-black tracking-tight">
                    Bed Transfer{' '}
                    <span className="font-mono text-[12px] font-black text-white/90">
                      {popup.admissionId}
                    </span>
                  </h2>
                  <p className="truncate text-[10.5px] font-semibold text-white/75">
                    {popup.mode === 'view'
                      ? 'Read-only transfer record and history'
                      : 'Move the patient to a free bed, or correct history rows'}
                  </p>
                </div>
                <span className="ml-auto shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-white ring-1 ring-white/30 backdrop-blur">
                  {popup.mode === 'view' ? 'View' : 'Edit'}
                </span>
                <button
                  type="button"
                  onClick={closePopup}
                  title="Close"
                  className="shrink-0 rounded-xl bg-white/10 p-1.5 text-white transition-all hover:bg-white/25"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="scroll-warm min-h-0 flex-1 overflow-y-auto bg-slate-50/60 p-3 sm:p-4">
              <BedTransferDetail
                key={`${popup.admissionId}-${popup.mode}`}
                admissionId={popup.admissionId}
                mode={popup.mode}
                onModeChange={(m) => setPopup((p) => (p ? { ...p, mode: m } : p))}
                onClose={closePopup}
              />
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
