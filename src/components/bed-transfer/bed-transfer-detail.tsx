'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  BedDouble,
  Cake,
  CalendarDays,
  Check,
  Clock,
  DoorOpen,
  Hash,
  Info,
  Layers,
  Loader2,
  MapPin,
  Mars,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { nowTimeText } from '@/lib/bed-transfer'
import { todayLocal } from '@/lib/package-window'

/**
 * Bed transfer form + history, shared by the `/BedTransfer` popup and the
 * `/Bed-Transfer/[id]/[mode]` route page.
 *
 * Port of the legacy `src/components/indoor/BedTransfer.jsx`, which posted to
 * `admitionbed` through `POST /admitionbed` and `PUT /admitionbed/:AdmitionId`.
 * `mode` is `view` for a read-only record and `edit` for the form; the legacy
 * screen disabled the inputs and hid the action buttons the same way.
 *
 * The legacy component kept the whole transfer history in local state and had
 * the user press Save on each row, sending the entire array back. Here each
 * history row saves itself, so a failed row cannot overwrite a good neighbour.
 *
 * Read-only values are rendered as tiles rather than disabled inputs: a greyed
 * `<input>` reads as a broken form, and a discharged patient has no open bed, so
 * the "before transfer" block would otherwise be an empty box.
 *
 * The root is height-flexible (`h-full`) so it fills both the route page and
 * the popup dialog; the wrappers own the outer height.
 */

type Mode = 'view' | 'edit'

type HistoryRow = {
  SlNo: number
  BedId?: number | null
  DepartmentName?: string | null
  Bed?: string | null
  AdmissionDate?: string | null
  AdmissionTime?: string | null
  ReleaseDate?: string | null
  ReleaseTime?: string | null
  Rate?: number | null
  ToDayRate?: number | null
  Release?: string | null
  EntryBy?: string | null
}

type Patient = {
  AdmitionId: string
  AdmitionNo?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  Add1?: string | null
  Status?: string | null
  AdmitionDate?: string | null
  /** `admition`'s own pointer, which the transfer flow now keeps in step. */
  AdmissionBed?: string | null
  AdmissionDepartment?: string | null
}

type Dept = { DepartmentId: number; Department: string; VacantCount: number }
type Bed = { BedId: number; Bed: string; BedCh: number | null; OpenHolds?: number | null }

const inputCls =
  'h-10 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 text-xs font-semibold text-slate-800 shadow-sm outline-none transition-all placeholder:font-normal placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100 disabled:cursor-not-allowed disabled:opacity-70'
const label = 'mb-1.5 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400'
const cellInput =
  'h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold tabular-nums text-slate-700 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100 disabled:cursor-not-allowed disabled:border-transparent disabled:bg-slate-50 disabled:opacity-80'

const cardCls =
  'rounded-3xl border border-white bg-white shadow-[0_20px_60px_-28px_rgba(15,23,42,0.28)]'

/* ------------------------------------------------------------- formatting -- */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The first 10 characters of a date, as `YYYY-MM-DD`. */
const dayOf = (v: unknown): string | null => {
  const s = String(v ?? '').trim()
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null
}

/**
 * DB stores 12-hour text (`02:21 PM`) but `<input type="time">` needs 24-hour
 * `HH:MM` — without this the inputs render blank. Valid `HH:MM` passes through.
 */
const toTimeInput = (v: unknown): string => {
  const s = String(v ?? '').trim()
  if (/^\d{2}:\d{2}$/.test(s)) return s
  const m = s.match(/^(\d{1,2}):(\d{2})\s*([AP])\.?\s*M\.?$/i)
  if (!m) return ''
  let h = Number(m[1]) % 12
  if (m[3].toUpperCase() === 'P') h += 12
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

/** Back to the DB's 12-hour text convention (`02:21 PM`) for saves. */
const fromTimeInput = (v: unknown): string => {
  const s = String(v ?? '').trim()
  if (!/^\d{2}:\d{2}$/.test(s)) return s
  const h = Number(s.slice(0, 2))
  const ampm = h >= 12 ? 'PM' : 'AM'
  return `${String(h % 12 || 12).padStart(2, '0')}:${s.slice(3, 5)} ${ampm}`
}

/**
 * `23 Sep 2026`, built from the string parts rather than a `Date`.
 *
 * The column is a Postgres `date`, which arrives as UTC midnight. Running it
 * through `new Date()` and formatting with the local zone renders the previous
 * day for anyone west of UTC, so the parts are read directly instead.
 */
const fmtDay = (v: unknown): string => {
  const d = dayOf(v)
  if (!d) return '-'
  const [y, m, dd] = d.split('-')
  return `${dd} ${MONTHS[Number(m) - 1] ?? m} ${y}`
}

/** Whole days between two date-only values, anchored at UTC. */
const nightsBetween = (from: unknown, to: unknown): number | null => {
  const a = dayOf(from)
  const b = dayOf(to)
  if (!a || !b) return null
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)
  return Math.round(ms / 86_400_000)
}

