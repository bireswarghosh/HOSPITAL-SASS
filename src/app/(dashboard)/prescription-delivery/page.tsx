'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  FileText,
  Hospital,
  Pencil,
  Pill,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Delivery = {
  id: number
  patient_id: number
  name: string
  phone_number: string
  prescription_image: string | null
  delivery_type: string | null
  home_delivery_location: string | null
  home_delivery_address: string | null
  status: string | null
  appointment_booking_app_patient?: { fullName: string } | null
}

type PickerSource = 'app' | 'opd' | 'ipd' | 'diagnostic'

type PickerResult = {
  key: string
  source: PickerSource
  name: string
  phone: string
  age?: string
  gender?: string
  address?: string
  meta?: string
  appPatientId?: number
}

const PICKER_SOURCES: { key: PickerSource; label: string; hint: string }[] = [
  { key: 'app', label: 'App Customers', hint: 'Mobile app registrations' },
  { key: 'opd', label: 'OPD', hint: 'Out-patient visits' },
  { key: 'ipd', label: 'IPD', hint: 'Admitted patients' },
  { key: 'diagnostic', label: 'Diagnostics', hint: 'Lab & imaging bookings' },
]

const EMPTY_FORM = {
  patient_id: '',
  name: '',
  phone_number: '',
  delivery_type: 'home_delivery',
  home_delivery_location: '',
  home_delivery_address: '',
  status: 'pending',
}

