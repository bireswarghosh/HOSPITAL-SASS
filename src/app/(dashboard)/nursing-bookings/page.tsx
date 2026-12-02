'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  BadgeCheck,
  Ban,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  HeartPulse,
  IndianRupee,
  Package,
  Pencil,
  Phone,
  PlayCircle,
  Plus,
  Search,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Booking = {
  id: number
  nursing_package_id: number
  patient_id: number | null
  admition_id: string | null
  start_date: string
  end_date: string
  existing_patient: string
  patient_name: string | null
  phone_number: string | null
  email: string | null
  gender: string | null
  age: number | null
  address: string | null
  status: string | null
  advance_booking: string | number | null
  transaction_id: string | null
  /** Booking creation timestamp - drives the header trend chart. */
  createdAt?: string | null
  updatedAt?: string | null
  payment_method?: string | null
  payment_status?: string | null
  notes?: string | null
  appointment_booking_app_nursing_packages?: {
    package_name: string
    price: string | number | null
    appointment_booking_app_nursing_category?: { name: string }
  } | null
}

type Pkg = { id: number; package_name: string; price: string | number | null }
type NurseOption = {
  NurseId: number
  Nurse: string | null
  phone_number: string | null
  qualification: string | null
  status: string | null
}
type BookingPatient = {
  id: number
  fullName: string
  email: string | null
  mobileNo: string
  gender: string | null
  age: number | null
}

const EMPTY_FORM = {
  nursing_package_id: '',
  patient_id: '',
  existing_patient: 'no',
  admition_id: '',
  patient_name: '',
  phone_number: '',
  email: '',
  gender: '',
  age: '',
  address: '',
  start_date: '',
  end_date: '',
  advance_booking: '',
  transaction_id: '',
  status: 'pending',
}

type StatusKey = 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled'

const STATUS_META: Record<StatusKey, { label: string; pill: string; dot: string; icon: string; chipActive: string }> = {
  pending: {
    label: 'Pending',
    pill: 'border-amber-300 bg-amber-50 text-amber-700',
    dot: 'bg-amber-500',
    icon: 'text-amber-300',
    chipActive: 'border-amber-400/70 bg-amber-400/15 shadow-lg shadow-amber-500/20',
  },
  confirmed: {
    label: 'Confirmed',
    pill: 'border-sky-300 bg-sky-50 text-sky-700',
    dot: 'bg-sky-500',
    icon: 'text-sky-300',
    chipActive: 'border-sky-400/70 bg-sky-400/15 shadow-lg shadow-sky-500/20',
  },
  in_progress: {
    label: 'In Progress',
    pill: 'border-cyan-300 bg-cyan-50 text-cyan-700',
    dot: 'bg-cyan-500',
    icon: 'text-cyan-300',
    chipActive: 'border-cyan-400/70 bg-cyan-400/15 shadow-lg shadow-cyan-500/20',
  },
  completed: {
    label: 'Completed',
    pill: 'border-emerald-300 bg-emerald-50 text-emerald-700',
    dot: 'bg-emerald-500',
    icon: 'text-emerald-300',
    chipActive: 'border-emerald-400/70 bg-emerald-400/15 shadow-lg shadow-emerald-500/20',
  },
  cancelled: {
    label: 'Cancelled',
    pill: 'border-red-300 bg-red-50 text-red-600',
    dot: 'bg-red-500',
    icon: 'text-red-300',
    chipActive: 'border-red-400/70 bg-red-400/15 shadow-lg shadow-red-500/20',
  },
}

const STATUS_ICON: Record<StatusKey, typeof Clock> = {
  pending: Clock,
  confirmed: CheckCircle2,
  in_progress: PlayCircle,
  completed: BadgeCheck,
  cancelled: Ban,
}

function normStatus(s: string | null | undefined): StatusKey {
  const v = (s ?? 'pending').toLowerCase()
  return (['pending', 'confirmed', 'in_progress', 'completed', 'cancelled'] as const).includes(v as StatusKey)
    ? (v as StatusKey)
    : 'pending'
}

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100'
const labelClass = 'mb-1 block text-[11px] font-bold tracking-wide text-slate-500 uppercase'

function dayOf(iso: string | null): string {
  if (!iso) return '—'
  return iso.slice(0, 10).split('-').reverse().join('/')
}

function durationDays(start: string | null, end: string | null): string | null {
  if (!start || !end) return null
  const s = new Date(start.slice(0, 10)).getTime()
  const e = new Date(end.slice(0, 10)).getTime()
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return null
  const d = Math.round((e - s) / 86400000) + 1
  return `${d} day${d === 1 ? '' : 's'}`
}

function money(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === '') return '0'
  const n = Number(v)
  return Number.isFinite(n) ? n.toLocaleString('en-IN') : String(v)
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

/* ── header analytics ─────────────────────────────────────────────────────── */

