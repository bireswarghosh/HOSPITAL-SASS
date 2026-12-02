'use client'

/**
 * Diagnostic POS.
 *
 * Layout parity with legacy `templates/DiagnosisMaster/LegacyPOS.jsx`: date-range
 * filter, left "Registration No" list, the seven action shortcuts
 * (Patient Registration, Visit Entry, Case Entry, Health Card, Other Charges,
 * 2nd Money Rcv, Other 2nd Rcv) and the selected-registration grid.
 *
 * Improvements over the legacy screen, which only echoed eight flat columns for
 * one row:
 * - the list shows patient, case no, date and amount, and is searchable;
 * - the selected case loads its test lines and payment totals from
 *   `/api/cases/:id`, so the counter sees what is owed without leaving the POS;
 * - per-patient quick actions replace navigating away to find the case again;
 * - live clock, count chips and a proper empty/loading state.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowUpRight,
  CalendarDays,
  ClipboardList,
  ClipboardPlus,
  Clock3,
  FlaskConical,
  HandCoins,
  IdCard,
  Inbox,
  Loader2,
  Network,
  NotebookPen,
  Receipt,
  RefreshCw,
  Search,
  TestTube2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react'

type CaseRow = {
  CaseId?: string | null
  CaseNo?: string | null
  PatientName?: string | null
  CaseDate?: string | null
  Phone?: string | null
  MobileNo?: string | null
  Add1?: string | null
  Add2?: string | null
  Add3?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  DoctorName?: string | null
  AgentName?: string | null
  Total?: number | null
  GrossAmt?: number | null
  Advance?: number | null
  Balance?: number | null
  ReceiptPaid?: number | null
  ReceiptDiscount?: number | null
  TestCount?: number | null
}

type TestLine = {
  TestId?: string | number | null
  TestName?: string | null
  Rate?: number | string | null
  CancelTast?: string | null
  DeliveryDate?: string | null
  ReportDate?: string | null
  Delivery?: string | null
}

type ReceiptLine = { ReceiptNo?: string | null; ReceiptDate?: string | null; Amount?: number | null }

const money = (n: unknown) =>
  `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

const shortDate = (v: unknown) => {
  if (!v) return '—'
  const s = String(v).slice(0, 10)
  const [y, m, d] = s.split('-')
  return y && m && d ? `${d}/${m}/${y}` : s
}

const initials = (name: unknown) => {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

const today = () => {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

/** POS opens on the last week so a quiet day does not look like a broken screen. */
const daysAgo = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

const ACTIONS = [
  { label: 'Patient Registration', href: '/PatientRegistrationList', Icon: UserPlus, tone: 'from-violet-500 to-indigo-600' },
  { label: 'Visit Entry', href: '/visit_entry', Icon: ClipboardPlus, tone: 'from-sky-500 to-blue-600' },
  { label: 'Case Entry', href: '/CaseList', Icon: NotebookPen, tone: 'from-emerald-500 to-teal-600' },
  { label: 'Health Card', href: '/HealthCard', Icon: IdCard, tone: 'from-fuchsia-500 to-pink-600' },
  { label: 'Other Charges', href: '/Opd_Other_Charges', Icon: HandCoins, tone: 'from-amber-500 to-orange-600' },
  { label: '2nd Money Rcv', href: '/MoneyReceipt', Icon: Receipt, tone: 'from-cyan-500 to-sky-600' },
  { label: 'Other 2nd Rcv', href: '/MoneyReceipt', Icon: Wallet, tone: 'from-rose-500 to-red-600' },
]