/**
 * `02:21 PM`, in one style for both column shapes.
 *
 * `AdmitionTime` / `ReleaseTime` are free text that the legacy wrote as
 * `02:21 PM`, but older rows hold a Postgres timestamp, which serialises as ISO
 * and would otherwise print as a raw `2026-09-23T18:48` fragment. The time parts
 * are read from the string rather than a `Date` for the same reason as
 * `fmtDay`: no local-timezone shift.
 */
const fmtTime = (v: unknown): string => {
  const s = String(v ?? '').trim()
  if (!s) return '-'
  const iso = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/.exec(s)
  if (iso) {
    const h = Number(iso[2])
    return `${String(h % 12 || 12).padStart(2, '0')}:${iso[3]} ${h >= 12 ? 'PM' : 'AM'}`
  }
  // State holds 24-hour `HH:MM` for the time inputs; display stays 12-hour.
  const hm = /^(\d{2}):(\d{2})$/.exec(s)
  if (hm) {
    const h = Number(hm[1])
    return `${String(h % 12 || 12).padStart(2, '0')}:${hm[2]} ${h >= 12 ? 'PM' : 'AM'}`
  }
  return s
}

/**
 * `1,234.50`, or `-` when there is no rate.
 *
 * `Number(null)` is 0, so the null check has to come first: 9,589 of the rows
 * in this table have a null `Rate`, and printing those as a real `0` charge
 * would read as "this bed was free" rather than "never recorded".
 */
const money = (v: unknown): string => {
  if (v === null || v === undefined || String(v).trim() === '') return '-'
  const n = Number(v)
  return Number.isFinite(n) ? n.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '-'
}

const ageText = (p: Patient | null): string => {
  const n = p?.Age
  // `String(n)` also catches a blank age arriving as an empty string.
  if (n === null || n === undefined || String(n).trim() === '') return '-'
  const t = p?.AgeType
  const unit = t === 'M' || t === 'D' || t === 'Y' || t === 'H' ? t : t ?? ''
  return `${n} ${unit}`.trim()
}

const sexLabel = (s: string | null | undefined) =>
  s === 'M' ? 'Male' : s === 'F' ? 'Female' : s === 'O' ? 'Other' : s ?? '-'

/**
 * `admition.Status` is a one-letter code and the only two values in the live
 * table are `C` (10,979 rows) and `O` (656 rows); no status dictionary exists
 * anywhere in the frontend or backend, so these labels are read off the codes
 * rather than looked up. The raw code stays in the tooltip so a wrong reading
 * is obvious at a glance instead of silently misleading.
 */
const statusMeta = (code: string | null | undefined) => {
  const c = String(code ?? '').trim().toUpperCase()
  if (c === 'O')
    return {
      label: 'Discharged',
      title: `admition.Status = "${c || 'empty'}"`,
      chip: 'bg-rose-500/15 text-rose-200 ring-1 ring-rose-400/30',
      dot: 'bg-rose-400',
    }
  if (c === 'C' || c === '')
    return {
      label: 'In Treatment',
      title: `admition.Status = "${c || 'empty'}"`,
      chip: 'bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-300/30',
      dot: 'bg-emerald-300',
    }
  return {
    label: c,
    title: `admition.Status = "${c}"`,
    chip: 'bg-white/10 text-white/80 ring-1 ring-white/20',
    dot: 'bg-white/60',
  }
}

async function readJson(res: Response) {
  const j = await res.json().catch(() => null)
  if (!res.ok || !j?.success) throw new Error(j?.message || `Request failed (${res.status})`)
  return j
}

/** A read-only value tile. Used instead of a disabled `<input>`. */
function Tile({
  icon: Icon,
  label: text,
  value,
  mono,
}: {
  icon: typeof User
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="group rounded-2xl border border-slate-100 bg-gradient-to-b from-slate-50/80 to-white px-3.5 py-2.5 transition-all hover:border-amber-200 hover:shadow-md hover:shadow-amber-100/40">
      <span className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">
        <Icon className="h-3 w-3" />
        {text}
      </span>
      <span
        className={`mt-1 block truncate text-xs font-black text-slate-800 ${mono ? 'font-mono tabular-nums' : ''}`}
        title={value}
      >
        {value}
      </span>
    </div>
  )
}

