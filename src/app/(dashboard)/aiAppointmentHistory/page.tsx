'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Bot,
  CalendarCheck,
  Download,
  History,
  Loader2,
  Search,
  Send,
  Sparkles,
  Stethoscope,
} from 'lucide-react'

type Booking = {
  id: number
  date: string | null
  time: string | null
  patient_name: string | null
  patient_phone: string | null
  doctor_name?: string | null
  doctormaster?: { Doctor?: string | null } | null
  appointment_type: string | null
  problem: string | null
  status: string | null
}

type Visit = {
  PVisitId: number
  PVisitDate: string | null
  PatientName: string | null
  PhoneNo: string | null
  DoctorName: string | null
  SpecialityName: string | null
  FinalRecAmt: number | null
}

type UnifiedRow = {
  key: string
  source: 'App' | 'Visit Entry'
  date: string
  patient: string
  phone: string
  doctor: string
  detail: string
  status: string
  linked: boolean
}

type AiAnswer = {
  title: string
  text: string
  tableData?: { title?: string; columns: string[]; rows: (string | number)[][]; summary?: string | null } | null
  suggestions?: string[]
} | null

const digits10 = (v: string | null | undefined) => String(v ?? '').replace(/\D/g, '').slice(-10)
const dayOf = (v: string | null | undefined) => {
  if (!v) return ''
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return String(v).slice(0, 10)
  return d.toISOString().slice(0, 10)
}
const fmtDay = (iso: string) => {
  if (!iso) return '—'
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}
const todayIso = () => new Date().toISOString().slice(0, 10)
const minusDaysIso = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}

const AI_CHIPS = ['Doctor-wise appointments', 'OPD queue last 7 days', 'Hospital overview', 'Pending admissions']

