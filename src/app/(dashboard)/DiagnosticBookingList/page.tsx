'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import DiagnosticTestsPanel from '@/components/diagnostic/DiagnosticTestsPanel'
import {
  CheckCircle2,
  Clock,
  Download,
  FlaskConical,
  Microscope,
  Plus,
  RefreshCw,
  Search,
  Settings,
  TrendingUp,
  X,
} from 'lucide-react'

type Booking = {
  id: number
  name: string
  email: string
  phone: string
  test_id: number
  patient_id: number
  booking_date: string | null
  status: string | null
  created_at: string
  appointment_date: string | null
  appointment_time: string | null
  diagnostic_prescription: string | null
  collection_type: string | null
  advance_amount: number
  due_amount: number
  payment_status: string | null
  receipt_no: string | null
  test_name: string
  test_rate: number
}

type Stats = { total: number; pending: number; completed: number; home: number; lab: number; advance: number }

const EMPTY_STATS: Stats = { total: 0, pending: 0, completed: 0, home: 0, lab: 0, advance: 0 }

const today = () => new Date().toISOString().slice(0, 10)
const shift = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

function money(v: number) {
  return `₹${Number(v || 0).toLocaleString('en-IN')}`
}

function fmtDate(v: string | null | undefined) {
  if (!v) return '—'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return String(v).slice(0, 10)
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function statusPill(status: string | null) {
  const s = (status || 'pending').toLowerCase()
  if (s === 'completed' || s === 'complete') return 'border-emerald-200 bg-emerald-50 text-emerald-700'
  if (s === 'confirmed' || s === 'processing') return 'border-sky-200 bg-sky-50 text-sky-700'
  if (s === 'cancelled') return 'border-red-200 bg-red-50 text-red-700'
  return 'border-amber-200 bg-amber-50 text-amber-700'
}

export default function DiagnosticBookingListPage() {
  const [rows, setRows] = useState<Booking[]>([])
  const [stats, setStats] = useState<Stats>(EMPTY_STATS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [preset, setPreset] = useState('today')
  const [from, setFrom] = useState(today())
  const [to, setTo] = useState(today())
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [collection, setCollection] = useState('all')
  const [showTelemetry, setShowTelemetry] = useState(true)
  const [selected, setSelected] = useState<Booking | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (from) params.set('from', from)
      if (to) params.set('to', to)
      if (status !== 'all') params.set('status', status)
      if (collection !== 'all') params.set('collection', collection)
      if (search.trim()) params.set('search', search.trim())
      const r = await fetch(`/api/v1/diagnostic-bookings?${params}`, { cache: 'no-store' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to load bookings')
      setRows((r.bookings ?? []) as Booking[])
      setStats((r.stats ?? EMPTY_STATS) as Stats)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load bookings')
    } finally {
      setLoading(false)
    }
  }, [from, to, status, collection, search])

  const [activeTab, setActiveTab] = useState<'bookings' | 'tests'>('bookings')
  const [busyId, setBusyId] = useState<number | null>(null)

  const updateStatus = async (id: number, nextStatus: string) => {
    setBusyId(id)
    try {
      const r = await fetch(`/api/v1/diagnostic-bookings/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to update status')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Status update failed')
    } finally {
      setBusyId(null)
    }
  }

  const markPaid = async (b: Booking) => {
    setBusyId(b.id)
    try {
      const total = Number(b.test_rate || b.advance_amount || 0)
      const r = await fetch(`/api/v1/diagnostic-bookings/${b.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_status: 'paid', advance_amount: total, due_amount: 0, status: b.status === 'pending' ? 'confirmed' : b.status }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Payment update failed')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment update failed')
    } finally {
      setBusyId(null)
    }
  }

  const removeBooking = async (id: number) => {
    setBusyId(id)
    try {
      const r = await fetch(`/api/v1/diagnostic-bookings/${id}`, { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Delete failed')
      setSelected(null)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed')
    } finally {
      setBusyId(null)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, status, collection])

  const selectPreset = (p: string) => {
    setPreset(p)
    if (p === 'today') { setFrom(today()); setTo(today()) }
    else if (p === 'yesterday') { setFrom(shift(-1)); setTo(shift(-1)) }
    else if (p === '7days') { setFrom(shift(-7)); setTo(today()) }
    else if (p === 'month') { setFrom(`${today().slice(0, 7)}-01`); setTo(today()) }
    else if (p === 'all') { setFrom(''); setTo('') }
  }

  const trend = useMemo(() => {
    const map = new Map<string, { day: string; count: number; advance: number }>()
    for (const b of rows) {
      const day = String(b.booking_date || b.created_at).slice(0, 10)
      const row = map.get(day) ?? { day, count: 0, advance: 0 }
      row.count++
      row.advance += b.advance_amount
      map.set(day, row)
    }
    return [...map.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-8)
  }, [rows])

  const maxTrend = Math.max(1, ...trend.map((t) => t.count))

  const exportCsv = () => {
    const header = ['Booking', 'Date', 'Patient', 'Phone', 'Test', 'Collection', 'Advance', 'Due', 'Status']
    const lines = rows.map((b) => [
      b.id, fmtDate(b.booking_date), b.name, b.phone, b.test_name,
      b.collection_type === 'home_collection' ? 'Home' : 'Lab',
      b.advance_amount, b.due_amount, b.status || 'pending',
    ])
    const csv = [header, ...lines].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `diagnostic-bookings-${from || 'all'}-${to || 'all'}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[11.5px] font-bold text-red-700">
          {error}
          <button onClick={() => setError(null)}>✕</button>
        </div>
      ) : null}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-500/25">
            <FlaskConical className="h-5 w-5" />
          </span>
          <div>
            <h1 className="flex flex-wrap items-center gap-2 text-lg font-black text-slate-900">
              Diagnostic &amp; Pathology Cockpit
              <span className="rounded-full bg-gradient-to-r from-pink-500 to-violet-500 px-2 py-0.5 text-[9px] font-black text-white">⚡ v2.0 PRO</span>
            </h1>
            <p className="text-[11px] text-slate-500">Specimen booking, 5 KM home radar, advance payment &amp; outdoor case entry.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setShowTelemetry((v) => !v)} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-3 py-2 text-[10px] font-black text-white shadow-sm">
            <TrendingUp className="h-3.5 w-3.5" /> {showTelemetry ? 'Hide Telemetry' : 'Show Telemetry'}
          </button>
          <button type="button" onClick={() => alert('Diagnostic settings are managed from the diagnostic master screens.')} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-2 text-[10px] font-bold text-slate-600 shadow-sm">
            <Settings className="h-3.5 w-3.5 text-violet-500" /> Settings
          </button>
          <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-3 py-2 text-[10px] font-bold text-emerald-700 shadow-sm">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 px-3 py-2 text-[10px] font-black text-white shadow-sm">
            📄 Generate Detailed Report
          </button>
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1.5 rounded-full border border-sky-300 bg-white px-3 py-2 text-[10px] font-bold text-sky-700 shadow-sm">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <Link href="/DiagBookingList" className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-[10px] font-black text-white shadow-sm">
            <Plus className="h-3.5 w-3.5" /> New Test Booking
          </Link>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('bookings')}
          className={`rounded-full px-4 py-1.5 text-[11px] font-black transition ${
            activeTab === 'bookings'
              ? 'bg-violet-600 text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          Diagnostic Bookings ({rows.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('tests')}
          className={`rounded-full px-4 py-1.5 text-[11px] font-black transition ${
            activeTab === 'tests'
              ? 'bg-violet-600 text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          App Diagnostic Tests &amp; Rate (CSV / Master)
        </button>
      </div>

      {activeTab === 'tests' ? (
        <DiagnosticTestsPanel />
      ) : (
        <>
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
        {[
          { label: 'Total Bookings / Tests', value: stats.total, sub: `${stats.total} Tests · Filtered window`, accent: '#7c3aed', icon: FlaskConical },
          { label: 'Home Radar / Lab Visits', value: `${stats.home} / ${stats.lab}`, sub: '5 KM doorstep rule active', accent: '#06b6d4', icon: Microscope },
          { label: 'Pending Specimen', value: stats.pending, sub: 'Awaiting collector / lab', accent: '#f59e0b', icon: Clock },
          { label: 'Advance Paid / Reports', value: money(stats.advance), sub: `${stats.completed} reports ready`, accent: '#10b981', icon: CheckCircle2 },
        ].map((k) => {
          const Icon = k.icon
          return (
            <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm" style={{ borderLeft: `4px solid ${k.accent}` }}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">{k.label}</p>
                  <p className="mt-0.5 text-xl font-black text-slate-900">{loading ? '…' : k.value}</p>
                  <p className="text-[9.5px] font-semibold text-slate-400">{k.sub}</p>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: `${k.accent}18`, color: k.accent }}><Icon className="h-4 w-4" /></span>
              </div>
            </div>
          )
        })}
      </div>

      {/* Telemetry */}
      {showTelemetry ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[11.5px] font-black text-slate-800">📈 Live Diagnostic Telemetry &amp; Volume Hub</h2>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[9px] text-slate-500">Dynamic Aggregation · {stats.total} Bookings</span>
          </div>
          <div className="grid gap-3 lg:grid-cols-[2fr_1fr]">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <div className="mb-2 flex items-center justify-between text-[9.5px] font-semibold text-slate-600">
                <span>Booking appointments &amp; advance collection trend</span>
                <span className="flex gap-3"><span>● Bookings</span><span className="text-cyan-600">● Advance</span></span>
              </div>
              {trend.length === 0 ? <p className="py-14 text-center text-[10.5px] text-slate-400">No activity in this range.</p> : (
                <div className="flex h-40 items-end gap-2">
                  {trend.map((t) => (
                    <div key={t.day} className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
                      <span className="text-[8.5px] font-bold text-slate-500 opacity-0 group-hover:opacity-100">{t.count}</span>
                      <div className="w-full rounded-t bg-gradient-to-t from-violet-600 to-violet-400" style={{ height: `${Math.max(4, (t.count / maxTrend) * 140)}px` }} title={`${t.day}: ${t.count} bookings`} />
                      <span className="truncate text-[8px] font-semibold text-slate-400">{t.day.slice(5)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[10px] font-bold text-slate-700">Collection Radar &amp; Lifecycle Split</p>
              <div className="flex h-28 items-center justify-center">
                <div className="relative h-24 w-24 rounded-full" style={{ background: `conic-gradient(#06b6d4 0deg ${stats.total ? (stats.home / stats.total) * 360 : 0}deg, #7c3aed ${stats.total ? (stats.home / stats.total) * 360 : 0}deg 360deg)` }}>
                  <div className="absolute inset-3 flex flex-col items-center justify-center rounded-full bg-white"><span className="text-lg font-black text-slate-900">{stats.total}</span><span className="text-[8px] font-bold text-slate-400">BOOKINGS</span></div>
                </div>
              </div>
              <div className="grid grid-cols-3 border-t border-slate-200 pt-2 text-center text-[9px]">
                <div><p className="font-black text-cyan-600">{stats.home}</p><p className="text-slate-400">Home (5KM)</p></div>
                <div><p className="font-black text-violet-600">{stats.lab}</p><p className="text-slate-400">Lab Walk-In</p></div>
                <div><p className="font-black text-emerald-600">{stats.completed}</p><p className="text-slate-400">Ready</p></div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {[['today', 'Today (Default)'], ['yesterday', 'Yesterday'], ['7days', 'Last 7 Days'], ['month', 'This Month'], ['all', 'All Records']].map(([id, label]) => (
              <button key={id} type="button" onClick={() => selectPreset(id)} className={`rounded-full px-2.5 py-1.5 text-[10px] font-bold transition ${preset === id ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}`}>{label}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPreset('custom') }} className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[10.5px] font-semibold text-slate-700 outline-none" />
            <span className="text-[10px] text-slate-400">→</span>
            <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPreset('custom') }} className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[10.5px] font-semibold text-slate-700 outline-none" />
            <button type="button" onClick={() => void load()} className="rounded-lg bg-slate-900 px-3 py-1.5 text-[10px] font-black text-white">Apply</button>
          </div>
        </div>
        <div className="mt-2 grid gap-2 border-t border-slate-100 pt-2 md:grid-cols-[1fr_auto_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void load() }} placeholder="Search patient, phone, UHID, receipt or investigation…" className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2 text-[11px] font-semibold outline-none focus:border-violet-400 focus:bg-white" />
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] font-semibold text-slate-600 outline-none">
            <option value="all">Status: All</option>
            <option value="pending">Pending Specimen</option>
            <option value="confirmed">Confirmed / In Process</option>
            <option value="completed">Completed / Reports Ready</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select value={collection} onChange={(e) => setCollection(e.target.value)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] font-semibold text-slate-600 outline-none">
            <option value="all">Collection: All Modes</option>
            <option value="home_collection">Home Collection (5KM)</option>
            <option value="center_visit">Lab Walk-In Visit</option>
          </select>
          <span className="self-center text-[10px] text-slate-500">Found <b className="text-slate-800">{rows.length}</b> matching bookings</span>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 text-[9.5px] font-black uppercase tracking-wider text-slate-500">
                <th className="px-3 py-2.5">Booking</th>
                <th className="px-3 py-2.5">Patient</th>
                <th className="px-3 py-2.5">Investigation</th>
                <th className="px-3 py-2.5">Collection</th>
                <th className="px-3 py-2.5">Schedule</th>
                <th className="px-3 py-2.5">Advance / Due</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="px-3 py-12 text-center text-[11px] text-slate-400">Loading diagnostic bookings…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={8} className="px-3 py-14 text-center">
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-violet-50 text-violet-500"><Microscope className="h-7 w-7" /></span>
                  <p className="mt-2 text-sm font-black text-slate-800">No diagnostic appointments found</p>
                  <p className="mt-0.5 text-[10.5px] text-slate-400">No pathology bookings match the selected date or search filter.</p>
                </td></tr>
              ) : rows.map((b) => (
                <tr key={b.id} className="border-t border-slate-100 text-[11px] font-semibold text-slate-700 even:bg-slate-50/40 hover:bg-violet-50/50">
                  <td className="px-3 py-2.5">
                    <p className="font-black text-slate-800">#{b.id}</p>
                    <p className="text-[9px] text-slate-400">{b.receipt_no || '—'}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <p className="font-black text-slate-800">{b.name}</p>
                    <p className="text-[9.5px] text-slate-500">{b.phone}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <p className="font-bold text-slate-800">{b.test_name}</p>
                    <p className="text-[9px] text-slate-400">{money(b.test_rate)}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={`rounded-full border px-1.5 py-0.5 text-[8.5px] font-black ${b.collection_type === 'home_collection' ? 'border-cyan-200 bg-cyan-50 text-cyan-700' : 'border-violet-200 bg-violet-50 text-violet-700'}`}>{b.collection_type === 'home_collection' ? 'Home (5KM)' : 'Lab Visit'}</span>
                  </td>
                  <td className="px-3 py-2.5 text-[10px]">{fmtDate(b.booking_date || b.created_at)}</td>
                  <td className="px-3 py-2.5"><p className="font-black text-emerald-700">{money(b.advance_amount)}</p><p className="text-[9px] text-slate-400">Due {money(b.due_amount)}</p></td>
                  <td className="px-3 py-2.5">
                    <select
                      aria-label={`Status for booking ${b.id}`}
                      disabled={busyId === b.id}
                      value={(b.status || 'pending').toLowerCase()}
                      onChange={(e) => void updateStatus(b.id, e.target.value)}
                      className={`rounded-full border px-2 py-0.5 text-[9px] font-black uppercase outline-none ${statusPill(b.status)}`}
                    >
                      <option value="pending">pending</option>
                      <option value="confirmed">confirmed</option>
                      <option value="processing">processing</option>
                      <option value="completed">completed</option>
                      <option value="cancelled">cancelled</option>
                    </select>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {(b.payment_status ?? 'unpaid').toLowerCase() !== 'paid' ? (
                        <button type="button" disabled={busyId === b.id} onClick={() => void markPaid(b)} className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[9.5px] font-bold text-emerald-700 hover:bg-emerald-100">Mark Paid</button>
                      ) : null}
                      <button type="button" onClick={() => setSelected(b)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[9.5px] font-bold text-slate-600 hover:bg-slate-50">Details</button>
                      <button type="button" disabled={busyId === b.id} onClick={() => void removeBooking(b.id)} className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[9.5px] font-bold text-red-600 hover:bg-red-100">Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Details modal */}
      {selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setSelected(null)} />
          <div className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-violet-700 to-indigo-600 px-4 py-3 text-white">
              <h3 className="text-[12px] font-black">Diagnostic Booking #{selected.id}</h3>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close" className="rounded-lg p-1.5 hover:bg-white/20"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-2 p-4 text-[11px] text-slate-700">
              <div className="flex justify-between"><span className="text-slate-500">Patient</span><b>{selected.name}</b></div>
              <div className="flex justify-between"><span className="text-slate-500">Phone</span><b>{selected.phone}</b></div>
              <div className="flex justify-between"><span className="text-slate-500">Email</span><b className="truncate pl-2">{selected.email || '—'}</b></div>
              <div className="flex justify-between"><span className="text-slate-500">Investigation</span><b>{selected.test_name}</b></div>
              <div className="flex justify-between"><span className="text-slate-500">Rate</span><b>{money(selected.test_rate)}</b></div>
              <div className="flex justify-between"><span className="text-slate-500">Collection</span><b>{selected.collection_type === 'home_collection' ? 'Home (5KM)' : 'Lab Visit'}</b></div>
              <div className="flex justify-between"><span className="text-slate-500">Booking date</span><b>{fmtDate(selected.booking_date)}</b></div>
              <div className="flex justify-between"><span className="text-slate-500">Advance / Due</span><b>{money(selected.advance_amount)} / {money(selected.due_amount)}</b></div>
              <div className="flex justify-between"><span className="text-slate-500">Status</span><b className="uppercase">{selected.status || 'pending'}</b></div>
              {selected.diagnostic_prescription ? <p className="rounded-lg bg-slate-50 p-2 text-[10.5px]">📝 {selected.diagnostic_prescription}</p> : null}
            </div>
          </div>
        </div>
      ) : null}
        </>
      )}
    </div>
  )
}
