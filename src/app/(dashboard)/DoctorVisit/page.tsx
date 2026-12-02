'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  ArrowLeft,
  BedDouble,
  Check,
  Eye,
  Loader2,
  MapPin,
  MessageCircle,
  PencilLine,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Stethoscope,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { todayLocal } from '@/lib/package-window'

/**
 * `/DoctorVisit` - IPD doctor-visit billing.
 *
 * Port of the legacy `src/DoctorVisit.jsx`, which drives
 * `GET/POST /doctor-visits`, `PUT/DELETE /doctor-visits/:id` and
 * `GET /doctor-visits/search/admission` against the `doctorvisit` table.
 *
 * Deliberate differences from the legacy screen, all of which were bugs there:
 *
 * 1. **Admission search is exact on selection.** Legacy matched
 *    `AdmitionId LIKE %q%`, so looking for `0006` pulled in every admission
 *    whose id merely contained those digits.
 * 2. **The view button works.** Legacy's row action called `openView(row)`,
 *    which is never defined in the file - clicking it threw.
 * 3. **Amount is server-owned.** Legacy multiplied rate by visits in the
 *    browser and posted the result; the API now recomputes it.
 * 4. **The "Find By" toggle is live.** Legacy registered the name/number radios
 *    but never read them, so the picker always searched the admission id.
 * 5. **The doctor list is the active roster, not `IndoorYN='Y'`.** 26 doctors
 *    with recorded visits are not flagged indoor, and filtering them out left
 *    the doctor blank when editing one of their visits.
 */

/* ------------------------------------------------------------------ types -- */

type AdmissionSummary = {
  AdmitionId: string
  AdmitionNo?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
}

type AdmissionDetail = {
  AdmitionId: string
  PatientName?: string | null
  PhoneNo?: string | null
  Age?: number | null
  Sex?: string | null
  Add1?: string | null
  MStatus?: string | null
  BedId?: number | null
  Bed?: string | null
  AreaName?: string | null
  AdmitionDate?: string | null
}

type Visit = {
  DoctorVisitId: string
  AdmitionId: string
  DoctorId: number | null
  DoctorName?: string | null
  Rate: number | null
  NoOfVisit: number | null
  Amount: number | null
  VisitDate?: string | null
  VisitTime?: string | null
  UserId?: number | null
  TypeOfVisit?: string | null
  VUNIT?: string | null
  Package?: string | null
  payAmount?: number | null
  Adv1?: string | null
  Adv2?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  AreaName?: string | null
  BedName?: string | null
}

type Doctor = { DoctorId: number; Doctor: string | null }

/** The visit types the legacy TypeOfVisit dropdown offered, in its order. */
const VISIT_TYPES = [
  'DOCTOR VISIT',
  'DOCTOR VISIT IN WARD',
  'INITIAL MANAGEMENT',
  'OT (ANESTHESIA CHARGE)',
  'OT (ASSISTANT SURGEON)',
  'OT (SURGEON CHARGE)',
  'PHYSIOTHERAPIST',
  'REFERRAL',
]

/* ---------------------------------------------------------------- helpers -- */

const num = (v: unknown) => {
  const n = Number(v)
  return v === null || v === undefined || v === '' || Number.isNaN(n) ? 0 : n
}

const money = (n: number) => n.toFixed(2)

/** `YYYY-MM-DD` -> `DD/MM/YYYY` for the tables, matching the legacy display. */
function fmtDay(value: unknown): string {
  if (!value) return '-'
  const s = String(value).slice(0, 10)
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s
}

const sexLabel = (s: string | null | undefined) =>
  s === 'M' ? 'Male' : s === 'F' ? 'Female' : s === 'O' ? 'Other' : (s ?? '')

/** Local wall-clock time in the legacy's `hh:mm am` shape. */
function nowTime(): string {
  const d = new Date()
  let h = d.getHours()
  const ampm = h >= 12 ? 'pm' : 'am'
  h = h % 12 || 12
  return `${String(h).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${ampm}`
}

async function readJson(res: Response) {
  const j = await res.json().catch(() => null)
  if (!res.ok || !j?.success) {
    throw new Error(j?.message || `Request failed (${res.status})`)
  }
  return j
}

const fieldLabel = 'mb-1 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400'
const fieldInput =
  'h-10 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 text-xs font-semibold text-slate-800 shadow-sm outline-none transition-all placeholder:font-normal placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100'