export default function AiAppointmentHistoryPage() {
  const [fromDate, setFromDate] = useState(() => minusDaysIso(30))
  const [toDate, setToDate] = useState(() => todayIso())
  const [source, setSource] = useState<'all' | 'app' | 'visit'>('all')
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')
  const [bookings, setBookings] = useState<Booking[]>([])
  const [visits, setVisits] = useState<Visit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [aiInput, setAiInput] = useState('')
  const [aiBusy, setAiBusy] = useState(false)
  const [aiAnswer, setAiAnswer] = useState<AiAnswer>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [b, v] = await Promise.all([
        fetch(`/api/appointments?status=${encodeURIComponent(status)}`, { cache: 'no-store' }).then((r) => r.json()),
        fetch(`/api/opd-dashboard?fromDate=${encodeURIComponent(fromDate)}&toDate=${encodeURIComponent(toDate)}&limit=1000`, { cache: 'no-store' }).then((r) => r.json()),
      ])
      if (!b.success) throw new Error(b.message ?? 'Failed to load app bookings')
      if (!v.success) throw new Error(v.message ?? 'Failed to load visit entries')
      setBookings(((b.data?.appointments ?? []) as Booking[]).slice(0, 1000))
      setVisits(((v.data?.records ?? []) as Visit[]).slice(0, 1000))
    } catch (e) {
      setBookings([])
      setVisits([])
      setError(e instanceof Error ? e.message : 'Failed to load history')
    } finally {
      setLoading(false)
    }
  }, [fromDate, toDate, status])

  useEffect(() => {
    const run = () => {
      void load()
    }
    run()
  }, [load])

  const rows: UnifiedRow[] = useMemo(() => {
    const q = query.trim().toLowerCase()
    const inRange = (iso: string) => iso >= fromDate && iso <= toDate
    const bookingRows: UnifiedRow[] = bookings
      .filter((b) => {
        const day = dayOf(b.date)
        return day && inRange(day)
      })
      .map((b) => ({
        key: `app-${b.id}`,
        source: 'App' as const,
        date: dayOf(b.date),
        patient: b.patient_name ?? 'Walk-in',
        phone: b.patient_phone ?? '—',
        doctor: b.doctor_name ?? b.doctormaster?.Doctor ?? '—',
        detail: [b.appointment_type, b.problem].filter(Boolean).join(' · ') || '—',
        status: (b.status ?? 'pending').toLowerCase(),
        linked: false,
      }))
    const visitRows: UnifiedRow[] = visits.map((v) => ({
      key: `visit-${v.PVisitId}`,
      source: 'Visit Entry' as const,
      date: dayOf(v.PVisitDate),
      patient: v.PatientName ?? '—',
      phone: v.PhoneNo ?? '—',
      doctor: v.DoctorName ?? '—',
      detail: v.SpecialityName ?? '—',
      status: 'visited',
      linked: false,
    }))
    // Link bookings ↔ visits by phone + date within a day.
    const byPhone = new Map<string, { day: string; idx: number }[]>()
    visitRows.forEach((v, idx) => {
      const p = digits10(v.phone)
      if (p.length < 10) return
      const list = byPhone.get(p) ?? []
      list.push({ day: v.date, idx })
      byPhone.set(p, list)
    })
    const visitLinked = new Array(visitRows.length).fill(false)
    const out: UnifiedRow[] = [
      ...bookingRows.map((b) => {
        const p = digits10(b.phone)
        let linked = false
        if (p.length >= 10) {
          for (const c of byPhone.get(p) ?? []) {
            if (Math.abs(Date.parse(c.day || '2000-01-01') - Date.parse(b.date || '2000-01-01')) <= 86400000) {
              linked = true
              visitLinked[c.idx] = true
              break
            }
          }
        }
        return { ...b, linked }
      }),
      ...visitRows.map((v, idx) => ({ ...v, linked: visitLinked[idx] as boolean })),
    ]
    return out
      .filter((r) => (source === 'all' ? true : source === 'app' ? r.source === 'App' : r.source === 'Visit Entry'))
      .filter((r) => (!q ? true : `${r.patient} ${r.phone} ${r.doctor} ${r.detail} ${r.status}`.toLowerCase().includes(q)))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      .slice(0, 500)
  }, [bookings, visits, fromDate, toDate, source, query])

  const stats = useMemo(() => {
    const app = rows.filter((r) => r.source === 'App')
    const vis = rows.filter((r) => r.source === 'Visit Entry')
    const linked = app.filter((r) => r.linked).length
    return {
      bookings: app.length,
      pending: app.filter((r) => r.status === 'pending').length,
      done: app.filter((r) => ['complete', 'completed', 'accepted'].includes(r.status)).length,
      cancelled: app.filter((r) => r.status === 'cancelled').length,
      visits: vis.length,
      linked,
      pct: app.length ? Math.round((linked / app.length) * 100) : 0,
    }
  }, [rows])

  const askAi = useCallback(async (question?: string) => {
    const q = (question ?? aiInput).trim()
    if (!q || aiBusy) return
    setAiInput(q)
    setAiBusy(true)
    try {
      const res = await fetch(`/api/ai/voice?command=${encodeURIComponent(q)}`, { cache: 'no-store' }).then((r) => r.json())
      if (!res.success) throw new Error(res.message ?? 'AI query failed')
      setAiAnswer(res.data as AiAnswer)
    } catch (e) {
      setAiAnswer({ title: 'AI query failed', text: e instanceof Error ? e.message : 'AI query failed' })
    } finally {
      setAiBusy(false)
    }
  }, [aiInput, aiBusy])

  const exportCsv = useCallback(() => {
    const head = ['Source', 'Date', 'Patient', 'Phone', 'Doctor', 'Detail', 'Status', 'Linked']
    const lines = rows.map((r) =>
      [r.source, r.date, r.patient, r.phone, r.doctor, r.detail, r.status, r.linked ? 'yes' : 'no']
        .map((c) => `"${String(c).replace(/"/g, '""')}"`)
        .join(',')
    )
    const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `appointment-history-${fromDate}-to-${toDate}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }, [rows, fromDate, toDate])

  const statusTone = (s: string) =>
    s === 'cancelled' ? 'bg-rose-100 text-rose-700'
      : s === 'pending' ? 'bg-amber-100 text-amber-700'
        : s === 'visited' || s === 'complete' || s === 'completed' ? 'bg-emerald-100 text-emerald-700'
          : 'bg-sky-100 text-sky-700'

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-violet-950 to-slate-950 p-6 text-white shadow-xl">
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-violet-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
              <History className="h-7 w-7 text-violet-200" />
            </span>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-violet-200">Booking App + Visit Entry</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight">AI Appointment History</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-300">
                Every app booking matched against OPD visit entries by phone and date — plus an AI assistant for plain-word questions.
              </p>
            </div>
          </div>
          <button type="button" onClick={exportCsv} disabled={!rows.length} className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-bold text-white ring-1 ring-white/20 hover:bg-white/20 disabled:opacity-50">
            <Download className="h-4 w-4" /> Export CSV
          </button>
        </div>
        <div className="relative mt-4 grid grid-cols-2 gap-2 xl:grid-cols-6">
          {[
            ['App bookings', stats.bookings],
            ['Pending', stats.pending],
            ['Done', stats.done],
            ['Visits (OPD)', stats.visits],
            ['Linked', `${stats.linked} (${stats.pct}%)`],
            ['Cancelled', stats.cancelled],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-white/10 p-3 ring-1 ring-white/15">
              <p className="text-[9px] font-black uppercase tracking-widest text-violet-200">{label}</p>
              <p className="mt-0.5 text-xl font-black">{value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50 to-indigo-50 p-4 shadow-sm">
        <p className="flex items-center gap-1.5 text-xs font-black text-violet-900"><Bot className="h-4 w-4" /> Ask AI about appointment history</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {AI_CHIPS.map((chip) => (
            <button key={chip} type="button" onClick={() => void askAi(chip)} disabled={aiBusy} className="rounded-full border border-violet-200 bg-white px-2.5 py-1 text-[10px] font-bold text-violet-700 hover:bg-violet-100 disabled:opacity-50">
              {chip}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <input
            value={aiInput}
            onChange={(e) => setAiInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void askAi() }}
            placeholder="e.g. doctor-wise appointments, OPD queue last 7 days…"
            className="h-10 min-w-0 flex-1 rounded-xl border border-violet-200 bg-white px-3 text-xs outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
          />
          <button type="button" onClick={() => void askAi()} disabled={aiBusy || !aiInput.trim()} className="flex h-10 items-center gap-1 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-4 text-xs font-black text-white shadow disabled:opacity-50">
            {aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Ask
          </button>
        </div>
        {aiAnswer ? (
          <div className="mt-3 rounded-xl border border-violet-200 bg-white p-3 shadow-sm">
            <p className="flex items-center gap-1.5 text-[11px] font-black text-slate-900"><Sparkles className="h-3.5 w-3.5 text-violet-500" /> {aiAnswer.title}</p>
            <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-600">{aiAnswer.text}</p>
            {aiAnswer.tableData ? (
              <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[480px] text-left text-[10px]">
                  <thead><tr className="bg-gradient-to-r from-violet-500 to-indigo-500 text-white">{aiAnswer.tableData.columns.map((c) => <th key={c} className="whitespace-nowrap px-3 py-1.5 font-black">{c}</th>)}</tr></thead>
                  <tbody>
                    {aiAnswer.tableData.rows.slice(0, 10).map((row, i) => (
                      <tr key={i} className={i % 2 ? 'bg-slate-50/70' : 'bg-white'}>
                        {row.map((cell, j) => <td key={j} className="whitespace-nowrap border-b border-slate-100 px-3 py-1.5 text-slate-600">{String(cell)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {aiAnswer.tableData?.summary ? <p className="mt-1.5 text-[10px] text-slate-500">{aiAnswer.tableData.summary}</p> : null}
            {aiAnswer.suggestions?.length ? (
              <div className="mt-2 flex flex-wrap gap-1">
                {aiAnswer.suggestions.map((s) => (
                  <button key={s} type="button" onClick={() => void askAi(s)} className="rounded-full bg-amber-50 px-2.5 py-1 text-[9px] font-bold text-amber-700 ring-1 ring-amber-200 hover:bg-amber-500 hover:text-white">{s}</button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-5">
          <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">From</span><input type="date" value={fromDate} max={toDate} onChange={(e) => setFromDate(e.target.value)} className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-violet-400" /></label>
          <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">To</span><input type="date" value={toDate} min={fromDate} onChange={(e) => setToDate(e.target.value)} className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-violet-400" /></label>
          <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Source</span>
            <select value={source} onChange={(e) => setSource(e.target.value as typeof source)} className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-violet-400">
              <option value="all">All sources</option><option value="app">Booking App</option><option value="visit">Visit Entry (OPD)</option>
            </select>
          </label>
          <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">App status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-violet-400">
              <option value="all">All statuses</option><option value="pending">Pending</option><option value="accepted">Accepted</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option>
            </select>
          </label>
          <label className="block"><span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Search</span>
            <span className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Patient, phone, doctor…" className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-violet-400 focus:bg-white" /></span>
          </label>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><CalendarCheck className="h-4 w-4 text-violet-500" /> Unified history</h2>
          <span className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-slate-500 ring-1 ring-slate-200">{rows.length} rows</span>
        </div>
        {loading ? (
          <p className="flex items-center justify-center gap-2 px-4 py-14 text-sm text-slate-400"><Loader2 className="h-5 w-5 animate-spin" /> Loading bookings and visits…</p>
        ) : error ? (
          <p className="flex items-center justify-center gap-2 px-4 py-14 text-sm font-semibold text-rose-600"><AlertTriangle className="h-5 w-5" /> {error}</p>
        ) : rows.length === 0 ? (
          <div className="px-4 py-14 text-center"><Stethoscope className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-2 text-sm font-black text-slate-800">No history in this range</p><p className="text-xs text-slate-400">Widen the dates or clear the search.</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[11px]">
              <thead><tr className="bg-gradient-to-r from-violet-500 to-indigo-500 text-white">{['Source', 'Date', 'Patient', 'Phone', 'Doctor', 'Detail', 'Status', 'Visit link'].map((c) => <th key={c} className="whitespace-nowrap px-3 py-2 font-black">{c}</th>)}</tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-b border-slate-100 hover:bg-violet-50/40">
                    <td className="whitespace-nowrap px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${r.source === 'App' ? 'bg-indigo-100 text-indigo-700' : 'bg-teal-100 text-teal-700'}`}>{r.source}</span></td>
                    <td className="whitespace-nowrap px-3 py-2 font-semibold text-slate-700">{fmtDay(r.date)}</td>
                    <td className="whitespace-nowrap px-3 py-2 font-bold text-slate-800">{r.patient}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600">{r.phone}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600">{r.doctor}</td>
                    <td className="max-w-[220px] truncate px-3 py-2 text-slate-500" title={r.detail}>{r.detail}</td>
                    <td className="whitespace-nowrap px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${statusTone(r.status)}`}>{r.status}</span></td>
                    <td className="whitespace-nowrap px-3 py-2">{r.linked ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-black uppercase text-emerald-700">Linked ✓</span> : <span className="text-slate-300">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="text-[10px] text-slate-400">App bookings come from the Booking App (`/booking-dashboard` data); visits from OPD Visit Entry (`/visit_entry` data). Linked = same phone with a visit within a day of the booking date.</p>
    </div>
  )
}