export default function BedTransferDetail({
  admissionId,
  mode,
  onModeChange,
  onClose,
}: {
  /** `AdmitionId` (`000645/26-27`); the component loads everything itself. */
  admissionId: string
  /** `view` renders the read-only record, `edit` the transfer form. */
  mode: Mode
  onModeChange: (mode: Mode) => void
  /** Close action (popup dismiss or back to the register on the route page). */
  onClose: () => void
}) {
  const readOnly = mode === 'view'

  const [patient, setPatient] = useState<Patient | null>(null)
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [bedMismatch, setBedMismatch] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [departments, setDepartments] = useState<Dept[]>([])
  const [beds, setBeds] = useState<Bed[]>([])
  const [loadingBeds, setLoadingBeds] = useState(false)

  // The new-transfer form. Department drives the bed list.
  const [newDept, setNewDept] = useState('')
  const [newBed, setNewBed] = useState('')
  const [newRate, setNewRate] = useState('')
  const [newDate, setNewDate] = useState('')
  const [newTime, setNewTime] = useState('')
  const [newToDayRate, setNewToDayRate] = useState('')

  // Per-row edits, keyed by SlNo, so a row saves only itself.
  const [drafts, setDrafts] = useState<Record<number, Partial<HistoryRow>>>({})
  const [rowBusy, setRowBusy] = useState<number | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null)

  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)

  const flash = useCallback((tone: 'ok' | 'bad', text: string) => {
    setNotice({ tone, text })
    window.setTimeout(() => setNotice(null), 5000)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const j = await readJson(
        await fetch(`/api/admition-beds?admissionId=${encodeURIComponent(admissionId)}`)
      )
      setPatient(j.admission ?? null)
      // The API returns raw DB spellings (`AdmitionDate`/`AdmitionTime`);
      // normalize once so the inputs, timeline and row-save all see values.
      const rows = (Array.isArray(j.data) ? j.data : []) as Array<Record<string, unknown>>
      setHistory(
        rows.map((r) => ({
          ...r,
          AdmissionDate: (r.AdmitionDate ?? r.AdmissionDate ?? null) as string | null,
          AdmissionTime: toTimeInput(r.AdmitionTime ?? r.AdmissionTime ?? null),
          ReleaseTime: toTimeInput(r.ReleaseTime ?? null),
        })) as HistoryRow[]
      )
      setBedMismatch(Boolean(j.bedMismatch))
    } catch (e) {
      flash('bad', (e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [admissionId, flash])

  const loadDepartments = useCallback(async () => {
    try {
      const j = await readJson(await fetch('/api/admition-beds/vacant'))
      setDepartments(j.departments ?? [])
    } catch (e) {
      flash('bad', (e as Error).message)
    }
  }, [flash])

  /** Fetch the free beds in the chosen department. */
  const changeDept = useCallback(
    async (value: string) => {
      setNewDept(value)
      setNewBed('')
      setNewRate('')
      setNewToDayRate('')
      if (!value) {
        setBeds([])
        return
      }
      setLoadingBeds(true)
      try {
        const j = await readJson(await fetch(`/api/admition-beds/vacant?departmentId=${value}`))
        setBeds(j.beds ?? [])
      } catch (e) {
        setBeds([])
        flash('bad', (e as Error).message)
      } finally {
        setLoadingBeds(false)
      }
    },
    [flash]
  )

  useEffect(() => {
    const t = setTimeout(() => {
      setNewDate(todayLocal())
      setNewTime(toTimeInput(nowTimeText()))
      void load()
      void loadDepartments()
    }, 0)
    return () => clearTimeout(t)
  }, [load, loadDepartments])

  const setDraft = (slNo: number, patch: Partial<HistoryRow>) =>
    setDrafts((prev) => ({ ...prev, [slNo]: { ...prev[slNo], ...patch } }))

  const draftOf = (row: HistoryRow): HistoryRow => ({ ...row, ...(drafts[row.SlNo] ?? {}) })

  /**
   * The open row is the bed the patient is in right now.
   *
   * Scanned from the end because the API returns the history oldest-first: a
   * forward `find` would show the first bed the patient was ever given. BedId 0
   * is the legacy `--Select--` sentinel, so it never counts as an allocation.
   */
  const current =
    [...history].reverse().find((r) => r.Release === 'N' && Number(r.BedId ?? 0) > 0) ?? null

  // Newest first, for the timeline. Same ordering reason as `current`.
  const timeline = useMemo(() => [...history].reverse(), [history])

  const status = statusMeta(patient?.Status)
  const discharged = String(patient?.Status ?? '').trim().toUpperCase() === 'O'
  const bedName = current?.Bed ?? patient?.AdmissionBed ?? null
  const deptName = current?.DepartmentName ?? patient?.AdmissionDepartment ?? null
  const stayNights = current
    ? nightsBetween(current.AdmissionDate, todayLocal())
    : null

  /** The bed the picker is heading towards, for the from -> to preview. */
  const targetBed = beds.find((b) => String(b.BedId) === newBed) ?? null
  const targetDept = departments.find((d) => String(d.DepartmentId) === newDept) ?? null

  const submitTransfer = async () => {
    if (!newDept || !newBed) {
      flash('bad', 'Choose a department and a bed first.')
      return
    }
    setSaving(true)
    try {
      await readJson(
        await fetch('/api/admition-beds', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            AdmissionId: admissionId,
            BedId: Number(newBed),
            AdmitionDate: newDate,
            AdmitionTime: newTime ? fromTimeInput(newTime) : newTime,
            Rate: newRate,
            ToDayRate: newToDayRate,
          }),
        })
      )
      flash('ok', 'Bed transferred.')
      setNewBed('')
      setNewRate('')
      setNewToDayRate('')
      setBeds([])
      setNewDept('')
      await load()
    } catch (e) {
      flash('bad', (e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const saveRow = async (row: HistoryRow) => {
    const d = draftOf(row)
    setRowBusy(row.SlNo)
    try {
      const q = `admissionId=${encodeURIComponent(admissionId)}&slNo=${row.SlNo}`
      await readJson(
        await fetch(`/api/admition-beds?${q}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            AdmitionDate: d.AdmissionDate,
            AdmitionTime: d.AdmissionTime ? fromTimeInput(d.AdmissionTime) : d.AdmissionTime,
            ReleaseDate: d.ReleaseDate,
            ReleaseTime: d.ReleaseTime ? fromTimeInput(d.ReleaseTime) : null,
            Rate: d.Rate,
            ToDayRate: d.ToDayRate,
          }),
        })
      )
      flash('ok', `Transfer ${row.SlNo} saved.`)
      setDrafts((prev) => {
        const next = { ...prev }
        delete next[row.SlNo]
        return next
      })
      await load()
    } catch (e) {
      flash('bad', (e as Error).message)
    } finally {
      setRowBusy(null)
    }
  }

  const deleteRow = async (slNo: number) => {
    setRowBusy(slNo)
    try {
      const q = `admissionId=${encodeURIComponent(admissionId)}&slNo=${slNo}`
      await readJson(await fetch(`/api/admition-beds?${q}`, { method: 'DELETE' }))
      flash('ok', `Transfer ${slNo} deleted.`)
      await load()
    } catch (e) {
      flash('bad', (e as Error).message)
    } finally {
      setRowBusy(null)
      setConfirmDelete(null)
    }
  }

  const resetForm = () => {
    setNewDept('')
    setNewBed('')
    setNewRate('')
    setNewToDayRate('')
    setBeds([])
  }

  if (loading) {
    return (
      <div
        className="flex h-full min-h-[40vh] items-center justify-center"
        style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}
      >
        <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
      </div>
    )
  }

  return (
    <div
      className="flex h-full flex-col gap-3"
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
              <Sparkles className="h-3 w-3" /> Bed Transfer
            </p>
            <h1 className="mt-0.5 truncate text-xl font-black tracking-tight">
              {patient?.PatientName ?? admissionId}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 font-mono text-[10px] font-black text-amber-100/90 ring-1 ring-white/10">
                {patient?.AdmitionNo ?? admissionId}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[10px] font-bold text-amber-100/80 ring-1 ring-white/10">
                <Cake className="h-2.5 w-2.5" /> {ageText(patient)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[10px] font-bold text-amber-100/80 ring-1 ring-white/10">
                <Mars className="h-2.5 w-2.5" /> {sexLabel(patient?.Sex)}
              </span>
              {patient?.PhoneNo && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-2.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-amber-100/80 ring-1 ring-white/10">
                  <Phone className="h-2.5 w-2.5" /> {patient.PhoneNo}
                </span>
              )}
              <span
                title={status.title}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black ${status.chip}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
                {status.label}
              </span>
            </div>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {/* Jumps between the two modes the API supports, so the read-only
                page is one click from becoming editable. */}
            <div className="flex rounded-2xl bg-white/[0.07] p-0.5 ring-1 ring-white/10">
              {(['view', 'edit'] as Mode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onModeChange(m)}
                  className={`h-8 rounded-xl px-3.5 text-[11px] font-black capitalize transition-all ${
                    mode === m
                      ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30'
                      : 'text-amber-100/70 hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.07] px-4 text-[11px] font-black text-amber-100/90 backdrop-blur transition-all hover:bg-white/15 hover:text-white active:scale-[0.97]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> List
            </button>
          </div>
        </div>
      </div>

      {/* ── Related links (parity map: legacy sidebar + bed-master board) ── */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-3xl border border-amber-100 bg-amber-50/60 px-4 py-2 text-[11px] font-bold text-slate-600">
        <span className="font-black uppercase tracking-[0.12em] text-amber-600/80">Related:</span>
        <a href="/BedMaster" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Bed Master</a>
        <a href="/bed-status" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Bed Status</a>
        <button type="button" onClick={onClose} className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Register</button>
        <a href="/discharge" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Discharge</a>
        <a href="/PatientWiseDueDetails" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Patient Due Details</a>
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

      <div className="scroll-warm min-h-0 flex-1 space-y-3 overflow-auto">
        {/* Drift warning: pre-existing, surfaced rather than hidden. */}
        {bedMismatch && (
          <div className="rise-in flex items-start gap-2.5 rounded-2xl bg-amber-50 px-4 py-3 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">
            <AlertTriangle className="mt-px h-4 w-4 shrink-0 text-amber-500" />
            <span>
              The admission record and the transfer history disagree about this bed. The card below shows
              the history (correct); the admission row still says{' '}
              <strong>{patient?.AdmissionBed ?? 'no bed'}</strong>. This predates the current screen - a
              new transfer writes both and they will agree.
            </span>
          </div>
        )}

        {/* Current bed */}
        <section className={`${cardCls} relative overflow-hidden`}>
          <div
            aria-hidden
            className={`absolute inset-y-0 left-0 w-1.5 ${
              current ? 'bg-gradient-to-b from-emerald-400 to-teal-500' : 'bg-gradient-to-b from-slate-300 to-slate-400'
            }`}
          />
          <div className="flex flex-wrap items-center gap-4 p-4 pl-6">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.16em] text-slate-400">
                {current ? <BedDouble className="h-3 w-3" /> : <DoorOpen className="h-3 w-3" />}
                {current ? 'Current Bed' : 'No Bed Allocated'}
              </p>
              {current ? (
                <>
                  <p className="mt-1 text-lg font-black tracking-tight text-slate-900">
                    {bedName ?? '-'}
                    <span className="ml-2 align-middle text-[11px] font-bold text-slate-400">
                      {deptName ?? ''}
                    </span>
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3 w-3 text-amber-500" /> Since {fmtDay(current.AdmissionDate)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-amber-500" /> {fmtTime(current.AdmissionTime)}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Hash className="h-3 w-3 text-amber-500" /> {money(current.Rate)} / day
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-700 ring-1 ring-emerald-200">
                      {stayNights === null
                        ? 'Open stay'
                        : stayNights <= 0
                          ? 'Same day'
                          : `${stayNights} night${stayNights === 1 ? '' : 's'}`}
                    </span>
                  </p>
                </>
              ) : (
                <p className="mt-1 text-[11px] font-semibold leading-relaxed text-slate-500">
                  {discharged
                    ? `Discharged${patient?.AdmissionBed ? ` from ${patient.AdmissionBed}` : ''} - the bed has been released and is back in the Bed Master grid.`
                    : 'No open transfer row. The last allocation below was released.'}
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span
                className={`rounded-2xl px-3 py-2 text-[10px] font-black ring-1 ${
                  current
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                    : 'bg-slate-100 text-slate-500 ring-slate-200'
                }`}
              >
                {current ? 'In Bed' : 'Released'}
              </span>
              <span className="rounded-2xl bg-slate-50 px-3 py-2 text-[10px] font-black tabular-nums text-slate-500 ring-1 ring-slate-200">
                {history.length} transfer{history.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>
        </section>

        {/* Patient */}
        <section className={`${cardCls} p-4`}>
          <h2 className="mb-3 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.14em] text-amber-700">
            <User className="h-3.5 w-3.5" /> Patient Information
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <Tile icon={User} label="Patient Name" value={patient?.PatientName ?? '-'} />
            <Tile icon={Hash} label="Admission No" value={patient?.AdmitionNo ?? '-'} mono />
            <Tile icon={Cake} label="Age" value={ageText(patient)} />
            <Tile icon={Mars} label="Gender" value={sexLabel(patient?.Sex)} />
            <Tile icon={Phone} label="Phone" value={patient?.PhoneNo ?? '-'} mono />
            <Tile icon={CalendarDays} label="Admission Date" value={fmtDay(patient?.AdmitionDate)} />
            <Tile icon={MapPin} label="Address" value={patient?.Add1 ?? '-'} />
            <Tile icon={Layers} label="Department" value={deptName ?? '-'} />
          </div>
        </section>

        {/* Transfer form */}
        {readOnly ? (
          <section className={`${cardCls} flex flex-wrap items-center gap-3 p-4`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Info className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-500">
                Read-only
              </h2>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                Switch to <strong className="text-slate-700">edit</strong> to move this patient to another
                bed, or to correct a date, time or rate in the history below.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onModeChange('edit')}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 text-[11px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.97]"
            >
              <Plus className="h-3.5 w-3.5" /> Transfer Bed
            </button>
          </section>
        ) : (
          <section className={`${cardCls} p-4`}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.14em] text-amber-700">
                <ArrowRightLeft className="h-3.5 w-3.5" /> Transfer Bed
              </h2>
              {discharged && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-black text-rose-600 ring-1 ring-rose-200">
                  <AlertTriangle className="h-3 w-3" /> Patient is discharged
                </span>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <div>
                <label className={label}>Department</label>
                <select
                  className={inputCls}
                  value={newDept}
                  onChange={(e) => changeDept(e.target.value)}
                  disabled={saving}
                >
                  <option value="">-- Select --</option>
                  {departments.map((d) => (
                    <option key={d.DepartmentId} value={d.DepartmentId}>
                      {d.Department} ({d.VacantCount})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={label}>Bed No</label>
                <select
                  className={inputCls}
                  value={newBed}
                  onChange={(e) => {
                    const id = e.target.value
                    setNewBed(id)
                    // Like legacy: the bed master rate fills both Rate and
                    // To Day Rate; clearing when the bed carries no rate.
                    const picked = beds.find((b) => String(b.BedId) === id) ?? null
                    const rate = picked?.BedCh != null && String(picked.BedCh) !== '' ? String(picked.BedCh) : ''
                    setNewRate(rate)
                    setNewToDayRate(rate)
                  }}
                  disabled={saving || loadingBeds || !newDept}
                >
                  <option value="">
                    {loadingBeds
                      ? 'Loading…'
                      : beds.length
                        ? '-- Select --'
                        : newDept
                          ? 'No free bed'
                          : 'Pick a department'}
                  </option>
                  {beds.map((b) => (
                    <option key={b.BedId} value={b.BedId}>
                      {b.Bed}
                      {/* Bed Master says free, but a transfer row still holds it. */}
                      {Number(b.OpenHolds ?? 0) > 0 ? ' — check first' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={label}>Date</label>
                <input
                  type="date"
                  className={`${inputCls} tabular-nums`}
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                />
              </div>
              <div>
                <label className={label}>Time</label>
                <input
                  type="time"
                  className={`${inputCls} font-mono tabular-nums`}
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                />
              </div>
              <div>
                <label className={label}>Rate</label>
                <input
                  type="number"
                  step="0.01"
                  className={`${inputCls} font-mono tabular-nums`}
                  value={newRate}
                  onChange={(e) => setNewRate(e.target.value)}
                  placeholder="0"
                />
              </div>
              <div>
                <label className={label}>To Day Rate</label>
                <input
                  type="number"
                  step="0.01"
                  className={`${inputCls} font-mono tabular-nums`}
                  value={newToDayRate}
                  onChange={(e) => setNewToDayRate(e.target.value)}
                  placeholder="0"
                />
              </div>
            </div>

            {/* Shows the effect of the form before anything is written. */}
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl bg-gradient-to-r from-slate-50 to-amber-50/50 px-3.5 py-2.5 ring-1 ring-slate-100">
              <span className="text-[9px] font-black uppercase tracking-[0.16em] text-slate-400">
                Move
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-2.5 py-1 text-[11px] font-black text-slate-700 ring-1 ring-slate-200">
                <DoorOpen className="h-3 w-3 text-slate-400" />
                {bedName ?? 'No bed'}
              </span>
              <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-black ring-1 ${
                  targetBed
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                    : 'bg-white text-slate-400 ring-slate-200'
                }`}
              >
                <BedDouble className="h-3 w-3" />
                {targetBed ? targetBed.Bed : 'Pick a bed'}
                {targetDept && targetBed ? (
                  <span className="text-[10px] opacity-70">{targetDept.Department}</span>
                ) : null}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={submitTransfer}
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 text-[11px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.97] disabled:opacity-40"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}{' '}
                Transfer
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 text-[11px] font-black text-slate-500 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.97]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Undo
              </button>
              <p className="self-center text-[10px] font-bold text-slate-400">
                {departments.reduce((n, d) => n + Number(d.VacantCount || 0), 0)} beds free across{' '}
                {departments.filter((d) => Number(d.VacantCount || 0) > 0).length} departments
              </p>
            </div>
          </section>
        )}

        {/* History: a timeline when read-only, an editable table in edit mode. */}
        <section className={`${cardCls} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <h2 className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.14em] text-amber-700">
              <Clock className="h-3.5 w-3.5" /> Transfer History
            </h2>
            <span className="text-[11px] font-bold text-slate-400">
              {history.length} entr{history.length === 1 ? 'y' : 'ies'}
            </span>
          </div>

          {history.length === 0 ? (
            <p className="px-4 py-10 text-center text-[11px] font-semibold text-slate-400">
              No transfer history for this admission.
            </p>
          ) : readOnly ? (
            <ol className="relative space-y-0 px-4 py-3">
              {/* The connecting spine of the timeline. */}
              <span
                aria-hidden
                className="absolute bottom-6 left-[27px] top-6 w-px bg-gradient-to-b from-emerald-300 via-slate-200 to-transparent sm:left-[31px]"
              />
              {timeline.map((row) => {
                const isCurrent = row.SlNo === current?.SlNo
                const nights = nightsBetween(row.AdmissionDate, row.ReleaseDate ?? todayLocal())
                return (
                  <li key={row.SlNo} className="rise-in relative flex gap-3 pb-3 last:pb-0">
                    <span
                      className={`relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ring-4 ring-white ${
                        isCurrent
                          ? 'bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-md shadow-emerald-500/30'
                          : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {isCurrent ? (
                        <BedDouble className="h-3 w-3" />
                      ) : (
                        <Check className="h-3 w-3" />
                      )}
                    </span>

                    <div
                      className={`min-w-0 flex-1 rounded-2xl px-3.5 py-2.5 ring-1 transition-all ${
                        isCurrent
                          ? 'bg-gradient-to-r from-emerald-50/80 to-white ring-emerald-200'
                          : 'bg-slate-50/60 ring-slate-100 hover:bg-white hover:ring-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-black text-violet-700">
                          {row.Bed ?? '-'}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500">
                          {row.DepartmentName ?? '-'}
                        </span>
                        {isCurrent ? (
                          <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white shadow-sm shadow-emerald-500/30">
                            Current
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-slate-500">
                            Released
                          </span>
                        )}
                        <span className="ml-auto font-mono text-[10px] font-bold tabular-nums text-slate-400">
                          #{row.SlNo}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-semibold text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="h-3 w-3 text-amber-500" />
                          {fmtDay(row.AdmissionDate)}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="h-3 w-3 text-amber-500" />
                          {fmtTime(row.AdmissionTime)}
                        </span>
                        {row.Release !== 'N' && (
                          <>
                            <span className="text-slate-300">&rarr;</span>
                            <span className="inline-flex items-center gap-1">
                              <DoorOpen className="h-3 w-3 text-slate-400" />
                              {fmtDay(row.ReleaseDate)}
                            </span>
                            <span className="font-mono tabular-nums">{fmtTime(row.ReleaseTime)}</span>
                            {nights !== null && nights > 0 && (
                              <span className="rounded-full bg-white px-2 py-0.5 text-[9px] font-black text-slate-500 ring-1 ring-slate-200">
                                {nights}n
                              </span>
                            )}
                          </>
                        )}
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Hash className="h-3 w-3 text-amber-500" /> {money(row.Rate)}
                        </span>
                        {row.EntryBy && (
                          <span className="ml-auto text-slate-400">by {row.EntryBy}</span>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          ) : (
            <div className="overflow-auto">
              <table className="w-full min-w-[1260px] border-collapse text-xs">
                <thead className="bg-slate-50">
                  <tr className="text-left text-[10px] font-black uppercase tracking-[0.12em] text-slate-500">
                    <th className="px-3 py-2.5">Action</th>
                    <th className="px-3 py-2.5">A Date</th>
                    <th className="px-3 py-2.5">A Time</th>
                    <th className="px-3 py-2.5">Department</th>
                    <th className="px-3 py-2.5">Bed No</th>
                    <th className="px-3 py-2.5">Rate</th>
                    <th className="px-3 py-2.5">R Date</th>
                    <th className="px-3 py-2.5">R Time</th>
                    <th className="px-3 py-2.5">To Day Rate</th>
                    <th className="px-3 py-2.5">Entry By</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Delete</th>
                  </tr>
                </thead>
                <tbody>
                  {timeline.map((row) => {
                    const d = draftOf(row)
                    const dirty = Object.keys(drafts[row.SlNo] ?? {}).length > 0
                    const busy = rowBusy === row.SlNo
                    return (
                      <tr
                        key={row.SlNo}
                        className={`border-b border-slate-50 transition-colors last:border-0 ${
                          dirty ? 'bg-amber-50/70' : 'hover:bg-slate-50/60'
                        }`}
                      >
                        <td className="px-2.5 py-1.5">
                          <button
                            type="button"
                            title={dirty ? 'Save this row' : 'No changes to save'}
                            onClick={() => saveRow(row)}
                            disabled={busy || !dirty}
                            className="rounded-lg p-1.5 text-emerald-600 transition-all hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            {busy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Save className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </td>
                        <td className="px-2.5 py-1.5">
                          <input
                            type="date"
                            className={`${cellInput} min-w-[130px]`}
                            value={dayOf(d.AdmissionDate) ?? ''}
                            onChange={(e) => setDraft(row.SlNo, { AdmissionDate: e.target.value })}
                          />
                        </td>
                        <td className="px-2.5 py-1.5">
                          <input
                            type="time"
                            className={`${cellInput} min-w-[110px]`}
                            value={d.AdmissionTime ?? ''}
                            onChange={(e) => setDraft(row.SlNo, { AdmissionTime: e.target.value })}
                          />
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 font-semibold text-slate-600">
                          {row.DepartmentName ?? '-'}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[11px] font-black text-violet-700">
                          {row.Bed ?? '-'}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <input
                            type="number"
                            step="0.01"
                            className={`${cellInput} min-w-[96px]`}
                            value={d.Rate ?? ''}
                            onChange={(e) =>
                              setDraft(row.SlNo, { Rate: e.target.value === '' ? null : Number(e.target.value) })
                            }
                          />
                        </td>
                        <td className="px-2.5 py-1.5">
                          <input
                            type="date"
                            className={`${cellInput} min-w-[130px]`}
                            value={dayOf(d.ReleaseDate) ?? ''}
                            onChange={(e) => setDraft(row.SlNo, { ReleaseDate: e.target.value })}
                          />
                        </td>
                        <td className="px-2.5 py-1.5">
                          <input
                            type="time"
                            className={`${cellInput} min-w-[110px]`}
                            value={d.ReleaseTime ?? ''}
                            onChange={(e) => setDraft(row.SlNo, { ReleaseTime: e.target.value })}
                          />
                        </td>
                        <td className="px-2.5 py-1.5">
                          <input
                            type="number"
                            step="0.01"
                            className={`${cellInput} min-w-[96px]`}
                            value={d.ToDayRate ?? ''}
                            onChange={(e) =>
                              setDraft(row.SlNo, {
                                ToDayRate: e.target.value === '' ? null : Number(e.target.value),
                              })
                            }
                          />
                        </td>
                        <td className="px-2.5 py-1.5 font-semibold text-slate-500">
                          {row.EntryBy ?? '-'}
                        </td>
                        <td className="px-2.5 py-1.5">
                          {row.Release === 'N' ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-700">
                              In Bed
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-500">
                              Released
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <button
                            type="button"
                            title="Delete this transfer"
                            onClick={() => setConfirmDelete(row.SlNo)}
                            className="rounded-lg p-1.5 text-rose-500 transition-all hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                  {timeline.length === 0 && (
                    <tr>
                      <td colSpan={12} className="px-3 py-8 text-center text-xs font-semibold text-slate-400">
                        No data available
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Delete confirmation */}
      {confirmDelete !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-black text-slate-900">
                  Delete transfer {confirmDelete}?
                </h3>
                <p className="mt-1 text-[11px] font-semibold leading-relaxed text-slate-500">
                  The row is removed and its bed is marked free again.
                </p>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 text-[11px] font-black text-slate-600 transition-all hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" /> Cancel
              </button>
              <button
                type="button"
                onClick={() => deleteRow(confirmDelete)}
                className="inline-flex h-9 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-rose-500 to-red-600 px-4 text-[11px] font-black text-white shadow-lg shadow-rose-500/30 transition-all hover:brightness-110 active:scale-[0.97]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