type StatusKey = 'pending' | 'confirmed' | 'delivered' | 'cancelled'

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
  delivered: {
    label: 'Delivered',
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

function normStatus(s: string | null | undefined): StatusKey {
  const v = (s ?? 'pending').toLowerCase()
  return (['pending', 'confirmed', 'delivered', 'cancelled'] as const).includes(v as StatusKey)
    ? (v as StatusKey)
    : 'pending'
}

/** Local `YYYY-MM-DD` for date inputs (avoids UTC shifting the day). */
function todayStr(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

const FILTER_KEY = 'lords:prescription-delivery-filter'

type SavedFilter = {
  fromDate: string
  toDate: string
  search: string
  statusFilter: 'all' | StatusKey
}

function defaultFilter(): SavedFilter {
  const t = todayStr()
  return { fromDate: t, toDate: t, search: '', statusFilter: 'all' }
}

/** Last-used filter, so the list reopens exactly where the user left it. */
function loadSavedFilter(): SavedFilter {
  const fallback = defaultFilter()
  try {
    if (typeof window === 'undefined') return fallback
    const raw = window.localStorage.getItem(FILTER_KEY)
    if (!raw) return fallback
    const p = JSON.parse(raw) as Partial<SavedFilter>
    const date = (v: unknown): string =>
      typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''
    const st = p.statusFilter
    return {
      fromDate: date(p.fromDate) || fallback.fromDate,
      toDate: date(p.toDate) || fallback.toDate,
      search: typeof p.search === 'string' ? p.search.slice(0, 100) : '',
      statusFilter:
        st === 'pending' || st === 'confirmed' || st === 'delivered' || st === 'cancelled' ? st : 'all',
    }
  } catch {
    return fallback
  }
}

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100'
const labelClass = 'mb-1 block text-[11px] font-bold tracking-wide text-slate-500 uppercase'

function fileUrl(filename: string | null): string | null {
  if (!filename) return null
  return `/uploads/prescriptions/${filename}`
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function PrescriptionDeliveryPage() {
  const [initialFilter] = useState<SavedFilter>(loadSavedFilter)
  const [rows, setRows] = useState<Delivery[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [fromDate, setFromDate] = useState(initialFilter.fromDate)
  const [toDate, setToDate] = useState(initialFilter.toDate)
  const [search, setSearch] = useState(initialFilter.search)
  const [statusFilter, setStatusFilter] = useState<'all' | StatusKey>(initialFilter.statusFilter)
  const [datePreset, setDatePreset] = useState('today')
  const [reportOpen, setReportOpen] = useState(false)
  const [receiptItem, setReceiptItem] = useState<Delivery | null>(null)
  const [listPage, setListPage] = useState(1)
  const [listPageSize, setListPageSize] = useState(10)

  const [modalOpen, setModalOpen] = useState(false)
  const [editItem, setEditItem] = useState<Delivery | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [selectedPatientSource, setSelectedPatientSource] = useState('')

  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerSource, setPickerSource] = useState<PickerSource>('app')
  const [pickerQuery, setPickerQuery] = useState('')
  const [pickerResults, setPickerResults] = useState<PickerResult[]>([])
  const [pickerLoading, setPickerLoading] = useState(false)

  // Remember the filter across navigation and refresh — never reset it silently.
  useEffect(() => {
    try {
      window.localStorage.setItem(FILTER_KEY, JSON.stringify({ fromDate, toDate, search, statusFilter }))
    } catch {
      /* storage unavailable (private mode) — the list still works */
    }
  }, [fromDate, toDate, search, statusFilter])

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
      const r = await fetch(`/api/prescription-deliveries${q ? `?${q}` : ''}`, { cache: 'no-store' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to load deliveries')
      setRows((r.deliveries ?? []) as Delivery[])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load deliveries')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // First paint uses the remembered (or today-default) filter above.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(initialFilter.fromDate, initialFilter.toDate)
  }, [load, initialFilter])

  const loadPicker = useCallback(async (source: PickerSource, query: string, signal: AbortSignal) => {
    setPickerLoading(true)
    try {
      let results: PickerResult[] = []
      const q = query.trim()
      const qs = q ? `&search=${encodeURIComponent(q)}` : ''
      if (source === 'app') {
        const r = await fetch(`/api/booking-patients?page=1&limit=25${q ? `&q=${encodeURIComponent(q)}` : ''}`, {
          cache: 'no-store',
          signal,
        }).then((x) => x.json())
        results = (r.data ?? []).map((p: Record<string, unknown>) => ({
          key: `app-${p.id}`,
          source: 'app' as const,
          name: String(p.fullName ?? ''),
          phone: String(p.mobileNo ?? ''),
          gender: p.gender ? String(p.gender) : undefined,
          age: p.age != null ? String(p.age) : undefined,
          meta: p.email ? `App · ${String(p.email)}` : 'App customer',
          appPatientId: Number(p.id),
        }))
      } else if (source === 'opd') {
        const r = await fetch(`/api/patient-visits?page=1&limit=50${qs}`, { cache: 'no-store', signal }).then((x) => x.json())
        const seen = new Set<string>()
        results = (r.data ?? [])
          .filter((v: Record<string, unknown>) => {
            const name = String(v.PatientName ?? '')
            if (!name) return false
            const key = String(v.RegistrationId ?? v.PatientRegNo ?? v.id ?? name)
            if (seen.has(key)) return false
            seen.add(key)
            return true
          })
          .map((v: Record<string, unknown>) => ({
            key: `opd-${String(v.PatientRegNo ?? v.RegistrationId ?? v.id)}`,
            source: 'opd' as const,
            name: String(v.PatientName ?? ''),
            phone: String(v.PatientPhoneNo ?? ''),
            gender: v.PatientSex ? String(v.PatientSex) : undefined,
            age: v.PatientAge != null ? String(v.PatientAge) : undefined,
            meta: `OPD visit${v.DoctorName ? ` · ${String(v.DoctorName)}` : ''}`,
          }))
      } else if (source === 'ipd') {
        const r = await fetch(`/api/admissions?page=1&limit=50${qs}`, { cache: 'no-store', signal }).then((x) => x.json())
        const seen = new Set<string>()
        results = (r.data ?? [])
          .filter((a: Record<string, unknown>) => {
            const key = String(a.AdmitionId ?? a.AdmitionNo ?? a.PatientName ?? '')
            if (!a.PatientName || seen.has(key)) return false
            seen.add(key)
            return true
          })
          .map((a: Record<string, unknown>) => ({
            key: `ipd-${String(a.AdmitionId ?? a.AdmitionNo ?? Math.random())}`,
            source: 'ipd' as const,
            name: String(a.PatientName ?? ''),
            phone: String(a.PhoneNo ?? ''),
            gender: a.Sex ? String(a.Sex) : undefined,
            age: a.Age != null ? String(a.Age) : undefined,
            address: a.Add1 ? String(a.Add1) : undefined,
            meta: `IPD${a.Bed ? ` · Bed ${String(a.Bed)}` : ''}${a.DepartmentName ? ` · ${String(a.DepartmentName)}` : ''}`,
          }))
      } else {
        const r = await fetch(`/api/v1/diagnostic-bookings?${qs.replace('&', '')}`, { cache: 'no-store', signal }).then((x) => x.json())
        const seen = new Set<string>()
        results = (r.bookings ?? [])
          .filter((b: Record<string, unknown>) => {
            if (!b.name) return false
            const key = String(b.patient_id ?? b.phone ?? b.id)
            if (seen.has(key)) return false
            seen.add(key)
            return true
          })
          .map((b: Record<string, unknown>) => ({
            key: `diag-${String(b.patient_id ?? b.id)}`,
            source: 'diagnostic' as const,
            name: String(b.name ?? ''),
            phone: String(b.phone ?? ''),
            meta: `Diagnostics${b.test_name ? ` · ${String(b.test_name)}` : ''}`,
            appPatientId: b.patient_id != null ? Number(b.patient_id) : undefined,
          }))
      }
      if (!signal.aborted) setPickerResults(results)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setPickerResults([])
    } finally {
      if (!signal.aborted) setPickerLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!pickerOpen) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadPicker(pickerSource, pickerQuery, controller.signal)
    }, 250)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [pickerOpen, pickerSource, pickerQuery, loadPicker])

  const choosePickerResult = (r: PickerResult) => {
    setForm((prev) => ({
      ...prev,
      patient_id: r.appPatientId ? String(r.appPatientId) : '',
      name: r.name,
      phone_number: r.phone,
      home_delivery_address: prev.home_delivery_address || r.address || '',
    }))
    setSelectedPatientSource(PICKER_SOURCES.find((s) => s.key === r.source)?.label ?? '')
    setPickerOpen(false)
  }

  const counts = useMemo(() => {
    const c: Record<StatusKey, number> = { pending: 0, confirmed: 0, delivered: 0, cancelled: 0 }
    for (const d of rows) c[normStatus(d.status)] += 1
    return c
  }, [rows])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((d) => {
      if (statusFilter !== 'all' && normStatus(d.status) !== statusFilter) return false
      if (!q) return true
      return [d.name, d.phone_number, d.home_delivery_location ?? '', d.home_delivery_address ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [rows, search, statusFilter])

  const openAdd = () => {
    setEditItem(null)
    setForm(EMPTY_FORM)
    setFile(null)
    setSelectedPatientSource('')
    setPickerQuery('')
    setModalOpen(true)
  }

  const openEdit = (d: Delivery) => {
    setEditItem(d)
    setForm({
      patient_id: String(d.patient_id),
      name: d.name,
      phone_number: d.phone_number,
      delivery_type: d.delivery_type || 'home_delivery',
      home_delivery_location: d.home_delivery_location ?? '',
      home_delivery_address: d.home_delivery_address ?? '',
      status: d.status || 'pending',
    })
    setSelectedPatientSource('Existing patient')
    setFile(null)
    setModalOpen(true)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const fd = new FormData()
      fd.append('patient_id', form.patient_id)
      fd.append('name', form.name.trim())
      fd.append('phone_number', form.phone_number.trim())
      fd.append('delivery_type', form.delivery_type)
      fd.append('home_delivery_location', form.home_delivery_location.trim())
      fd.append('home_delivery_address', form.home_delivery_address.trim())
      fd.append('status', form.status)
      if (file) fd.append('prescription_image', file)
      const url = editItem ? `/api/prescription-deliveries/${editItem.id}` : '/api/prescription-deliveries'
      const r = await fetch(url, { method: editItem ? 'PUT' : 'POST', body: fd }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to save')
      setNotice(editItem ? 'Delivery updated successfully' : 'Delivery created successfully')
      setModalOpen(false)
      await load(fromDate || undefined, toDate || undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (d: Delivery) => {
    if (!(await swalConfirm('Are you sure you want to delete this delivery?'))) return
    setError(null)
    setNotice(null)
    try {
      const r = await fetch(`/api/prescription-deliveries/${d.id}`, { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Delete failed')
      setNotice('Deleted successfully')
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

  const shiftDate = (days: number) => {
    const d = new Date()
    d.setDate(d.getDate() + days)
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${d.getFullYear()}-${m}-${day}`
  }

  const applyPreset = (preset: string) => {
    setDatePreset(preset)
    setListPage(1)
    const today = todayStr()
    if (preset === 'today') {
      setFromDate(today)
      setToDate(today)
      void load(today, today)
    } else if (preset === 'yesterday') {
      const y = shiftDate(-1)
      setFromDate(y)
      setToDate(y)
      void load(y, y)
    } else if (preset === 'week') {
      const w = shiftDate(-7)
      setFromDate(w)
      setToDate(today)
      void load(w, today)
    } else if (preset === 'month') {
      const d = new Date()
      const first = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
      setFromDate(first)
      setToDate(today)
      void load(first, today)
    } else {
      setFromDate('')
      setToDate('')
      void load()
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setListPage(1)
  }, [search, statusFilter, fromDate, toDate])

  const totalListPages = Math.max(1, Math.ceil(filtered.length / listPageSize))
  const visibleRows = useMemo(
    () => filtered.slice((listPage - 1) * listPageSize, listPage * listPageSize),
    [filtered, listPage, listPageSize]
  )

  const printReport = () => {
    const from = fromDate || 'All records'
    const to = toDate || 'All records'
    const rowsHtml = filtered
      .map(
        (d, i) => `<tr>
          <td>${i + 1}</td>
          <td>${d.appointment_booking_app_patient?.fullName || d.name}</td>
          <td>${d.phone_number || ''}</td>
          <td>${d.home_delivery_location || ''}</td>
          <td>${d.delivery_type === 'home_delivery' ? 'Home Delivery' : 'Hospital Pickup'}</td>
          <td>${(d.status || 'pending').toUpperCase()}</td>
        </tr>`
      )
      .join('')
    const html = `<!doctype html><html><head><title>Prescription Delivery Report</title>
      <style>
        @page{size:A4;margin:12mm}*{box-sizing:border-box}
        body{font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;font-size:11px}
        .head{display:flex;justify-content:space-between;border-bottom:3px solid #0d9488;padding-bottom:8px}
        h1{font-size:20px;margin:0;color:#0f766e}.muted{color:#64748b;font-size:10px}
        .band{margin:12px 0;padding:8px 12px;border-radius:8px;background:linear-gradient(135deg,#0f172a,#312e81);color:#fff}
        table{width:100%;border-collapse:collapse;margin-top:10px;font-size:10px}
        th{background:#0f172a;color:#fff;padding:7px;text-align:left}
        td{border:1px solid #e2e8f0;padding:6px}
        tr:nth-child(even) td{background:#f8fafc}
        .foot{margin-top:18px;border-top:1px solid #cbd5e1;padding-top:6px;font-size:9px;color:#64748b;display:flex;justify-content:space-between}
      </style></head><body>
      <div class="head"><div><h1>LORDS HEALTH CARE</h1><div class="muted">Prescription Medicine Delivery Report</div></div>
      <div class="muted" style="text-align:right">Period: ${from} to ${to}<br/>Generated: ${new Date().toLocaleString('en-IN')}</div></div>
      <div class="band"><strong>${filtered.length}</strong> orders · Pending ${counts.pending} · Confirmed ${counts.confirmed} · Delivered ${counts.delivered} · Cancelled ${counts.cancelled}</div>
      <table><thead><tr><th>#</th><th>Patient</th><th>Phone</th><th>Location</th><th>Type</th><th>Status</th></tr></thead>
      <tbody>${rowsHtml || '<tr><td colspan="6" style="text-align:center">No records</td></tr>'}</tbody></table>
      <div class="foot"><span>Computer generated report · Lords Health Care</span><span>Authorized Signatory</span></div>
      <script>window.onload=()=>window.print()</script></body></html>`
    const w = window.open('', '_blank')
    if (!w) return
    w.document.write(html)
    w.document.close()
  }

  const printReceipt = (d: Delivery) => {
    const html = `<!doctype html><html><head><title>Delivery Receipt #${d.id}</title>
      <style>@page{size:A5;margin:10mm}body{font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;font-size:11px}
      .head{border-bottom:3px solid #0d9488;padding-bottom:8px}h1{font-size:18px;margin:0;color:#0f766e}
      .band{margin:10px 0;padding:8px 12px;border-radius:8px;background:linear-gradient(135deg,#0f172a,#312e81);color:#fff}
      .row{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px dashed #e2e8f0}
      .sign{margin-top:30px;text-align:center;border-top:1px solid #334155;width:170px;margin-left:auto;padding-top:4px;font-size:9px}
      </style></head><body>
      <div class="head"><h1>LORDS HEALTH CARE</h1><div>Prescription Delivery Receipt</div></div>
      <div class="band">Receipt # LHC-RX-${String(d.id).padStart(5, '0')}</div>
      <div class="row"><span>Patient</span><b>${d.appointment_booking_app_patient?.fullName || d.name}</b></div>
      <div class="row"><span>Phone</span><b>${d.phone_number}</b></div>
      <div class="row"><span>Delivery Type</span><b>${d.delivery_type === 'home_delivery' ? 'Home Delivery' : 'Hospital Pickup'}</b></div>
      <div class="row"><span>Location</span><b>${d.home_delivery_location || '—'}</b></div>
      <div class="row"><span>Address</span><b>${d.home_delivery_address || '—'}</b></div>
      <div class="row"><span>Status</span><b>${(d.status || 'pending').toUpperCase()}</b></div>
      <div class="sign">Authorized Signatory</div>
      <script>window.onload=()=>window.print()</script></body></html>`
    const w = window.open('', '_blank')
    if (!w) return
    w.document.write(html)
    w.document.close()
  }

  return (
    <div className="space-y-4" style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}>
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

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="flex items-center gap-2 text-xl font-black text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-lg shadow-emerald-500/30">
              <Pill className="h-4 w-4" />
            </span>
            Prescription Medicine Deliveries
          </h4>
          <p className="mt-0.5 text-xs text-slate-500">
            Manage pharmacy orders, prescription uploads, home dispatch &amp; delivery status
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load(fromDate || undefined, toDate || undefined)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 shadow-sm transition hover:bg-slate-50"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 px-3.5 py-2 text-xs font-black text-white shadow-lg shadow-indigo-500/30 transition hover:brightness-110"
          >
            <FileText className="h-4 w-4" /> 📊 Generate Date Range Report
            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-black text-indigo-700">
              {filtered.length}
            </span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 px-3.5 py-2 text-xs font-black text-white shadow-lg shadow-emerald-500/30 transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" /> New Prescription Order
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wide text-slate-400">Total Orders</span>
            <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-600"><Pill className="h-3.5 w-3.5" /></span>
          </div>
          <h3 className="mt-1 text-2xl font-black text-slate-900">{loading ? '…' : rows.length}</h3>
          <span className="text-[10px] text-slate-400">Orders in selected range</span>
        </div>
        <div className="rounded-2xl border border-amber-200 border-l-4 bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wide text-slate-400">Pending Review</span>
            <span className="rounded-full bg-amber-50 px-2 py-1 text-amber-600"><Clock className="h-3.5 w-3.5" /></span>
          </div>
          <h3 className="mt-1 text-2xl font-black text-amber-600">{loading ? '…' : counts.pending}</h3>
          <span className="text-[10px] text-slate-400">Prescription check</span>
        </div>
        <div className="rounded-2xl border border-sky-200 border-l-4 bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wide text-slate-400">Confirmed / Packing</span>
            <span className="rounded-full bg-sky-50 px-2 py-1 text-sky-600"><Hospital className="h-3.5 w-3.5" /></span>
          </div>
          <h3 className="mt-1 text-2xl font-black text-sky-600">{loading ? '…' : counts.confirmed}</h3>
          <span className="text-[10px] text-slate-400">In dispatch</span>
        </div>
        <div className="rounded-2xl border border-emerald-200 border-l-4 bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wide text-slate-400">Delivered</span>
            <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /></span>
          </div>
          <h3 className="mt-1 text-2xl font-black text-emerald-600">{loading ? '…' : counts.delivered}</h3>
          <span className="text-[10px] text-slate-400">Successfully received</span>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {[
              ['today', '🌟 Today (Default)'],
              ['yesterday', '📅 Yesterday'],
              ['week', '🗓️ Last 7 Days'],
              ['month', '📆 This Month'],
              ['all', '🌐 All Records'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                  datePreset === key
                    ? 'bg-emerald-500 text-white shadow'
                    : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <small className="text-[10px] font-bold text-slate-500">From:</small>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8 rounded-lg border border-slate-300 px-2 text-[11px]" />
            </div>
            <div className="flex items-center gap-1">
              <small className="text-[10px] font-bold text-slate-500">To:</small>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8 rounded-lg border border-slate-300 px-2 text-[11px]" />
            </div>
            <button type="button" onClick={applyFilter} className="rounded-full bg-slate-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-700">Apply</button>
            <button type="button" onClick={() => setReportOpen(true)} className="rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 px-3 py-1.5 text-[11px] font-black text-white shadow hover:brightness-110">View Report</button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Instant search by Patient Name, Phone, Address, Location, UHID..."
              className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-emerald-400 focus:bg-white focus:ring-2 focus:ring-emerald-100"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | StatusKey)}
            className="h-9 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-semibold outline-none focus:border-emerald-400"
          >
            <option value="all">Status: All Statuses</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <span className="text-[11px] text-slate-500">
            Found <strong className="text-slate-800">{filtered.length}</strong> matching orders
          </span>
        </div>
      </div>

      {/* Table / empty state */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-4 py-14 text-center">
            <Pill className="mx-auto h-10 w-10 text-slate-300" />
            <h5 className="mt-2 text-sm font-black text-slate-800">No Prescription Orders Found</h5>
            <p className="mx-auto mt-1 max-w-[450px] text-xs text-slate-400">
              No prescription deliveries recorded for this range yet. Use &lsquo;New Prescription Order&rsquo; to create one or switch to &lsquo;All Records&rsquo;.
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <button type="button" onClick={() => applyPreset('all')} className="rounded-full border border-slate-300 px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50">🌐 View All Records</button>
              <button type="button" onClick={openAdd} className="rounded-full bg-emerald-500 px-3 py-1.5 text-[11px] font-black text-white shadow hover:bg-emerald-600">+ New Prescription Order</button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-3 font-black">#</th>
                  <th className="px-3 py-3 font-black">Patient</th>
                  <th className="px-3 py-3 font-black">Phone</th>
                  <th className="px-3 py-3 font-black">Deliver To</th>
                  <th className="px-3 py-3 font-black">Prescription</th>
                  <th className="px-3 py-3 font-black">Status</th>
                  <th className="px-3 py-3 text-center font-black">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((d, i) => {
                  const st = normStatus(d.status)
                  const meta = STATUS_META[st]
                  const home = d.delivery_type === 'home_delivery'
                  return (
                    <tr key={d.id} className="border-b border-slate-50 last:border-0 hover:bg-emerald-50/40">
                      <td className="px-3 py-2.5 font-bold text-slate-400">{(listPage - 1) * listPageSize + i + 1}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-[10px] font-black text-white">
                            {initialsOf(d.appointment_booking_app_patient?.fullName || d.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-bold text-slate-800">{d.appointment_booking_app_patient?.fullName || d.name}</div>
                            <div className="text-[10px] text-slate-400">{home ? 'Home Delivery' : 'Hospital Pickup'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">{d.phone_number}</td>
                      <td className="max-w-[220px] px-3 py-2.5">
                        <div className="truncate font-semibold text-slate-700">{d.home_delivery_location || '—'}</div>
                        <div className="truncate text-[10px] text-slate-400">{d.home_delivery_address || ''}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        {fileUrl(d.prescription_image) ? (
                          <a href={fileUrl(d.prescription_image) as string} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-bold text-sky-700 ring-1 ring-inset ring-sky-200">
                            <FileText className="h-3 w-3" /> View Rx
                          </a>
                        ) : <span className="text-[10px] text-slate-300">No File</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${meta.pill}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} /> {meta.label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-center gap-1">
                          <button type="button" onClick={() => setReceiptItem(d)} title="View receipt" className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50">
                            <FileText className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => openEdit(d)} title="Edit" className="rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 p-1.5 text-white shadow hover:brightness-110">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => void remove(d)} title="Delete" className="rounded-lg bg-gradient-to-r from-red-500 to-rose-500 p-1.5 text-white shadow hover:brightness-110">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {filtered.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-500">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <select value={listPageSize} onChange={(e) => { setListPageSize(Number(e.target.value)); setListPage(1) }} className="h-7 rounded border border-slate-200 bg-white px-1">
                {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              <span>Showing {(listPage - 1) * listPageSize + 1} - {Math.min(listPage * listPageSize, filtered.length)} of {filtered.length}</span>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" disabled={listPage === 1} onClick={() => setListPage((p) => Math.max(1, p - 1))} className="rounded border border-slate-200 px-2 py-1 disabled:opacity-40">Prev</button>
              <span className="px-2 font-bold text-slate-700">{listPage} / {totalListPages}</span>
              <button type="button" disabled={listPage >= totalListPages} onClick={() => setListPage((p) => p + 1)} className="rounded border border-slate-200 px-2 py-1 disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <form onSubmit={save} className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white shadow-2xl">
            <div className="sticky top-0 flex items-center gap-3 bg-gradient-to-r from-emerald-800 via-teal-700 to-emerald-700 px-5 py-4 text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15"><Pill className="h-4 w-4" /></span>
              <h2 className="min-w-0 flex-1 text-[12px] font-black uppercase tracking-wider">{editItem ? 'Edit Prescription Delivery' : 'New Prescription Order'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1.5 hover:bg-white/10"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
              {!editItem ? (
                <div className="sm:col-span-2">
                  <span className={labelClass}>Select Patient</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerQuery(form.name || '')
                      setPickerOpen(true)
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-left transition hover:border-emerald-400 hover:bg-emerald-50/40"
                  >
                    {form.name ? (
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-slate-800">{form.name}</span>
                        <span className="block text-[11px] text-slate-500">{form.phone_number || 'No phone'}</span>
                      </span>
                    ) : (
                      <span className="text-sm text-slate-400">Search IPD, OPD, Diagnostics or App customer…</span>
                    )}
                    <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-black text-emerald-700">
                      <Search className="h-3 w-3" /> Search
                    </span>
                  </button>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-slate-400">
                    <span>Sources:</span>
                    {PICKER_SOURCES.map((s) => (
                      <span key={s.key} className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-500">{s.label}</span>
                    ))}
                    {selectedPatientSource ? (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-700">Selected: {selectedPatientSource}</span>
                    ) : null}
                  </div>
                </div>
              ) : null}
              <label className="block">
                <span className={labelClass}>Patient Name</span>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Phone Number</span>
                <input value={form.phone_number} onChange={(e) => setForm({ ...form, phone_number: e.target.value })} className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Delivery Type</span>
                <select value={form.delivery_type} onChange={(e) => setForm({ ...form, delivery_type: e.target.value })} className={inputClass}>
                  <option value="home_delivery">Home Delivery</option>
                  <option value="hospital_pickup">Hospital Pickup</option>
                </select>
              </label>
              <label className="block">
                <span className={labelClass}>Status</span>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inputClass}>
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>
              {form.delivery_type === 'home_delivery' ? (
                <>
                  <label className="block">
                    <span className={labelClass}>Location</span>
                    <input value={form.home_delivery_location} onChange={(e) => setForm({ ...form, home_delivery_location: e.target.value })} className={inputClass} />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className={labelClass}>Address</span>
                    <textarea rows={2} value={form.home_delivery_address} onChange={(e) => setForm({ ...form, home_delivery_address: e.target.value })} className={inputClass} />
                  </label>
                </>
              ) : null}
              <label className="block sm:col-span-2">
                <span className={labelClass}>Prescription Image</span>
                <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-emerald-600 file:px-2 file:py-1 file:text-white" />
                {file ? <span className="mt-1 block text-[10px] text-emerald-600">{file.name}</span> : null}
              </label>
            </div>
            <div className="flex gap-2 border-t border-slate-100 p-4">
              <button type="button" onClick={() => setModalOpen(false)} className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50">Cancel</button>
              <button type="submit" disabled={saving} className="flex-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-4 py-2.5 text-sm font-black text-white shadow disabled:opacity-50">{saving ? 'Saving…' : editItem ? 'Update' : 'Create Order'}</button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Patient picker — IPD / OPD / Diagnostics / App customers */}
      {pickerOpen ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm" onClick={() => setPickerOpen(false)} />
          <div className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center gap-3 bg-gradient-to-r from-emerald-800 via-teal-700 to-cyan-700 px-5 py-4 text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15"><Search className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-black">Select Patient</h2>
                <p className="text-[10px] text-emerald-100">Search and pick from IPD, OPD, Diagnostics or App customers</p>
              </div>
              <button type="button" onClick={() => setPickerOpen(false)} className="rounded-lg p-1.5 hover:bg-white/10"><X className="h-4 w-4" /></button>
            </div>

            <div className="flex gap-1 overflow-x-auto border-b border-slate-100 bg-slate-50 px-3 py-2">
              {PICKER_SOURCES.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setPickerSource(s.key)}
                  title={s.hint}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-black transition ${
                    pickerSource === s.key
                      ? 'bg-emerald-600 text-white shadow'
                      : 'bg-white text-slate-500 ring-1 ring-inset ring-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="border-b border-slate-100 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  autoFocus
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Search by name, phone, registration no, admission no…"
                  className="h-10 w-full rounded-full border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-emerald-400 focus:bg-white focus:ring-2 focus:ring-emerald-100"
                />
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {pickerLoading ? (
                <div className="space-y-2 p-2">
                  {[0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-100" />)}
                </div>
              ) : pickerResults.length === 0 ? (
                <div className="px-4 py-12 text-center">
                  <UserRound className="mx-auto h-9 w-9 text-slate-300" />
                  <p className="mt-2 text-sm font-black text-slate-700">No patients found</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Try another name, phone number, registration no or admission no.
                  </p>
                </div>
              ) : (
                pickerResults.map((r) => (
                  <button
                    key={`${r.source}-${r.key}`}
                    type="button"
                    onClick={() => choosePickerResult(r)}
                    className="mb-1 flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-emerald-50"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-[11px] font-black text-white">
                      {initialsOf(r.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-slate-800">{r.name}</span>
                        <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-slate-500">
                          {PICKER_SOURCES.find((s) => s.key === r.source)?.label}
                        </span>
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        {r.phone ? <span className="font-mono">{r.phone}</span> : <span>No phone</span>}
                        {r.age ? <span>· {r.age} yrs</span> : null}
                        {r.gender ? <span>· {r.gender}</span> : null}
                        {r.meta ? <span className="truncate text-slate-400">· {r.meta}</span> : null}
                      </span>
                      {r.address ? <span className="mt-0.5 block truncate text-[10px] text-slate-400">{r.address}</span> : null}
                    </span>
                    <span className="shrink-0 rounded-full bg-emerald-600 px-2.5 py-1 text-[10px] font-black text-white">Select</span>
                  </button>
                ))
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-[10px] text-slate-400">
              <span>{pickerLoading ? 'Searching…' : `${pickerResults.length} result${pickerResults.length === 1 ? '' : 's'}`}</span>
              <span>Selecting an IPD/OPD patient will link an app-customer record automatically.</span>
            </div>
          </div>
        </div>
      ) : null}

      {/* Report modal */}
      {reportOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setReportOpen(false)} />
          <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center gap-3 bg-gradient-to-r from-indigo-700 via-violet-700 to-purple-700 px-5 py-4 text-white">
              <FileText className="h-5 w-5" />
              <div className="flex-1">
                <h2 className="text-sm font-black">Prescription Delivery Report</h2>
                <p className="text-[10px] text-indigo-100">{fromDate || 'All'} → {toDate || 'All'} · {filtered.length} orders</p>
              </div>
              <button type="button" onClick={() => setReportOpen(false)} className="rounded-lg p-1.5 hover:bg-white/10"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-5">
              <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[['Total', filtered.length, 'text-slate-800'], ['Pending', counts.pending, 'text-amber-600'], ['Confirmed', counts.confirmed, 'text-sky-600'], ['Delivered', counts.delivered, 'text-emerald-600']].map(([label, value, cls]) => (
                  <div key={String(label)} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                    <div className="text-[9px] font-black uppercase text-slate-400">{label}</div>
                    <div className={`text-xl font-black ${cls}`}>{value}</div>
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[700px] text-left text-[11px]">
                  <thead className="bg-slate-900 text-white">
                    <tr><th className="px-3 py-2">#</th><th className="px-3 py-2">Patient</th><th className="px-3 py-2">Phone</th><th className="px-3 py-2">Location</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Status</th></tr>
                  </thead>
                  <tbody>
                    {filtered.map((d, i) => (
                      <tr key={d.id} className="border-b border-slate-100 last:border-0">
                        <td className="px-3 py-2 text-slate-400">{i + 1}</td>
                        <td className="px-3 py-2 font-bold text-slate-800">{d.appointment_booking_app_patient?.fullName || d.name}</td>
                        <td className="px-3 py-2">{d.phone_number}</td>
                        <td className="max-w-[200px] truncate px-3 py-2">{d.home_delivery_location || '—'}</td>
                        <td className="px-3 py-2">{d.delivery_type === 'home_delivery' ? 'Home' : 'Pickup'}</td>
                        <td className="px-3 py-2 uppercase">{d.status || 'pending'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 p-3">
              <button type="button" onClick={() => setReportOpen(false)} className="rounded-full border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">Close</button>
              <button type="button" onClick={printReport} className="rounded-full bg-gradient-to-r from-indigo-600 to-violet-500 px-4 py-2 text-xs font-black text-white shadow">Print Report</button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Receipt modal */}
      {receiptItem ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setReceiptItem(null)} />
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="bg-gradient-to-r from-emerald-700 to-teal-600 px-5 py-4 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-wider text-emerald-100">Delivery Receipt</p>
                  <h3 className="text-sm font-black">Order #{receiptItem.id}</h3>
                </div>
                <button type="button" onClick={() => setReceiptItem(null)} className="rounded-lg p-1.5 hover:bg-white/10"><X className="h-4 w-4" /></button>
              </div>
            </div>
            <div className="space-y-2 p-5 text-[12px]">
              {[['Patient', receiptItem.appointment_booking_app_patient?.fullName || receiptItem.name], ['Phone', receiptItem.phone_number], ['Type', receiptItem.delivery_type === 'home_delivery' ? 'Home Delivery' : 'Hospital Pickup'], ['Location', receiptItem.home_delivery_location || '—'], ['Address', receiptItem.home_delivery_address || '—'], ['Status', (receiptItem.status || 'pending').toUpperCase()]].map(([label, value]) => (
                <div key={String(label)} className="flex justify-between gap-3 border-b border-dashed border-slate-100 pb-1.5">
                  <span className="text-slate-400">{label}</span>
                  <strong className="text-right text-slate-800">{value}</strong>
                </div>
              ))}
              {fileUrl(receiptItem.prescription_image) ? (
                <a href={fileUrl(receiptItem.prescription_image) as string} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:underline">
                  <FileText className="h-3.5 w-3.5" /> View prescription image
                </a>
              ) : null}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 p-3">
              <button type="button" onClick={() => setReceiptItem(null)} className="rounded-full border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">Close</button>
              <button type="button" onClick={() => printReceipt(receiptItem)} className="rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 px-4 py-2 text-xs font-black text-white shadow">Print Receipt</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