export default function LegacyPosPage() {
  const router = useRouter()
  const [startDate, setStartDate] = useState(daysAgo(7))
  const [endDate, setEndDate] = useState(today())
  const [rows, setRows] = useState<CaseRow[]>([])
  const [totalCases, setTotalCases] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<CaseRow | null>(null)
  const [filter, setFilter] = useState('')
  const filterRef = useRef<HTMLInputElement | null>(null)

  const [detail, setDetail] = useState<{ tests: TestLine[]; receipts: ReceiptLine[] } | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [clock, setClock] = useState('')

  const load = useCallback(async (from: string, to: string) => {
    setLoading(true)
    setError('')
    try {
      const qs = new URLSearchParams({ page: '1', limit: '200' })
      if (from) qs.set('fromDate', from)
      if (to) qs.set('toDate', to)
      const res = await fetch(`/api/cases?${qs.toString()}`).then((r) => r.json())
      if (!res.success) {
        setError(res.message || 'Failed to load registrations')
        setRows([])
        return
      }
      setRows(res.data ?? [])
      setTotalCases(Number(res.pagination?.total ?? (res.data ?? []).length) || 0)
    } catch {
      setError('Network error loading registrations')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(startDate, endDate)
  }, [startDate, endDate, load])

  // POS clock - the legacy screen had none, but a counter screen needs the time.
  useEffect(() => {
    const tick = () =>
      setClock(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata',
        })
      )
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [])

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((r) =>
      [r.PatientName, r.CaseNo, r.CaseId, r.Phone, r.MobileNo]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    )
  }, [rows, filter])

  const totals = useMemo(() => {
    let billed = 0
    let paid = 0
    for (const r of rows) {
      billed += Number(r.GrossAmt ?? r.Total ?? 0) || 0
      paid += Number(r.ReceiptPaid ?? 0) || 0
    }
    return { billed, paid, due: Math.max(0, billed - paid) }
  }, [rows])

  // Detail of the selected case (tests + receipts) for the POS panel.
  useEffect(() => {
    if (!selected?.CaseId) {
      setDetail(null)
      return
    }
    let active = true
    setDetailLoading(true)
    setDetail(null)
    fetch(`/api/cases/${encodeURIComponent(String(selected.CaseId))}`)
      .then((r) => r.json())
      .then((j) => {
        if (!active) return
        if (j.success && j.data) {
          setDetail({
            tests: Array.isArray(j.data.tests) ? j.data.tests : [],
            receipts: Array.isArray(j.data.receipts) ? j.data.receipts : [],
          })
        }
      })
      .catch(() => active && setDetail({ tests: [], receipts: [] }))
      .finally(() => active && setDetailLoading(false))
    return () => {
      active = false
    }
  }, [selected])

  const due = Number(selected?.Balance ?? Math.max(0, (Number(selected?.GrossAmt ?? 0) || 0) - (Number(selected?.ReceiptPaid ?? 0) || 0)))
  const selectedTests = detail?.tests ?? []
  const selectedReceipts = detail?.receipts ?? []

  return (
    <div
      className="flex h-[calc(100vh-32px)] flex-col gap-2 lg:h-[calc(100vh-112px)]"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}
    >
      {/* Hero */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-[#060b18] px-5 py-4 text-white shadow-xl shadow-indigo-950/30">
        <div className="pointer-events-none absolute inset-0 opacity-[0.13] [background-image:linear-gradient(rgba(255,255,255,0.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.4)_1px,transparent_1px)] [background-size:34px_34px]" aria-hidden />
        <div className="orb right-[-4rem] top-[-5rem] h-64 w-64 bg-indigo-500/40" aria-hidden />
        <div className="orb left-[-3rem] bottom-[-7rem] h-52 w-52 bg-cyan-400/25" aria-hidden />

        <div className="relative flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 shadow-lg shadow-indigo-500/40">
              <NotebookPen className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[17px] font-black tracking-tight">
                Diagnostic <span className="bg-gradient-to-r from-cyan-300 to-violet-300 bg-clip-text text-transparent">POS</span>
              </h1>
              <p className="truncate text-[11px] font-semibold text-slate-300">
                Registrations, dues and counter actions in one place
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black">
            <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 tabular-nums backdrop-blur">
              <ClipboardList className="h-3 w-3" /> {loading ? '…' : `${rows.length}${totalCases > rows.length ? ` of ${totalCases}` : ''} cases`}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 tabular-nums text-emerald-200 backdrop-blur">
              <Wallet className="h-3 w-3" /> {money(totals.paid)} collected here
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 tabular-nums text-amber-200 backdrop-blur">
              Due {money(totals.due)} here
            </span>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 font-mono text-[12px] font-black tabular-nums text-slate-100 backdrop-blur sm:inline-flex">
              <Clock3 className="h-3.5 w-3.5 text-cyan-300" /> {clock}
            </span>
            <button
              type="button"
              onClick={() => void load(startDate, endDate)}
              title="Refresh"
              className="rounded-xl border border-white/10 bg-white/[0.06] p-2 text-slate-200 transition hover:bg-white/15 hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => router.push('/')}
              title="Exit"
              aria-label="Exit"
              className="rounded-xl bg-red-500/85 p-2 text-white transition hover:bg-red-500"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* date range */}
        <div className="relative mt-3 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.07] px-3 py-1.5 backdrop-blur">
            <CalendarDays className="h-3.5 w-3.5 text-cyan-300" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-transparent text-[11.5px] font-bold text-white outline-none [color-scheme:dark]"
            />
          </label>
          <span className="text-[11px] font-black text-slate-400">→</span>
          <label className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.07] px-3 py-1.5 backdrop-blur">
            <CalendarDays className="h-3.5 w-3.5 text-cyan-300" />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-transparent text-[11.5px] font-bold text-white outline-none [color-scheme:dark]"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setStartDate(today())
              setEndDate(today())
            }}
            className="rounded-xl bg-white/10 px-3 py-1.5 text-[11px] font-black text-white transition hover:bg-white/20"
          >
            Today
          </button>
        </div>
      </div>

      {error && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-[11px] font-bold text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 gap-2">
        {/* Registrations */}
        <section className="flex min-h-0 w-[300px] shrink-0 flex-col overflow-hidden rounded-2xl border-0 bg-white shadow-sm">
          <div className="shrink-0 border-b border-slate-100 px-3 pt-2.5 pb-2">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-[11px] font-black uppercase tracking-wider text-slate-600">
                Registrations
              </h2>
              <span className="ml-auto rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-black text-indigo-700 tabular-nums">
                {visible.length}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 focus-within:border-indigo-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-100">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input
                ref={filterRef}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Name / case / phone…"
                className="h-8 w-full bg-transparent text-[11.5px] font-semibold text-slate-800 outline-none placeholder:font-normal placeholder:text-slate-400"
              />
              {filter && (
                <button type="button" onClick={() => setFilter('')} className="text-slate-400 hover:text-slate-600">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="theme-scroll min-h-0 flex-1 overflow-y-auto">
            {loading ? (
              <div className="space-y-1 p-2">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex animate-pulse items-center gap-2 rounded-xl bg-slate-50 p-2">
                    <div className="h-8 w-8 rounded-full bg-slate-200" />
                    <div className="flex-1 space-y-1">
                      <div className="h-2.5 w-24 rounded bg-slate-200" />
                      <div className="h-2 w-16 rounded bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : visible.length === 0 ? (
              <div className="flex flex-col items-center gap-1 px-3 py-10 text-slate-400">
                <Inbox className="h-6 w-6" />
                <p className="text-[11.5px] font-bold">No registrations</p>
                <p className="text-center text-[10.5px]">
                  {filter ? 'Nothing matches that search.' : 'Pick another date range.'}
                </p>
              </div>
            ) : (
              <ul className="p-1.5">
                {visible.map((b, i) => {
                  const id = String(b.CaseId ?? `row-${i}`)
                  const active = selected?.CaseId === b.CaseId
                  const bal = Number(b.Balance ?? Math.max(0, (Number(b.GrossAmt ?? 0) || 0) - (Number(b.ReceiptPaid ?? 0) || 0)))
                  return (
                    <li key={`${id}-${i}`}>
                      <button
                        type="button"
                        onClick={() => setSelected(b)}
                        className={`mb-1 flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left transition ${
                          active
                            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30'
                            : 'hover:bg-indigo-50/70'
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${
                            active ? 'bg-white/20 text-white' : 'bg-gradient-to-br from-indigo-500 to-violet-500 text-white'
                          }`}
                        >
                          {initials(b.PatientName)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-[12px] font-black ${active ? 'text-white' : 'text-slate-800'}`}>
                            {b.PatientName || '—'}
                          </span>
                          <span className={`block truncate font-mono text-[10px] font-bold ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                            {b.CaseNo ?? id}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className={`block text-[10px] font-bold tabular-nums ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                            {shortDate(b.CaseDate)}
                          </span>
                          {bal > 0 ? (
                            <span className={`block text-[10px] font-black tabular-nums ${active ? 'text-amber-200' : 'text-rose-600'}`}>
                              {money(bal)}
                            </span>
                          ) : (
                            <span className={`block text-[10px] font-black ${active ? 'text-emerald-200' : 'text-emerald-600'}`}>
                              Paid
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        {/* POS workspace */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
          {/* action cards */}
          <div className="grid shrink-0 grid-cols-2 gap-1.5 sm:grid-cols-4 xl:grid-cols-7">
            {ACTIONS.map(({ label, href, Icon, tone }) => (
              <button
                key={label}
                type="button"
                onClick={() => router.push(href)}
                className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white p-2.5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-transparent hover:shadow-lg"
              >
                <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${tone}`} aria-hidden />
                <span className={`mb-1.5 flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br ${tone} text-white shadow-sm`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="block text-[10.5px] leading-tight font-black text-slate-700 group-hover:text-slate-900">
                  {label}
                </span>
              </button>
            ))}
          </div>

          {!selected ? (
            <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-white text-slate-400">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-50">
                <Search className="h-6 w-6" />
              </span>
              <p className="text-[13px] font-black text-slate-500">Select a registration</p>
              <p className="max-w-xs text-center text-[11px]">
                Click a patient on the left to see their tests, payments and counter actions.
              </p>
            </section>
          ) : (
            <>
              {/* patient card */}
              <section className="shrink-0 overflow-hidden rounded-2xl border-0 bg-white shadow-sm">
                <div className="relative overflow-hidden bg-gradient-to-br from-indigo-950 via-indigo-900 to-violet-900 px-4 py-3 text-white">
                  <div className="orb right-[-2rem] top-[-3rem] h-32 w-32 bg-fuchsia-500/30" aria-hidden />
                  <div className="relative flex flex-wrap items-start gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-[15px] font-black backdrop-blur">
                      {initials(selected.PatientName)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-[15px] font-black">
                        {selected.PatientName || '—'}
                      </h2>
                      <p className="truncate font-mono text-[10.5px] font-bold text-indigo-200">
                        {selected.CaseNo ?? selected.CaseId} · {shortDate(selected.CaseDate)}
                        {selected.Age ? ` · ${selected.Age}${selected.AgeType === 'M' ? 'm' : selected.AgeType === 'D' ? 'd' : 'y'}` : ''}
                        {selected.Sex ? ` / ${selected.Sex}` : ''}
                      </p>
                      <p className="mt-0.5 truncate text-[10.5px] font-semibold text-indigo-200/80">
                        {[selected.Phone ?? selected.MobileNo, selected.DoctorName ? `Dr. ${selected.DoctorName}` : '', selected.AgentName ? `Agent ${selected.AgentName}` : '']
                          .filter(Boolean)
                          .join(' · ') || 'No contact on file'}
                      </p>
                    </div>
                    {/* quick actions */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { label: 'Case', href: `/CaseEntry?caseId=${encodeURIComponent(String(selected.CaseId ?? ''))}`, Icon: NotebookPen },
                        { label: 'Receipt', href: `/MoneyReceipt?reffId=${encodeURIComponent(String(selected.CaseId ?? ''))}&open=new`, Icon: Receipt },
                        { label: 'Charges', href: `/Opd_Other_Charges`, Icon: HandCoins },
                        { label: 'Lab', href: `/LaboratoryQuery?caseNo=${encodeURIComponent(String(selected.CaseNo ?? selected.CaseId ?? ''))}`, Icon: FlaskConical },
                        { label: 'Flow', href: `/CaseFlowExplorer?caseId=${encodeURIComponent(String(selected.CaseId ?? ''))}`, Icon: Network },
                      ].map(({ label, href, Icon }) => (
                        <a
                          key={label}
                          href={href}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[10px] font-black text-white transition hover:bg-white/20"
                        >
                          <Icon className="h-3 w-3" /> {label}
                          <ArrowUpRight className="h-2.5 w-2.5 opacity-60" />
                        </a>
                      ))}
                    </div>
                  </div>
                </div>

                {/* KPIs */}
                <div className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-4">
                  {[
                    { l: 'Gross billed', v: money(selected.GrossAmt ?? selected.Total), cls: 'text-slate-800' },
                    { l: 'Paid', v: money(selected.ReceiptPaid), cls: 'text-emerald-700' },
                    { l: 'Discount', v: money(selected.ReceiptDiscount), cls: 'text-violet-700' },
                    { l: 'Due', v: money(due), cls: due > 0 ? 'text-rose-600' : 'text-emerald-700' },
                  ].map((k) => (
                    <div key={k.l} className="bg-white px-3 py-2">
                      <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">{k.l}</p>
                      <p className={`text-[14px] font-black tabular-nums ${k.cls}`}>{k.v}</p>
                    </div>
                  ))}
                </div>

                {/* address */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 border-t border-slate-100 px-3 py-1.5 text-[10.5px] font-semibold text-slate-500">
                  <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">Address</span>
                  <span className="truncate">
                    {[selected.Add1, selected.Add2, selected.Add3].filter(Boolean).join(', ') || 'NA'}
                  </span>
                </div>
              </section>

              {/* tests + receipts */}
              <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border-0 bg-white shadow-sm">
                <div className="flex shrink-0 items-center gap-2 border-b border-slate-100 px-4 py-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                    <TestTube2 className="h-3.5 w-3.5" />
                  </span>
                  <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                    Tests
                  </h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-500 tabular-nums">
                    {detailLoading ? '…' : selectedTests.length}
                  </span>
                  {selectedReceipts.length > 0 && (
                    <span className="ml-auto rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-700 tabular-nums">
                      {selectedReceipts.length} receipt{selectedReceipts.length === 1 ? '' : 's'} ·{' '}
                      {money(selectedReceipts.reduce((s, r) => s + (Number(r.Amount) || 0), 0))}
                    </span>
                  )}
                </div>
                <div className="theme-scroll min-h-0 flex-1 overflow-auto">
                  {detailLoading ? (
                    <p className="flex items-center justify-center gap-2 py-10 text-[11.5px] font-bold text-slate-400">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading tests…
                    </p>
                  ) : selectedTests.length === 0 ? (
                    <p className="py-10 text-center text-[11.5px] font-bold text-slate-400">
                      No test lines on this case.
                    </p>
                  ) : (
                    <table className="w-full min-w-[560px] border-collapse text-xs">
                      <thead className="sticky top-0 z-10">
                        <tr className="bg-slate-800 text-left text-[9px] font-black uppercase tracking-wider text-white">
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Test</th>
                          <th className="px-3 py-2 text-right">Rate</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedTests.map((t, i) => {
                          const cancelled = String(t.CancelTast ?? '') === '1'
                          const reported = Boolean(t.ReportDate) || String(t.Delivery ?? '').toUpperCase() === 'Y'
                          return (
                            <tr key={`${t.TestId}-${i}`} className="border-t border-slate-100">
                              <td className="px-3 py-1.5 text-slate-400 tabular-nums">{i + 1}</td>
                              <td className="px-3 py-1.5 font-bold text-slate-800">
                                {t.TestName ?? `Test #${t.TestId}`}
                              </td>
                              <td className="px-3 py-1.5 text-right font-bold tabular-nums text-slate-700">
                                {money(t.Rate)}
                              </td>
                              <td className="px-3 py-1.5">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-black ${
                                    cancelled
                                      ? 'bg-red-100 text-red-700'
                                      : reported
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : 'bg-amber-100 text-amber-700'
                                  }`}
                                >
                                  {cancelled ? 'Cancelled' : reported ? 'Report done' : 'Pending'}
                                </span>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