const fieldInputReadonly =
  'h-10 w-full rounded-2xl border border-slate-200 bg-slate-100/80 px-3.5 text-xs font-bold text-slate-600 outline-none'

/* ------------------------------------------------------------------ page -- */

export default function DoctorVisitPage() {
  const router = useRouter()

  const [admission, setAdmission] = useState<AdmissionDetail | null>(null)
  const [admissionId, setAdmissionId] = useState('')
  const [visits, setVisits] = useState<Visit[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])

  const [loadingVisits, setLoadingVisits] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)

  const [editId, setEditId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [viewRow, setViewRow] = useState<Visit | null>(null)

  // Admission picker
  const [admissionQuery, setAdmissionQuery] = useState('')
  const [findBy, setFindBy] = useState<'name' | 'number'>('number')
  const [admissionResults, setAdmissionResults] = useState<AdmissionSummary[]>([])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [searchingAdmissions, setSearchingAdmissions] = useState(false)

  // Visit form
  const [doctorId, setDoctorId] = useState('')
  const [visitDate, setVisitDate] = useState(todayLocal)
  const [visitTime, setVisitTime] = useState(nowTime)
  const [rate, setRate] = useState('')
  const [noOfVisit, setNoOfVisit] = useState('1')
  const [vunit, setVunit] = useState('/VISIT')
  const [pkg, setPkg] = useState('N')
  const [payAmount, setPayAmount] = useState('')
  const [typeOfVisit, setTypeOfVisit] = useState('DOCTOR VISIT')
  const [adv1, setAdv1] = useState('')
  const [adv2, setAdv2] = useState('')

  const flash = useCallback((tone: 'ok' | 'bad', text: string) => {
    setNotice({ tone, text })
    window.setTimeout(() => setNotice(null), 4000)
  }, [])

  /** Mirrors the API: `Amount = Rate x NoOfVisit`, never taken from the wire. */
  const amount = useMemo(() => num(rate) * (num(noOfVisit) || 0), [rate, noOfVisit])

  /* ------------------------------------------------------------- loaders -- */

  const loadVisits = useCallback(
    async (admId: string) => {
      if (!admId) {
        setVisits([])
        return
      }
      setLoadingVisits(true)
      try {
        const j = await readJson(await fetch(`/api/doctor-visits?admissionId=${encodeURIComponent(admId)}`))
        setVisits(j.data ?? [])
      } catch (e) {
        setVisits([])
        flash('bad', (e as Error).message)
      } finally {
        setLoadingVisits(false)
      }
    },
    [flash]
  )

  // Initial load only; the Refresh button and every save/delete re-run it.
  useEffect(() => {
    const t = setTimeout(() => {
      fetch('/api/doctors')
        .then((r) => r.json())
        .then((j) => {
          if (j?.success) setDoctors(j.data ?? [])
        })
        .catch(() => undefined)
    }, 0)
    return () => clearTimeout(t)
  }, [])

  /* -------------------------------------------------- admission selection -- */

  useEffect(() => {
    if (!pickerOpen) return
    const q = admissionQuery.trim()
    // Under two characters there is nothing to search, and the list is cleared
    // by the input handler rather than here - setting state in the effect body
    // would cascade a render on every keystroke.
    if (q.length < 2) return
    let cancelled = false
    const key = findBy === 'name' ? 'name' : 'search'
    const t = setTimeout(() => {
      // Set inside the timer, not the effect body: the flag belongs to the
      // request that actually starts, and a synchronous set here would render
      // twice per keystroke.
      setSearchingAdmissions(true)
      fetch(`/api/admissions?${key}=${encodeURIComponent(q)}&limit=25`)
        .then((r) => r.json())
        .then((j) => {
          if (cancelled) return
          setAdmissionResults(j?.success ? (j.data ?? []) : [])
        })
        .catch(() => {
          if (!cancelled) setAdmissionResults([])
        })
        .finally(() => {
          if (!cancelled) setSearchingAdmissions(false)
        })
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(t)
      setSearchingAdmissions(false)
    }
  }, [admissionQuery, findBy, pickerOpen])

  /** Clears every visit field so a new admission never inherits the last one's. */
  const resetVisitForm = useCallback(() => {
    setEditId(null)
    setDoctorId('')
    setVisitDate(todayLocal())
    setVisitTime(nowTime())
    setRate('')
    setNoOfVisit('1')
    setVunit('/VISIT')
    setPkg('N')
    setPayAmount('')
    setTypeOfVisit('DOCTOR VISIT')
    setAdv1('')
    setAdv2('')
  }, [])

  const selectAdmission = useCallback(
    async (row: AdmissionSummary) => {
      setPickerOpen(false)
      setAdmissionQuery('')
      setAdmissionResults([])
      setAdmissionId(row.AdmitionId)
      resetVisitForm()

      setLoadingVisits(true)
      try {
        const j = await readJson(
          await fetch(`/api/admissions/${encodeURIComponent(row.AdmitionId)}`)
        )
        setAdmission(j.data?.admission ?? null)
      } catch (e) {
        setAdmission(null)
        flash('bad', (e as Error).message)
      } finally {
        await loadVisits(row.AdmitionId)
        setLoadingVisits(false)
      }
    },
    [loadVisits, resetVisitForm, flash]
  )

  /* Deep link (parity with the legacy admission-driven entry, which arrived
     with the admission pre-selected): `?admissionId=<id>` pre-selects that
     admission, `?visitId=<DoctorVisitId>` also opens that visit in the view
     popup - e.g. from PatientWiseDueDetails or a bookmarked URL. Runs once. */
  const deepLinkDone = useRef(false)
  useEffect(() => {
    if (deepLinkDone.current) return
    deepLinkDone.current = true
    let qs: URLSearchParams
    try {
      qs = new URLSearchParams(window.location.search)
    } catch {
      return
    }
    const visitId = (qs.get('visitId') ?? '').trim()
    const admId = (qs.get('admissionId') ?? '').trim()
    if (visitId) {
      ;(async () => {
        try {
          const j = await readJson(await fetch(`/api/doctor-visits/${encodeURIComponent(visitId)}`))
          const row = (j.data ?? null) as Visit | null
          if (!row) {
            flash('bad', 'Visit not found')
            return
          }
          await selectAdmission({ AdmitionId: row.AdmitionId })
          setViewRow(row)
        } catch (e) {
          flash('bad', (e as Error).message)
        }
      })()
    } else if (admId) {
      void selectAdmission({ AdmitionId: admId })
    }
    // Initial deep link only; selectAdmission re-runs it on its own afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* --------------------------------------------------------------- actions -- */

  const save = useCallback(async () => {
    if (!admissionId) {
      flash('bad', 'Select an admission first')
      return
    }
    if (!doctorId) {
      flash('bad', 'Select a doctor first')
      return
    }
    setSaving(true)
    const payload = {
      AdmitionId: admissionId,
      DoctorId: Number(doctorId),
      Rate: num(rate),
      NoOfVisit: num(noOfVisit) || 1,
      VisitDate: visitDate,
      VisitTime: visitTime,
      TypeOfVisit: typeOfVisit,
      VUNIT: vunit,
      Package: pkg,
      payAmount: num(payAmount),
      Adv1: adv1,
      Adv2: adv2,
    }
    try {
      const url = editId ? `/api/doctor-visits/${encodeURIComponent(editId)}` : '/api/doctor-visits'
      await readJson(
        await fetch(url, {
          method: editId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      )
      flash('ok', editId ? 'Visit updated successfully' : 'Visit saved successfully')
      resetVisitForm()
      await loadVisits(admissionId)
    } catch (e) {
      flash('bad', (e as Error).message)
    } finally {
      setSaving(false)
    }
  }, [
    admissionId,
    doctorId,
    rate,
    noOfVisit,
    visitDate,
    visitTime,
    typeOfVisit,
    vunit,
    pkg,
    payAmount,
    adv1,
    adv2,
    editId,
    flash,
    resetVisitForm,
    loadVisits,
  ])

  const startEdit = useCallback((row: Visit) => {
    setEditId(row.DoctorVisitId)
    setDoctorId(row.DoctorId ? String(row.DoctorId) : '')
    setVisitDate(row.VisitDate ? String(row.VisitDate).slice(0, 10) : todayLocal())
    setVisitTime(row.VisitTime || nowTime())
    setRate(String(num(row.Rate)))
    setNoOfVisit(String(num(row.NoOfVisit) || 1))
    setVunit(row.VUNIT || '/VISIT')
    setPkg(row.Package || 'N')
    setPayAmount(String(num(row.payAmount)))
    setTypeOfVisit(row.TypeOfVisit || 'DOCTOR VISIT')
    setAdv1(row.Adv1 ?? '')
    setAdv2(row.Adv2 ?? '')
    flash('ok', `Editing ${row.DoctorVisitId}`)
  }, [flash])

  const removeVisit = useCallback(
    async (id: string) => {
      setConfirmId(null)
      setBusyId(id)
      try {
        await readJson(await fetch(`/api/doctor-visits/${encodeURIComponent(id)}`, { method: 'DELETE' }))
        flash('ok', 'Visit deleted successfully')
        if (editId === id) resetVisitForm()
        await loadVisits(admissionId)
      } catch (e) {
        flash('bad', (e as Error).message)
      } finally {
        setBusyId(null)
      }
    },
    [admissionId, editId, flash, loadVisits, resetVisitForm]
  )

  const sendWhatsApp = useCallback(
    async (row: Visit) => {
      const phoneRaw = row.PhoneNo || admission?.PhoneNo || ''
      let phone = phoneRaw.replace(/\D/g, '')
      if (!phone) {
        flash('bad', 'No phone number on this admission')
        return
      }
      if (phone.length === 10) phone = `91${phone}`

      setBusyId(row.DoctorVisitId)
      try {
        await readJson(
          await fetch('/api/whatsapp-settings/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contactNo: phone,
              messageType: 'template',
              templateName: 'payment_received',
              templateComponents: [
                {
                  type: 'body',
                  parameters: [
                    { type: 'text', text: row.PatientName || admission?.PatientName || 'Patient' },
                    { type: 'text', text: money(num(row.Amount)) },
                    { type: 'text', text: row.DoctorName || 'Doctor' },
                    { type: 'text', text: String(row.VisitDate ?? '').slice(0, 10) },
                  ],
                },
              ],
              recipientRole: 'patient',
              recipientName: row.PatientName || admission?.PatientName || 'Patient',
            }),
          })
        )
        flash('ok', 'WhatsApp sent')
      } catch (e) {
        flash('bad', (e as Error).message)
      } finally {
        setBusyId(null)
      }
    },
    [admission, flash]
  )

  /* -------------------------------------------------- Esc + scroll locking -- */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (confirmId) setConfirmId(null)
      else if (viewRow) setViewRow(null)
      else if (pickerOpen) setPickerOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [confirmId, viewRow, pickerOpen])

  const pickerRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!pickerOpen) return
    const onDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setPickerOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [pickerOpen])

  /**
   * The active roster omits doctors who are switched off, but an old visit can
   * still belong to one. Injecting the row's own doctor keeps the edit form and
   * the table from showing a blank.
   */
  const doctorOptions = useMemo(() => {
    const list = doctors.slice()
    if (editId) {
      const row = visits.find((v) => v.DoctorVisitId === editId)
      if (row?.DoctorId && !list.some((d) => d.DoctorId === row.DoctorId)) {
        list.push({ DoctorId: row.DoctorId, Doctor: row.DoctorName || `Doctor ${row.DoctorId}` })
      }
    }
    return list
  }, [doctors, editId, visits])

  const totalAmount = useMemo(() => visits.reduce((s, v) => s + num(v.Amount), 0), [visits])
  const totalPay = useMemo(() => visits.reduce((s, v) => s + num(v.payAmount), 0), [visits])

  /* ---------------------------------------------------------------- render -- */

  return (
    <div
      className="flex min-h-[calc(100vh-32px)] flex-col gap-3 lg:h-[calc(100vh-112px)]"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}
    >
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
            <Stethoscope className="h-6 w-6" />
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0d0803] bg-emerald-400" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-black tracking-tight">
              Doctor{' '}
              <span className="bg-gradient-to-r from-amber-300 to-orange-300 bg-clip-text text-transparent">
                Visit
              </span>
            </h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-amber-100/80">
              <span className="tabular-nums">
                {admissionId
                  ? `${admissionId} · ${visits.length} visit${visits.length === 1 ? '' : 's'} · ₹${money(totalAmount)}`
                  : 'Select an admission to begin'}
              </span>
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {editId && (
              <button
                type="button"
                onClick={resetVisitForm}
                className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.07] px-4 text-[11px] font-black text-amber-100/90 backdrop-blur transition-all hover:bg-white/15 hover:text-white active:scale-[0.97]"
              >
                <Plus className="h-3.5 w-3.5" /> New
              </button>
            )}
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
        <a href="/PatientRegistrationList" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Admission List</a>
        <a href={admissionId ? `/othercharges?admissionId=${encodeURIComponent(admissionId)}` : '/othercharges'} className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Other Charges</a>
        <a href={admissionId ? `/OTBillingIpd?admissionId=${encodeURIComponent(admissionId)}` : '/OTBillingIpd'} className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">OT Billing</a>
        <a href="/PatientWiseDueDetails" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Patient Due Details</a>
        <a href="/fina-bill-list2" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Final Bill Query</a>
        <a href="/active-doctors" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Doctors</a>
        <span className="ml-auto hidden font-mono font-semibold text-slate-400 md:inline">deep link: ?admissionId=…&amp;visitId=…</span>
      </div>

      {/* notice */}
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

      <div className="theme-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-2">
        {/* ── Bill Detail ── */}
        <section className="shrink-0 rounded-3xl border border-white bg-white p-4 shadow-[0_20px_60px_-28px_rgba(15,23,42,0.3)] sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-[13px] font-black uppercase tracking-[0.14em] text-amber-700">
              Bill Detail
            </h2>
            <div className="flex items-center gap-3">
              {(['number', 'name'] as const).map((mode) => (
                <label key={mode} className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    name="findBy"
                    checked={findBy === mode}
                    onChange={() => {
                      setFindBy(mode)
                      setAdmissionResults([])
                    }}
                    className="h-3.5 w-3.5 accent-amber-500"
                  />
                  <span className="text-[10px] font-black uppercase tracking-[0.1em] text-slate-500">
                    Find By {mode === 'number' ? 'No.' : 'Name'}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div ref={pickerRef} className="relative">
              <label className={fieldLabel}>Admission No</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  className={`${fieldInput} pl-10`}
                  value={admissionId && !pickerOpen && !admissionQuery ? admissionId : admissionQuery}
                  onChange={(e) => {
                    const next = e.target.value
                    setAdmissionQuery(next)
                    setPickerOpen(true)
                    if (next.trim().length < 2) setAdmissionResults([])
                  }}
                  onFocus={() => setPickerOpen(true)}
                  placeholder={findBy === 'name' ? 'Patient name…' : '000645/26-27'}
                  autoComplete="off"
                />
              </div>
              {pickerOpen && (
                <div className="rise-in absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded-2xl border border-slate-200 bg-white p-1 shadow-xl">
                  {searchingAdmissions ? (
                    <div className="flex items-center gap-2 px-3 py-3 text-[11px] font-bold text-slate-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching…
                    </div>
                  ) : admissionQuery.trim().length < 2 ? (
                    <div className="px-3 py-3 text-[11px] font-bold text-slate-400">
                      Type at least 2 characters to search.
                    </div>
                  ) : admissionResults.length === 0 ? (
                    <div className="px-3 py-3 text-[11px] font-bold text-slate-400">
                      No admissions found.
                    </div>
                  ) : (
                    admissionResults.map((r) => (
                      <button
                        key={r.AdmitionId}
                        type="button"
                        onClick={() => selectAdmission(r)}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left transition-colors hover:bg-amber-50"
                      >
                        <span className="font-mono text-[11px] font-black text-orange-700">
                          {r.AdmitionId}
                        </span>
                        <span className="truncate text-[11px] font-bold text-slate-700">
                          {r.PatientName ?? '-'}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div>
              <label className={fieldLabel}>Patient Name</label>
              <input
                readOnly
                className={fieldInputReadonly}
                value={admission?.PatientName ?? ''}
                placeholder="Select an admission"
              />
            </div>

            <div>
              <label className={fieldLabel}>Admission Date</label>
              <input
                readOnly
                className={`${fieldInputReadonly} tabular-nums`}
                value={admission?.AdmitionDate ? fmtDay(admission.AdmitionDate) : admission ? 'Selected' : '-'}
                title={admission?.AdmitionDate ? String(admission.AdmitionDate).slice(0, 10) : ''}
              />
            </div>
          </div>
        </section>

        {/* ── Patient Detail ── */}
        <section className="shrink-0 rounded-3xl border border-white bg-white p-4 shadow-[0_20px_60px_-28px_rgba(15,23,42,0.3)] sm:p-5">
          <h2 className="mb-3 text-[13px] font-black uppercase tracking-[0.14em] text-amber-700">
            Patient Detail
          </h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            {[
              { k: 'Address', v: admission?.Add1, icon: MapPin, wide: true },
              { k: 'Area', v: admission?.AreaName, icon: MapPin },
              { k: 'Age', v: admission?.Age != null ? String(admission.Age) : null, icon: User },
              { k: 'Sex', v: sexLabel(admission?.Sex) || null, icon: User },
              { k: 'Phone', v: admission?.PhoneNo, icon: Phone, mono: true },
              { k: 'Marital Status', v: admission?.MStatus, icon: User },
              { k: 'Bed No', v: admission?.Bed ?? (admission?.BedId != null ? String(admission.BedId) : null), icon: BedDouble, mono: true },
            ].map((f) => (
              <div key={f.k} className={f.wide ? 'col-span-2' : ''}>
                <label className={fieldLabel}>{f.k}</label>
                <div className="relative">
                  <f.icon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-300" />
                  <input
                    readOnly
                    className={`${fieldInputReadonly} pl-9 ${f.mono ? 'font-mono tabular-nums' : ''}`}
                    value={f.v || '-'}
                    title={f.v || ''}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Doctor Visit ── */}
        <section className="shrink-0 rounded-3xl border border-white bg-white p-4 shadow-[0_20px_60px_-28px_rgba(15,23,42,0.3)] sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-[13px] font-black uppercase tracking-[0.14em] text-amber-700">
              Doctor Visit
            </h2>
            {editId && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-[10px] font-black text-sky-700 ring-1 ring-sky-200">
                <PencilLine className="h-3 w-3" /> Editing {editId}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
            <div className="col-span-2">
              <label className={fieldLabel}>Doctor Name</label>
              <select
                className={fieldInput}
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
              >
                <option value="">Select doctor</option>
                {doctorOptions.map((d) => (
                  <option key={d.DoctorId} value={d.DoctorId}>
                    {d.Doctor ?? `Doctor ${d.DoctorId}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={fieldLabel}>Date</label>
              <input
                type="date"
                className={`${fieldInput} tabular-nums`}
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
              />
            </div>

            <div>
              <label className={fieldLabel}>Time</label>
              <input
                className={`${fieldInput} tabular-nums`}
                value={visitTime}
                onChange={(e) => setVisitTime(e.target.value)}
                placeholder="hh:mm am"
              />
            </div>

            <div>
              <label className={fieldLabel}>Package</label>
              <select className={fieldInput} value={pkg} onChange={(e) => setPkg(e.target.value)}>
                <option value="N">N</option>
                <option value="Y">Y</option>
              </select>
            </div>

            <div>
              <label className={fieldLabel}>Rate</label>
              <input
                type="number"
                min={0}
                step="0.01"
                className={`${fieldInput} tabular-nums`}
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                placeholder="0.00"
              />
            </div>

            <div>
              <label className={fieldLabel}>No of Visit</label>
              <input
                type="number"
                min={0}
                step="1"
                className={`${fieldInput} tabular-nums`}
                value={noOfVisit}
                onChange={(e) => setNoOfVisit(e.target.value)}
              />
            </div>

            <div>
              <label className={fieldLabel}>VUNIT</label>
              <select className={fieldInput} value={vunit} onChange={(e) => setVunit(e.target.value)}>
                <option value="/VISIT">/VISIT</option>
                <option value="/DAY">/DAY</option>
                <option value="">&mdash;</option>
              </select>
            </div>

            <div>
              <label className={fieldLabel}>Amount</label>
              <input
                readOnly
                className={`${fieldInput} tabular-nums font-black text-rose-600`}
                value={money(amount)}
              />
            </div>

            <div>
              <label className={fieldLabel}>Doc Pay Amt</label>
              <input
                type="number"
                min={0}
                step="0.01"
                className={`${fieldInput} tabular-nums`}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder="0.00"
              />
            </div>

            <div className="col-span-2">
              <label className={fieldLabel}>Type of Visit</label>
              <select
                className={fieldInput}
                value={typeOfVisit}
                onChange={(e) => setTypeOfVisit(e.target.value)}
              >
                {VISIT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 flex items-end">
              <button
                type="button"
                onClick={save}
                disabled={saving || !admissionId}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-5 text-[11px] font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {editId ? 'Update' : 'Save'}
              </button>
            </div>
          </div>
        </section>

        {/* ── Previous Detail ── */}
        <section className="flex min-h-[220px] flex-col rounded-3xl border border-white bg-white shadow-[0_20px_60px_-28px_rgba(15,23,42,0.3)]">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <h2 className="text-[13px] font-black uppercase tracking-[0.14em] text-amber-700">
              Previous Detail
            </h2>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-black text-amber-700">
                {visits.length} visit{visits.length === 1 ? '' : 's'} · ₹{money(totalAmount)}
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-black text-emerald-700">
                Paid ₹{money(totalPay)}
              </span>
              <button
                type="button"
                onClick={() => void loadVisits(admissionId)}
                disabled={!admissionId || loadingVisits}
                className="inline-flex h-7 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-[10px] font-black text-slate-600 shadow-sm transition-all hover:bg-slate-50 disabled:opacity-45"
              >
                <RefreshCw className={`h-3 w-3 ${loadingVisits ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
          </div>

          <div className="scroll-warm min-h-0 flex-1 overflow-auto">
            <table className="w-full min-w-[900px] border-collapse text-[11px]">
              <thead className="sticky top-0 z-10">
                <tr className="bg-gradient-to-r from-amber-950 via-orange-900 to-amber-950 text-left text-[10px] font-black uppercase tracking-[0.12em] text-white">
                  <th className="px-3 py-2.5">Action</th>
                  <th className="px-3 py-2.5">Doctor Name</th>
                  <th className="px-3 py-2.5 text-right">Rate</th>
                  <th className="px-3 py-2.5 text-right">No of Visit</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5 text-right">Pay Amount</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Time</th>
                  <th className="px-3 py-2.5">Entry</th>
                  <th className="px-3 py-2.5">Visit Type</th>
                </tr>
              </thead>
              <tbody>
                {!admissionId ? (
                  <tr>
                    <td colSpan={10} className="px-3 py-12 text-center text-slate-400">
                      Select an admission to see its doctor visits.
                    </td>
                  </tr>
                ) : loadingVisits ? (
                  <tr>
                    <td colSpan={10} className="px-3 py-12 text-center text-slate-400">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                    </td>
                  </tr>
                ) : visits.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-3 py-12 text-center text-slate-400">
                      No previous entries.
                    </td>
                  </tr>
                ) : (
                  visits.map((row, i) => {
                    const busy = busyId === row.DoctorVisitId
                    return (
                      <tr
                        key={row.DoctorVisitId}
                        className={`border-b border-slate-50 transition-colors last:border-0 ${
                          i % 2 ? 'bg-slate-50/60' : 'bg-white'
                        } hover:bg-amber-50/60 ${editId === row.DoctorVisitId ? 'ring-2 ring-inset ring-amber-300' : ''}`}
                      >
                        <td className="whitespace-nowrap px-2.5 py-1.5">
                          <span className="inline-flex gap-1">
                            <button
                              type="button"
                              title="View"
                              onClick={() => setViewRow(row)}
                              className="rounded-lg p-1.5 text-cyan-500 transition-all hover:bg-cyan-50"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Edit"
                              onClick={() => startEdit(row)}
                              className="rounded-lg p-1.5 text-violet-500 transition-all hover:bg-violet-50"
                            >
                              <PencilLine className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Delete"
                              onClick={() => setConfirmId(row.DoctorVisitId)}
                              className="rounded-lg p-1.5 text-rose-500 transition-all hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Send WhatsApp"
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
                        <td className="px-2.5 py-1.5 font-bold text-slate-800">
                          {row.DoctorName ?? '-'}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-slate-600">
                          {num(row.Rate).toFixed(2)}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-slate-600">
                          {num(row.NoOfVisit)}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono font-black tabular-nums text-slate-800">
                          ₹{money(num(row.Amount))}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-emerald-700">
                          ₹{money(num(row.payAmount))}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 font-semibold tabular-nums text-slate-600">
                          {fmtDay(row.VisitDate)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 font-semibold tabular-nums text-slate-500">
                          {row.VisitTime || '--:--'}
                        </td>
                        <td className="px-2.5 py-1.5 font-semibold tabular-nums text-slate-500">
                          {row.UserId ?? '-'}
                        </td>
                        <td className="px-2.5 py-1.5 font-semibold text-slate-600">
                          {row.TypeOfVisit ?? '-'}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
              {visits.length > 0 && (
                <tfoot>
                  <tr className="bg-amber-50/80 text-[11px] font-black text-slate-700">
                    <td className="px-2.5 py-2" colSpan={4}>
                      Total
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums text-rose-700">
                      ₹{money(totalAmount)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums text-emerald-700">
                      ₹{money(totalPay)}
                    </td>
                    <td className="px-2.5 py-2" colSpan={4} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>

        {/* ── Advice + Procedure ── */}
        <section className="shrink-0 rounded-3xl border border-white bg-white p-4 shadow-[0_20px_60px_-28px_rgba(15,23,42,0.3)] sm:p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className={fieldLabel}>Advice</label>
              <textarea
                rows={2}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs font-semibold text-slate-800 shadow-sm outline-none transition-all focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100"
                value={adv1}
                onChange={(e) => setAdv1(e.target.value)}
                placeholder="Advice given to the patient"
              />
            </div>
            <div>
              <label className={fieldLabel}>Procedure</label>
              <textarea
                rows={2}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs font-semibold text-slate-800 shadow-sm outline-none transition-all focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100"
                value={adv2}
                onChange={(e) => setAdv2(e.target.value)}
                placeholder="Procedure performed"
              />
            </div>
          </div>
        </section>
      </div>

      {/* ── View modal ── */}
      {viewRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          onClick={() => setViewRow(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Doctor visit detail"
            className="rise-in w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 px-5 py-4 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-amber-500/30 blur-3xl" />
              </div>
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-500/30">
                    <Stethoscope className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h5 className="truncate text-[15px] font-black tracking-tight">Doctor Visit</h5>
                    <p className="truncate text-[11px] text-slate-300">
                      {viewRow.DoctorVisitId} · {viewRow.DoctorName ?? '-'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewRow(null)}
                  aria-label="Close"
                  className="shrink-0 rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="theme-scroll max-h-[60vh] space-y-1.5 overflow-y-auto p-5">
              {[
                { k: 'Visit ID', v: viewRow.DoctorVisitId, mono: true },
                { k: 'Admission No', v: viewRow.AdmitionId, mono: true },
                { k: 'Patient', v: viewRow.PatientName ?? '-' },
                { k: 'Doctor', v: viewRow.DoctorName ?? '-' },
                { k: 'Type of Visit', v: viewRow.TypeOfVisit ?? '-' },
                { k: 'Rate', v: money(num(viewRow.Rate)), mono: true },
                { k: 'No of Visit', v: String(num(viewRow.NoOfVisit)), mono: true },
                { k: 'Amount', v: money(num(viewRow.Amount)), mono: true },
                { k: 'Doc Pay Amt', v: money(num(viewRow.payAmount)), mono: true },
                { k: 'VUNIT', v: viewRow.VUNIT || '-' },
                { k: 'Package', v: viewRow.Package || '-' },
                { k: 'Date', v: fmtDay(viewRow.VisitDate) },
                { k: 'Time', v: viewRow.VisitTime || '--:--' },
                { k: 'Entry By', v: viewRow.UserId != null ? String(viewRow.UserId) : '-' },
                { k: 'Advice', v: viewRow.Adv1 || '-' },
                { k: 'Procedure', v: viewRow.Adv2 || '-' },
              ].map((f) => (
                <div
                  key={f.k}
                  className="flex items-start justify-between gap-3 rounded-xl bg-slate-50/70 px-3.5 py-2"
                >
                  <span className="text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
                    {f.k}
                  </span>
                  <span
                    className={`text-right text-[13px] font-bold text-slate-800 ${
                      f.mono ? 'font-mono tabular-nums' : ''
                    }`}
                  >
                    {f.v}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex gap-2.5 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
              <button
                type="button"
                onClick={() => {
                  const target = viewRow
                  setViewRow(null)
                  startEdit(target)
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-violet-500 to-purple-500 py-2.5 text-[13px] font-black text-white shadow-lg shadow-violet-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
              >
                <PencilLine className="h-4 w-4" /> Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = viewRow
                  setViewRow(null)
                  void sendWhatsApp(target)
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 py-2.5 text-[13px] font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
              >
                <Send className="h-4 w-4" /> WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete confirm ── */}
      {confirmId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Confirm delete"
            className="rise-in w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl"
          >
            <div className="px-6 pt-6 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
                <AlertTriangle className="h-6 w-6" />
              </span>
              <h5 className="mt-3 text-[15px] font-black text-slate-900">Delete this visit?</h5>
              <p className="mt-1 text-[11px] font-semibold text-slate-500">
                {confirmId} will be removed permanently. This cannot be undone.
              </p>
            </div>
            <div className="flex gap-2.5 px-6 py-5">
              <button
                type="button"
                onClick={() => setConfirmId(null)}
                className="flex-1 rounded-2xl border border-slate-200 bg-white py-2.5 text-[13px] font-bold text-slate-600 transition-all hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => removeVisit(confirmId)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-rose-500 to-red-600 py-2.5 text-[13px] font-black text-white shadow-lg shadow-rose-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
              >
                <Trash2 className="h-4 w-4" /> Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