/** Tiny area chart (7-day booking trend) drawn inline - no chart library. */
function TrendArea({ data }: { data: { label: string; count: number }[] }) {
  const w = 220
  const h = 54
  const pad = 4
  const max = Math.max(1, ...data.map((d) => d.count))
  const stepX = data.length > 1 ? (w - pad * 2) / (data.length - 1) : 0
  const points = data.map((d, i) => {
    const x = pad + i * stepX
    const y = h - pad - (d.count / max) * (h - pad * 2)
    return { x, y, ...d }
  })
  const line = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const area = `${pad},${h - pad} ${line} ${(pad + (data.length - 1) * stepX).toFixed(1)},${h - pad}`
  return (
    <div className="min-w-0">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full" role="img" aria-label="Bookings in the last 7 days">
        <defs>
          <linearGradient id="nurseTrendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <polygon points={area} fill="url(#nurseTrendFill)" />
        <polyline
          points={line}
          fill="none"
          stroke="#5eead4"
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {points.map((p) => (
          <circle key={p.x} cx={p.x} cy={p.y} r={p.count > 0 ? 2.1 : 1.4} fill={p.count > 0 ? '#99f6e4' : '#334155'} />
        ))}
      </svg>
      <div className="mt-0.5 flex justify-between text-[8.5px] font-black uppercase tracking-wider text-slate-400">
        {data.map((d) => (
          <span key={d.label} className={d.count > 0 ? 'text-teal-200' : ''}>
            {d.label}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Status donut with a centre total. */
function StatusDonut({ mix, total }: { mix: { key: StatusKey; count: number }[]; total: number }) {
  const r = 26
  const c = 2 * Math.PI * r
  const colors: Record<StatusKey, string> = {
    pending: '#fbbf24',
    confirmed: '#38bdf8',
    in_progress: '#a78bfa',
    completed: '#34d399',
    cancelled: '#fb7185',
  }
  let offset = 0
  return (
    <svg viewBox="0 0 72 72" className="h-[72px] w-[72px] shrink-0" role="img" aria-label="Status distribution">
      <circle cx="36" cy="36" r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="9" />
      {total > 0 &&
        mix.map((s) => {
          const len = (s.count / total) * c
          const dash = `${Math.max(0, len - 1.5)} ${c - Math.max(0, len - 1.5)}`
          const el = (
            <circle
              key={s.key}
              cx="36"
              cy="36"
              r={r}
              fill="none"
              stroke={colors[s.key]}
              strokeWidth="9"
              strokeDasharray={dash}
              strokeDashoffset={-offset}
              strokeLinecap="round"
              transform="rotate(-90 36 36)"
            />
          )
          offset += len
          return el
        })}
      <text x="36" y="34" textAnchor="middle" className="fill-white" style={{ fontSize: 13, fontWeight: 900 }}>
        {total}
      </text>
      <text x="36" y="45" textAnchor="middle" fill="#94a3b8" style={{ fontSize: 6.5, fontWeight: 800 }}>
        BOOKINGS
      </text>
    </svg>
  )
}

export default function NursingBookingsPage() {  const [rows, setRows] = useState<Booking[]>([])
  const [packages, setPackages] = useState<Pkg[]>([])
  const [patients, setPatients] = useState<BookingPatient[]>([])
  const [patientPage, setPatientPage] = useState(1)
  const [patientPages, setPatientPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | StatusKey>('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editItem, setEditItem] = useState<Booking | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const [nurses, setNurses] = useState<NurseOption[]>([])
  const [assignItem, setAssignItem] = useState<Booking | null>(null)
  const [assignSaving, setAssignSaving] = useState(false)
  const [assignForm, setAssignForm] = useState({
    nurse_id: '',
    nurse_phone: '',
    paid: '0',
    method: 'Online / UPI',
    transaction_id: '',
    notes: '',
  })

  const load = useCallback(async (from?: string, to?: string) => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (from && to) {
        params.set('fromDate', from)
        params.set('toDate', to)
      }
      const q = params.toString()
      const [r, p] = await Promise.all([
        fetch(`/api/nursing-bookings${q ? `?${q}` : ''}`, { cache: 'no-store' }).then((x) => x.json()),
        fetch('/api/nursing/packages', { cache: 'no-store' }).then((x) => x.json()),
      ])
      if (!r.success) throw new Error(r.message ?? 'Failed to load bookings')
      setRows((r.bookings ?? []) as Booking[])
      if (p.success) setPackages((p.packages ?? []) as Pkg[])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load bookings')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadPatients = useCallback(async (page: number) => {
    try {
      const r = await fetch(`/api/booking-patients?page=${page}&limit=10`, { cache: 'no-store' }).then((x) => x.json())
      if (r.success) {
        setPatients((r.data ?? []) as BookingPatient[])
        setPatientPages(r.pagination?.totalPages ?? 1)
      }
    } catch {
      setPatients([])
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  useEffect(() => {
    fetch('/api/nurses?limit=200', { cache: 'no-store' })
      .then((x) => x.json())
      .then((r) => {
        if (r.success) setNurses((r.data ?? []) as NurseOption[])
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (modalOpen && !editItem) void loadPatients(patientPage)
  }, [modalOpen, patientPage, editItem, loadPatients])

  const counts = useMemo(() => {
    const c: Record<StatusKey, number> = { pending: 0, confirmed: 0, in_progress: 0, completed: 0, cancelled: 0 }
    for (const b of rows) c[normStatus(b.status)] += 1
    return c
  }, [rows])

  const totalAdvance = useMemo(
    () => rows.reduce((sum, b) => sum + (Number(b.advance_booking) || 0), 0),
    [rows]
  )

  /**
   * Header analytics: bookings per day for the last 7 days and the status mix.
   * Bookings carry `createdAt`, so a booking is counted on the day it was made
   * (not the care start date).
   */
  const trend = useMemo(() => {
    // Anchor the window on today, unless every booking is older - then anchor on
    // the most recent booking so the chart is not a flat zero line.
    const today = new Date()
    let anchor = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    const latest = rows.reduce<number>((max, b) => {
      const t = b.createdAt ? new Date(b.createdAt).getTime() : NaN
      return Number.isFinite(t) && t > max ? t : max
    }, 0)
    if (latest > 0) {
      const latestDay = new Date(latest)
      const normalized = new Date(latestDay.getFullYear(), latestDay.getMonth(), latestDay.getDate())
      const sixDaysAgo = new Date(anchor)
      sixDaysAgo.setDate(sixDaysAgo.getDate() - 6)
      if (normalized < sixDaysAgo) anchor = normalized
    }

    const days: { label: string; key: string; count: number; advance: number }[] = []
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - i)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      days.push({
        key,
        label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        count: 0,
        advance: 0,
      })
    }
    const index = new Map(days.map((d, i) => [d.key, i]))
    for (const b of rows) {
      const raw = b.createdAt ?? b.start_date
      if (!raw) continue
      const key = String(raw).slice(0, 10)
      const at = index.get(key)
      if (at === undefined) continue
      days[at].count += 1
      days[at].advance += Number(b.advance_booking) || 0
    }
    return days
  }, [rows])

  const statusMix = useMemo(
    () =>
      (Object.keys(STATUS_META) as StatusKey[])
        .map((key) => ({ key, meta: STATUS_META[key], count: counts[key] }))
        .filter((s) => s.count > 0),
    [counts]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((b) => {
      if (statusFilter !== 'all' && normStatus(b.status) !== statusFilter) return false
      if (!q) return true
      return [b.patient_name ?? '', b.phone_number ?? '', b.transaction_id ?? '', b.appointment_booking_app_nursing_packages?.package_name ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [rows, search, statusFilter])

  const pickPatient = (id: string) => {
    const p = patients.find((x) => x.id === Number(id))
    setForm((f) => ({ ...f, patient_id: id }))
    if (!p) return
    setForm((f) => ({
      ...f,
      patient_name: p.fullName,
      phone_number: p.mobileNo ?? '',
      email: p.email ?? '',
      gender: p.gender ?? '',
      age: p.age === null || p.age === undefined ? '' : String(p.age),
    }))
  }

  const openAssign = (b: Booking) => {
    setAssignItem(b)
    setAssignForm({
      nurse_id: '',
      nurse_phone: '',
      paid: String(Number(b.advance_booking || 0)),
      method: b.payment_method || 'Online / UPI',
      transaction_id: '',
      notes: b.notes || '',
    })
  }

  const submitAssign = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!assignItem || assignSaving) return
    if (!assignForm.nurse_id) {
      setError('Select a caregiver / nurse')
      return
    }
    setAssignSaving(true)
    try {
      const nurse = nurses.find((n) => String(n.NurseId) === assignForm.nurse_id)
      const r = await fetch(`/api/nursing-bookings/${assignItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assigned_nurse_id: Number(assignForm.nurse_id),
          assigned_nurse_name: nurse?.Nurse || '',
          assigned_nurse_phone: assignForm.nurse_phone,
          advance_booking: Number(assignForm.paid) || 0,
          payment_status: 'paid',
          payment_method: assignForm.method,
          transaction_id: assignForm.transaction_id,
          notes: assignForm.notes,
          status: 'confirmed',
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to assign nurse')
      setAssignItem(null)
      await load(fromDate || undefined, toDate || undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign nurse')
    } finally {
      setAssignSaving(false)
    }
  }

  const printReceipt = (b: Booking) => {
    const fee = Number(b.appointment_booking_app_nursing_packages?.price || 0)
    const w = window.open('', '', 'width=720,height=900')
    if (!w) return
    w.document.write(`<html><head><title>Nursing Receipt #${b.id}</title><style>
      *{-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{size:A5;margin:8mm}
      body{font-family:'Segoe UI',Arial,sans-serif;color:#1e293b;font-size:11px;margin:0}
      .head{display:flex;justify-content:space-between;border-bottom:3px solid #0d9488;padding-bottom:8px}
      .name{font-size:18px;font-weight:900;color:#0f766e}.muted{color:#64748b;font-size:9px;line-height:1.5}
      .badge{display:inline-block;background:#0d9488;color:#fff;border-radius:999px;padding:3px 10px;font-size:9px;font-weight:800}
      .title{background:#0f766e;color:#fff;text-align:center;font-weight:900;letter-spacing:3px;padding:5px;border-radius:5px;margin:10px 0}
      .box{border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;margin-top:8px}
      .row{display:flex;justify-content:space-between;padding:3px 0;border-bottom:1px dashed #e2e8f0}.row:last-child{border-bottom:0}
      .lbl{color:#64748b}.val{font-weight:700;text-align:right}
      .amount{margin-top:10px;border:2px solid #0d9488;border-radius:10px;padding:8px;background:#f0fdfa;text-align:center}
      .amt{font-size:22px;font-weight:900;color:#0f766e}.foot{margin-top:14px;display:flex;justify-content:space-between;border-top:1px solid #e2e8f0;padding-top:6px;font-size:8px;color:#94a3b8}
      .sign{margin-top:20px;text-align:center;border-top:1px solid #334155;width:170px;margin-left:auto;font-size:9px;font-weight:700;padding-top:2px}
    </style></head><body>
      <div class="head"><div><div class="name">LORDS HEALTH CARE</div><div class="muted">13/3, Kona Expressway, Shibpur, Howrah-711102<br/>Emergency: 8272904444 | Toll Free: 1800-309-0895</div></div>
      <div style="text-align:right"><span class="badge">NURSING RECEIPT</span><div style="margin-top:5px;font-weight:800">NUR-REC-${String(b.id).padStart(5, '0')}</div><div class="muted">${new Date().toLocaleString('en-IN')}</div></div></div>
      <div class="title">NURSING CARE MONEY RECEIPT</div>
      <div class="box">
        <div class="row"><span class="lbl">Patient / Caller</span><span class="val">${b.patient_name || '—'}</span></div>
        <div class="row"><span class="lbl">Phone</span><span class="val">${b.phone_number || '—'}</span></div>
        <div class="row"><span class="lbl">Package</span><span class="val">${b.appointment_booking_app_nursing_packages?.package_name || 'Nursing Care'}</span></div>
        <div class="row"><span class="lbl">Care Period</span><span class="val">${dayOf(b.start_date)} → ${dayOf(b.end_date)}</span></div>
        <div class="row"><span class="lbl">Status</span><span class="val">${(b.status || 'pending').toUpperCase()}</span></div>
      </div>
      <div class="amount"><div class="muted" style="letter-spacing:2px;font-weight:800">AMOUNT RECEIVED</div><div class="amt">Rs. ${fee.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</div><div class="muted">${b.payment_method || 'Cash'}</div></div>
      <div class="foot"><span>Computer-generated receipt.</span><span>LORDS HEALTH CARE</span></div>
      <div class="sign">Authorized Billing Officer</div>
      <script>window.onload=()=>window.print()</script></body></html>`)
    w.document.close()
  }

  const openAdd = () => {
    setEditItem(null)
    setForm(EMPTY_FORM)
    setPatientPage(1)
    setModalOpen(true)
  }

  const openEdit = (b: Booking) => {
    setEditItem(b)
    setForm({
      nursing_package_id: String(b.nursing_package_id),
      patient_id: b.patient_id === null ? '' : String(b.patient_id),
      existing_patient: b.existing_patient || 'no',
      admition_id: b.admition_id ?? '',
      patient_name: b.patient_name ?? '',
      phone_number: b.phone_number ?? '',
      email: b.email ?? '',
      gender: b.gender ?? '',
      age: b.age === null || b.age === undefined ? '' : String(b.age),
      address: b.address ?? '',
      start_date: (b.start_date ?? '').slice(0, 10),
      end_date: (b.end_date ?? '').slice(0, 10),
      advance_booking: b.advance_booking === null || b.advance_booking === undefined ? '' : String(b.advance_booking),
      transaction_id: b.transaction_id ?? '',
      status: b.status || 'pending',
    })
    setModalOpen(true)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    if (!form.nursing_package_id || !form.start_date || !form.end_date) {
      setError('Please fill in Package, Start Date, and End Date')
      return
    }
    if (form.existing_patient === 'no') {
      if (!form.patient_name.trim() || !form.phone_number.trim() || !form.email.trim() || !form.gender || !form.age.trim() || !form.address.trim()) {
        setError('Please fill in all patient details')
        return
      }
    }
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const payload = {
        nursing_package_id: Number(form.nursing_package_id),
        patient_id: form.patient_id ? Number(form.patient_id) : null,
        existing_patient: form.existing_patient,
        admition_id: form.admition_id.trim() || null,
        patient_name: form.patient_name.trim(),
        phone_number: form.phone_number.trim(),
        email: form.email.trim(),
        gender: form.gender,
        age: form.age.trim() === '' ? null : Number(form.age),
        address: form.address.trim(),
        start_date: form.start_date,
        end_date: form.end_date,
        advance_booking: form.advance_booking.trim() === '' ? 0 : Number(form.advance_booking),
        transaction_id: form.transaction_id.trim() || null,
        status: form.status,
      }
      const url = editItem ? `/api/nursing-bookings/${editItem.id}` : '/api/nursing-bookings'
      const r = await fetch(url, {
        method: editItem ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to save')
      setNotice('Saved successfully')
      setModalOpen(false)
      await load(fromDate || undefined, toDate || undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (b: Booking) => {
    if (!(await swalConfirm('Delete this booking?'))) return
    setError(null)
    setNotice(null)
    try {
      const r = await fetch(`/api/nursing-bookings/${b.id}`, { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Delete failed')
      setNotice('Deleted')
      await load(fromDate || undefined, toDate || undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const applyFilter = () => {
    if ((fromDate && !toDate) || (!fromDate && toDate)) {
      setError('Select both From and To dates, or clear them')
      return
    }
    void load(fromDate || undefined, toDate || undefined)
  }

  const clearFilter = () => {
    setFromDate('')
    setToDate('')
    setStatusFilter('all')
    void load()
  }

  return (
    <div className="space-y-5" style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}>
      {error ? (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg px-2 hover:bg-red-100">✕</button>
        </div>
      ) : null}
      {notice ? (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">
          {notice}
          <button onClick={() => setNotice(null)} className="rounded-lg px-2 hover:bg-emerald-100">✕</button>
        </div>
      ) : null}

      {/* Hero header */}
      <div className="relative overflow-hidden rounded-3xl bg-[#031716] p-6 text-white shadow-xl shadow-teal-950/30 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-teal-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-emerald-500/30" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal-400/70 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-center gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 via-emerald-500 to-cyan-400 shadow-lg shadow-teal-500/40">
              <HeartPulse className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.28em] text-teal-300">Booking App</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">
                Nursing{' '}
                <span className="bg-gradient-to-r from-teal-300 via-emerald-300 to-cyan-300 bg-clip-text text-transparent">
                  Bookings
                </span>
              </h1>
              <p className="mt-1 text-[13px] text-slate-300">
                {loading ? 'Syncing…' : `${rows.length} booking(s) · ₹${money(totalAdvance)} advance collected`}
              </p>
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-stretch gap-2">
            {(Object.keys(STATUS_META) as StatusKey[]).map((key) => {
              const meta = STATUS_META[key]
              const Icon = STATUS_ICON[key]
              const isActive = statusFilter === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(isActive ? 'all' : key)}
                  title={`Show only ${meta.label} bookings`}
                  className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-left backdrop-blur transition-all active:scale-[0.98] ${
                    isActive
                      ? meta.chipActive
                      : 'border-white/10 bg-white/[0.06] hover:bg-white/[0.10]'
                  }`}
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] ${meta.icon}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="block text-lg leading-none font-black tabular-nums text-white">
                      {loading ? '…' : counts[key].toLocaleString('en-IN')}
                    </span>
                    <span className="mt-1 block text-[10px] font-black tracking-[0.14em] text-slate-300 uppercase">
                      {meta.label}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* header analytics: trend + status mix + advance */}
        <div className="relative mt-4 grid gap-3 border-t border-white/10 pt-4 lg:grid-cols-[1.4fr_auto_auto]">
          <div className="rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5 backdrop-blur">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[9.5px] font-black uppercase tracking-[0.16em] text-slate-400">
                Bookings · last 7 days
              </span>
              <span className="rounded-full bg-teal-400/15 px-2 py-0.5 text-[10px] font-black text-teal-200 tabular-nums">
                {loading ? '…' : `${trend.reduce((s, d) => s + d.count, 0)} new`}
              </span>
            </div>
            <TrendArea data={trend} />
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5 backdrop-blur">
            <StatusDonut mix={statusMix} total={rows.length} />
            <div className="min-w-0 space-y-1">
              <p className="text-[9.5px] font-black uppercase tracking-[0.16em] text-slate-400">Status mix</p>
              <ul className="space-y-0.5">
                {statusMix.length === 0 ? (
                  <li className="text-[11px] font-semibold text-slate-400">No bookings yet</li>
                ) : (
                  statusMix.map((s) => (
                    <li key={s.key} className="flex items-center gap-1.5 text-[10.5px] font-bold text-slate-200">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{
                          background:
                            s.key === 'pending'
                              ? '#fbbf24'
                              : s.key === 'confirmed'
                                ? '#38bdf8'
                                : s.key === 'in_progress'
                                  ? '#a78bfa'
                                  : s.key === 'completed'
                                    ? '#34d399'
                                    : '#fb7185',
                        }}
                      />
                      <span className="truncate">{s.meta.label}</span>
                      <span className="ml-auto tabular-nums text-white">{s.count}</span>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>

          <div className="flex flex-col justify-center gap-1 rounded-2xl border border-white/10 bg-gradient-to-br from-teal-500/20 to-emerald-500/10 px-4 py-2.5 backdrop-blur">
            <p className="text-[9.5px] font-black uppercase tracking-[0.16em] text-teal-200">Advance collected</p>
            <p className="text-xl font-black tabular-nums text-white">₹{money(totalAdvance)}</p>
            <p className="text-[10px] font-bold text-slate-300">
              {loading ? 'syncing…' : `${rows.length} booking${rows.length === 1 ? '' : 's'} on file`}
            </p>
          </div>
        </div>

        <div className="relative mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, phone, package, transaction…"
              className="w-full rounded-xl border border-white/10 bg-white/[0.06] py-2 pl-10 pr-3 text-[13px] font-medium text-white shadow-sm outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:border-teal-400 focus:ring-4 focus:ring-teal-500/20"
            />
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur transition focus-within:border-teal-400 focus-within:ring-4 focus-within:ring-teal-500/20">
            <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="text-[11px] font-black uppercase text-slate-400">From</span>
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => setFromDate(e.target.value)}
              className="bg-transparent text-[12px] font-bold text-white outline-none [color-scheme:dark]"
            />
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur transition focus-within:border-teal-400 focus-within:ring-4 focus-within:ring-teal-500/20">
            <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="text-[11px] font-black uppercase text-slate-400">To</span>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => setToDate(e.target.value)}
              className="bg-transparent text-[12px] font-bold text-white outline-none [color-scheme:dark]"
            />
          </label>
          <button
            type="button"
            onClick={applyFilter}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.08] px-3.5 py-2 text-xs font-black text-white ring-1 ring-inset ring-white/20 transition-all hover:bg-white/[0.16] active:scale-[0.97]"
          >
            <Search className="h-3.5 w-3.5" /> Search
          </button>
          <button
            type="button"
            onClick={clearFilter}
            className="rounded-xl border border-white/20 bg-transparent px-3.5 py-2 text-xs font-bold text-slate-200 transition-colors hover:bg-white/10"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 px-4 py-2 text-xs font-black text-white shadow-lg shadow-teal-500/30 transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <Plus className="h-4 w-4" /> New Booking
          </button>
        </div>
      </div>

      {/* Bookings table */}
      <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-100" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-14 text-center">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-teal-500 to-emerald-400 text-white shadow-lg shadow-teal-500/30">
                <HeartPulse className="h-8 w-8" />
              </span>
              <p className="mt-3 text-sm font-black text-slate-800">No nursing bookings found</p>
              <p className="mt-0.5 text-xs text-slate-400">
                {statusFilter !== 'all' ? `No ${STATUS_META[statusFilter].label.toLowerCase()} bookings — try another status or ` : 'Try a different filter, or '}
                <button type="button" onClick={openAdd} className="font-bold text-teal-600 hover:underline">
                  add a new booking
                </button>
                .
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[1020px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] uppercase tracking-[0.14em] text-slate-400">
                  <th className="px-5 py-3.5 font-black">No</th>
                  <th className="px-4 py-3.5 font-black">Patient</th>
                  <th className="px-4 py-3.5 font-black">Package</th>
                  <th className="px-4 py-3.5 font-black">Care Period</th>
                  <th className="px-4 py-3.5 text-right font-black">Advance</th>
                  <th className="px-4 py-3.5 font-black">Transaction</th>
                  <th className="px-4 py-3.5 font-black">Status</th>
                  <th className="px-4 py-3.5 text-center font-black">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b, i) => {
                  const st = normStatus(b.status)
                  const meta = STATUS_META[st]
                  const days = durationDays(b.start_date, b.end_date)
                  return (
                    <tr key={b.id} className="group border-b border-slate-50 transition-colors last:border-0 hover:bg-teal-50/50">
                      <td className="px-5 py-3.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-xs font-black tabular-nums text-slate-500 transition-colors group-hover:bg-teal-100 group-hover:text-teal-700">
                          {i + 1}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 via-emerald-500 to-cyan-400 text-[11px] font-black text-white shadow-md">
                            {initialsOf(b.patient_name || '?')}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-slate-900">{b.patient_name ?? '—'}</span>
                            <span className="flex items-center gap-1 text-xs text-slate-400">
                              <Phone className="h-3 w-3" />
                              <span className="font-mono">{b.phone_number ?? '—'}</span>
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="flex items-center gap-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600 ring-1 ring-inset ring-teal-600/10">
                            <Package className="h-4 w-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-slate-800">
                              {b.appointment_booking_app_nursing_packages?.package_name ?? 'N/A'}
                            </span>
                            {b.appointment_booking_app_nursing_packages?.appointment_booking_app_nursing_category?.name ? (
                              <span className="block truncate text-[11px] text-slate-400">
                                {b.appointment_booking_app_nursing_packages.appointment_booking_app_nursing_category.name}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                          <CalendarRange className="h-4 w-4 shrink-0 text-teal-500" />
                          <span className="tabular-nums">{dayOf(b.start_date)}</span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                          <span className="tabular-nums">{dayOf(b.end_date)}</span>
                        </span>
                        {days ? (
                          <span className="mt-1 inline-block rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-black text-teal-700 ring-1 ring-inset ring-teal-600/15">
                            {days}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-black tabular-nums text-slate-800">
                          <IndianRupee className="h-3.5 w-3.5 text-emerald-500" />
                          {money(b.advance_booking)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-mono text-xs text-slate-500">{b.transaction_id || '—'}</span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase ${meta.pill}`}>
                          <span className="relative flex h-1.5 w-1.5">
                            {st === 'pending' || st === 'in_progress' ? (
                              <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${meta.dot}`} />
                            ) : null}
                            <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                          </span>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <button type="button" onClick={() => openAssign(b)} title="Verify Full Payment & Assign Nurse (3-Tier WA)" className="rounded-lg border border-emerald-200 p-1.5 text-emerald-600 hover:bg-emerald-50">
                            <BadgeCheck className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => printReceipt(b)} title="Print Money Receipt & Invoice" className="rounded-lg border border-slate-300 p-1.5 text-slate-700 hover:bg-slate-100">
                            <Package className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => openEdit(b)}
                            title="Edit"
                            className="rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => void remove(b)}
                            title="Delete Booking"
                            className="rounded-lg border border-red-200 p-1.5 text-red-500 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-[13px]">
          <span className="flex items-center gap-1.5 font-semibold text-slate-500">
            <UserRound className="h-4 w-4 text-slate-400" />
            Showing <span className="font-black text-slate-800">{filtered.length}</span> of{' '}
            <span className="font-black text-slate-800">{rows.length}</span> booking(s)
            {statusFilter !== 'all' ? (
              <span className="ml-1 rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-black text-teal-700">
                {STATUS_META[statusFilter].label}
                <button type="button" onClick={() => setStatusFilter('all')} className="ml-1 hover:text-teal-900" title="Clear status filter">
                  ✕
                </button>
              </span>
            ) : null}
          </span>
          <span className="flex items-center gap-1 font-semibold text-slate-500">
            <IndianRupee className="h-4 w-4 text-slate-400" />
            Total advance: <span className="font-black text-slate-800">₹{money(totalAdvance)}</span>
          </span>
        </div>
      </div>

      {assignItem ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setAssignItem(null)} />
          <form onSubmit={submitAssign} className="relative flex max-h-[94vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-r from-emerald-600 to-emerald-500 px-4 py-3 text-white">
              <h2 className="flex items-center gap-2 text-[13px] font-black"><HeartPulse className="h-4 w-4" /> Verify Full Payment &amp; Assign Nurse</h2>
              <button type="button" onClick={() => setAssignItem(null)} aria-label="Close" className="rounded-lg p-1.5 hover:bg-white/20"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[10.5px]">
                <div className="flex items-center justify-between"><b className="text-slate-800">{assignItem.patient_name || 'Patient'}</b><span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[8.5px] font-black text-white">Booking #{assignItem.id}</span></div>
                <p className="mt-1 text-slate-500">📞 {assignItem.phone_number || '—'} · 📦 {assignItem.appointment_booking_app_nursing_packages?.package_name || 'Nursing Care'}</p>
                <p className="text-slate-500">📅 {dayOf(assignItem.start_date)} → {dayOf(assignItem.end_date)}</p>
              </div>

              <div className="mb-3 rounded-xl border border-emerald-300 bg-emerald-50 p-2.5">
                <div className="mb-2 flex items-center justify-between"><span className="text-[9px] font-black uppercase tracking-wider text-emerald-900">🔒 Full Payment Verification</span><span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[8px] font-black text-white">100% Paid</span></div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block"><span className="mb-1 block text-[9px] font-bold text-slate-600">Amount Paid (₹) *</span><input type="number" required value={assignForm.paid} onChange={(e) => setAssignForm({ ...assignForm, paid: e.target.value })} className="h-8 w-full rounded-lg border border-emerald-500 bg-white px-2 text-[10.5px] font-black text-emerald-700 outline-none" /></label>
                  <label className="block"><span className="mb-1 block text-[9px] font-bold text-slate-600">Payment Method</span><select value={assignForm.method} onChange={(e) => setAssignForm({ ...assignForm, method: e.target.value })} className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] font-semibold outline-none"><option>Online / UPI</option><option>Card</option><option>Net Banking</option><option>Cash</option></select></label>
                  <label className="col-span-2 block"><span className="mb-1 block text-[9px] font-bold text-slate-600">Transaction ID</span><input value={assignForm.transaction_id} onChange={(e) => setAssignForm({ ...assignForm, transaction_id: e.target.value })} placeholder="UPI/Bank Txn Ref" className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] font-semibold outline-none" /></label>
                </div>
              </div>

              <label className="mb-2 block"><span className="mb-1 block text-[9px] font-bold text-slate-600">Select Caregiver / Nurse *</span>
                <select required value={assignForm.nurse_id} onChange={(e) => { const n = nurses.find((x) => String(x.NurseId) === e.target.value); setAssignForm({ ...assignForm, nurse_id: e.target.value, nurse_phone: n?.phone_number || assignForm.nurse_phone }) }} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold outline-none focus:border-emerald-400 focus:bg-white">
                  <option value="">— Choose Available Nurse —</option>
                  {nurses.map((n) => <option key={n.NurseId} value={n.NurseId}>{n.Nurse} ({n.phone_number || '—'}){n.qualification ? ` - ${n.qualification}` : ''} [{(n.status || 'available').toUpperCase()}]</option>)}
                </select>
              </label>

              <label className="mb-2 block"><span className="mb-1 block text-[9px] font-bold text-slate-600">Nurse Contact Mobile</span><input value={assignForm.nurse_phone} onChange={(e) => setAssignForm({ ...assignForm, nurse_phone: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" /></label>
              <label className="block"><span className="mb-1 block text-[9px] font-bold text-slate-600">Shift Notes</span><textarea rows={2} value={assignForm.notes} onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold outline-none focus:border-emerald-400 focus:bg-white" /></label>
            </div>
            <div className="flex shrink-0 justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
              <button type="button" onClick={() => setAssignItem(null)} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[11px] font-bold text-slate-600">Cancel</button>
              <button type="submit" disabled={assignSaving} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-[11px] font-black text-white disabled:opacity-50"><BadgeCheck className="h-3.5 w-3.5" /> {assignSaving ? 'Dispatching…' : 'Verify & Dispatch'}</button>
            </div>
          </form>
        </div>
      ) : null}

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <form
            onSubmit={save}
            className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl"
          >
            <div className="sticky top-0 flex items-center gap-3 bg-gradient-to-r from-teal-950 via-emerald-950 to-teal-950 px-5 py-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-emerald-400 text-white shadow">
                <HeartPulse className="h-4 w-4" />
              </span>
              <h2 className="min-w-0 flex-1 text-[12px] font-black tracking-wider text-white uppercase">
                {editItem ? 'Edit Nursing Booking' : 'Add New Nursing Booking'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
              {!editItem ? (
                <label className="block sm:col-span-2">
                  <span className={labelClass}>Select Patient (fills details)</span>
                  <select value={form.patient_id} onChange={(e) => pickPatient(e.target.value)} className={inputClass}>
                    <option value="">Select Patient</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>{p.fullName} - {p.mobileNo}</option>
                    ))}
                  </select>
                  <span className="mt-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                    <span>Page {patientPage} of {patientPages}</span>
                    <span className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={patientPage <= 1}
                        onClick={() => setPatientPage((p) => Math.max(1, p - 1))}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 disabled:opacity-40"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={patientPage >= patientPages}
                        onClick={() => setPatientPage((p) => p + 1)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 disabled:opacity-40"
                      >
                        Next
                      </button>
                    </span>
                  </span>
                </label>
              ) : null}
              <div className="flex gap-4 sm:col-span-2">
                {(['no', 'yes'] as const).map((v) => (
                  <label key={v} className="flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-slate-600">
                    <input
                      type="radio"
                      name="existing_patient"
                      checked={form.existing_patient === v}
                      onChange={() => setForm({ ...form, existing_patient: v })}
                      className="h-4 w-4 accent-teal-600"
                    />
                    {v === 'yes' ? 'Existing hospital patient' : 'New patient'}
                  </label>
                ))}
              </div>
              {form.existing_patient === 'yes' && !editItem ? (
                <label className="block sm:col-span-2">
                  <span className={labelClass}>Admission ID</span>
                  <input
                    value={form.admition_id}
                    onChange={(e) => setForm({ ...form, admition_id: e.target.value })}
                    maxLength={50}
                    placeholder="AdmitionId from the indoor register"
                    className={inputClass}
                  />
                </label>
              ) : null}
              <label className="block">
                <span className={labelClass}>Patient Name</span>
                <input value={form.patient_name} onChange={(e) => setForm({ ...form, patient_name: e.target.value })} maxLength={100} className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Phone Number</span>
                <input value={form.phone_number} onChange={(e) => setForm({ ...form, phone_number: e.target.value })} maxLength={20} className={inputClass} />
              </label>
              <label className="block sm:col-span-2">
                <span className={labelClass}>Address</span>
                <textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} rows={2} className={`${inputClass} resize-y`} />
              </label>
              <label className="block">
                <span className={labelClass}>Email</span>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} maxLength={100} className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Gender</span>
                <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className={inputClass}>
                  <option value="">Select Gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <label className="block">
                <span className={labelClass}>Age</span>
                <input type="number" min={0} value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Nursing Package</span>
                <select value={form.nursing_package_id} onChange={(e) => setForm({ ...form, nursing_package_id: e.target.value })} className={inputClass}>
                  <option value="">Select Package</option>
                  {packages.map((p) => (
                    <option key={p.id} value={p.id}>{p.package_name} - ₹{money(p.price)}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className={labelClass}>Start Date</span>
                <input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>End Date</span>
                <input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Advance Booking Amount</span>
                <input type="number" min={0} step="0.01" value={form.advance_booking} onChange={(e) => setForm({ ...form, advance_booking: e.target.value })} className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Transaction ID</span>
                <input value={form.transaction_id} onChange={(e) => setForm({ ...form, transaction_id: e.target.value })} maxLength={100} className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Status</span>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inputClass}>
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>
            </div>
            <div className="flex gap-2 border-t border-slate-100 p-4">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-500 px-4 py-2.5 text-sm font-black text-white shadow-md transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              >
                {saving ? 'Saving…' : editItem ? 'Update' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
