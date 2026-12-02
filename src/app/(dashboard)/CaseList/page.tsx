'use client'

/**
 * Ported from legacy `pages/bireswar_pages/outdoor/Other_Charges/CaseList.jsx`
 * (route `/CaseList`, section `diagnosis_caseEntry`).
 *
 * Legacy shape kept: List / Audit Logs tabs, date range defaulting to today,
 * patient-name + phone + case-no filters with the state persisted across visits,
 * page-aware SL numbers, "Showing X to Y of Z" pagination, and the legacy
 * columns (Action, SL No, Case No, Slip, Case Date, Patient Name, Agent Name,
 * Total, Adv, G.Total).
 *
 * Legacy differences worth naming:
 *
 * 1. The date window is only sent when neither patient name nor phone is
 *    typed, exactly like legacy's param builder.
 * 2. The doctor dropdown is retained from this app's earlier port even though
 *    legacy has none - it only narrows, never widens, the result set.
 * 3. Audit Logs reads this app's `/api/activity-log` (`action=edit_case_unlock`).
 *    Super admins see every cashier's unlock logs, everyone else sees only
 *    their own - same rule as legacy. The tab needs the Activity Log read
 *    permission; without it a note is shown instead of rows.
 * 4. All six legacy row actions are present with their sections: View
 *    (read-only sheet), Trace Flow (the case's journey), Edit, Open Files
 *    (Google Drive documents via `/api/case-files`), Delete, and WhatsApp
 *    (the `payment_received` template via the gated gateway route).
 */

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  FileText,
  Hash,
  History,
  Inbox,
  MessageCircle,
  PencilLine,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  User,
  Waypoints,
} from 'lucide-react'
import { FilesModal, TraceModal, CaseHistoryModal } from '@/components/case-list/case-modals'
import { CaseEntryModal } from '@/components/case-list/case-entry-modal'

type CaseRow = {
  CaseId: string
  CaseDate?: string | Date | null
  CaseNo?: string | null
  SlipNo?: number | null
  PatientName?: string | null
  Phone?: string | null
  Age?: number | null
  Sex?: string | null
  DoctorName?: string | null
  AgentId?: number | null
  AgentName?: string | null
  TestCount?: number | null
  Total?: number | null
  Advance?: number | null
  GrossAmt?: number | null
  Balance?: number | null
  ReceiptPaid?: number | null
}

type AuditLog = {
  id: number
  username?: string | null
  action?: string | null
  details?: string | null
  ipAddress?: string | null
  createdAt?: string | null
}

type Paging = { page: number; limit: number; total: number; totalPages: number }
type DoctorOpt = { DoctorId: number; Doctor: string }

const STORAGE_KEY = 'caseListSearch'
const PAGE_SIZE = 20

const inputCls =
  'rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition placeholder:font-semibold placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-100'

function readStored(): Record<string, string | number> {
  try {
    if (typeof window === 'undefined') return {}
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '{}') || {}
  } catch {
    return {}
  }
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function fmtDate(value: unknown): string {
  if (!value) return '—'
  try {
    const d = new Date(value as string | number)
    if (Number.isNaN(d.getTime())) return '—'
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
  } catch {
    return '—'
  }
}

function fmtDateTime(value: unknown): string {
  if (!value) return '—'
  try {
    const d = new Date(value as string | number)
    if (Number.isNaN(d.getTime())) return '—'
    return d.toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })
  } catch {
    return '—'
  }
}

function num(v: unknown): string {
  const n = Number(v ?? 0)
  return Number.isNaN(n) ? '—' : n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

const SUPER_ADMIN_NAMES = new Set(['lords', 'lordsYou', 'lords@kol'])

export default function CaseListPage() {
  const router = useRouter()
  const stored = readStored()
  const [activeTab, setActiveTab] = useState<'list' | 'logs'>('list')

  const [rows, setRows] = useState<CaseRow[]>([])
  const [paging, setPaging] = useState<Paging>({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 })
  const [loading, setLoading] = useState(true)
  const [fromDate, setFromDate] = useState<string>(String(stored.startDate ?? todayIso()))
  const [toDate, setToDate] = useState<string>(String(stored.endDate ?? todayIso()))
  const [patientName, setPatientName] = useState<string>(String(stored.patientName ?? ''))
  const [phone, setPhone] = useState<string>(String(stored.phone ?? ''))
  const [caseNo, setCaseNo] = useState<string>(String(stored.regId ?? ''))
  const [doctorFilter, setDoctorFilter] = useState('')
  const [doctors, setDoctors] = useState<DoctorOpt[]>([])
  const [error, setError] = useState('')
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [viewId, setViewId] = useState<string | null>(null)
  const [traceId, setTraceId] = useState<string | null>(null)
  const [historyId, setHistoryId] = useState<string | null>(null)
  const [filesId, setFilesId] = useState<string | null>(null)
  const [waSending, setWaSending] = useState<string | null>(null)
  const [waNote, setWaNote] = useState('')

  const [me, setMe] = useState<{ userName: string | null; adminLevel: unknown }>({ userName: null, adminLevel: null })
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [logsPaging, setLogsPaging] = useState({ page: 1, limit: 20, total: 0, pages: 1 })
  const [logsError, setLogsError] = useState('')

  useEffect(() => {
    fetch('/api/doctors?status=on')
      .then((r) => r.json())
      .then((res) => {
        if (res.success) setDoctors(res.data ?? [])
      })
      .catch(() => {})
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((res) => {
        if (res?.user) setMe({ userName: res.user.userName ?? null, adminLevel: res.user.adminLevel ?? null })
      })
      .catch(() => {})
  }, [])

  const isSuperAdmin =
    me.adminLevel === 1 ||
    me.adminLevel === '1' ||
    me.adminLevel === 'Y' ||
    me.adminLevel === true ||
    SUPER_ADMIN_NAMES.has(me.userName ?? '')

  const load = useCallback(
    async (page = 1, opts?: { resetPage?: boolean }) => {
      setLoading(true)
      setError('')
      const p = opts?.resetPage ? 1 : page
      const qs = new URLSearchParams({ page: String(p), limit: String(PAGE_SIZE) })
      const name = patientName.trim()
      const ph = phone.trim()
      const cno = caseNo.trim()
      if (name) qs.set('patientName', name)
      if (ph) qs.set('phone', ph)
      if (cno) qs.set('caseNo', cno)
      // Legacy only sends the date window when neither name nor phone is typed.
      if (!name && !ph) {
        if (fromDate) qs.set('fromDate', fromDate)
        if (toDate) qs.set('toDate', toDate)
      }
      if (doctorFilter) qs.set('doctorId', doctorFilter)
      try {
        const res = await fetch(`/api/cases?${qs.toString()}`).then((r) => r.json())
        if (!res.success) {
          setError(res.message || 'Failed to load cases')
          return
        }
        setRows(res.data ?? [])
        setPaging({
          page: res.pagination?.page ?? 1,
          limit: PAGE_SIZE,
          total: res.pagination?.total ?? 0,
          totalPages: res.pagination?.totalPages ?? 0,
        })
      } catch {
        setError('Network error while loading cases')
      } finally {
        setLoading(false)
      }
    },
    [patientName, phone, caseNo, fromDate, toDate, doctorFilter]
  )

  useEffect(() => {
    const t = setTimeout(() => load(Number(stored.page) || 1), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Persist filters like legacy so Back returns to the same view.
  useEffect(() => {
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          startDate: fromDate,
          endDate: toDate,
          patientName,
          phone,
          regId: caseNo,
          page: paging.page,
        })
      )
    } catch {}
  }, [fromDate, toDate, patientName, phone, caseNo, paging.page])

  const handleClear = () => {
    const t = todayIso()
    setFromDate(t)
    setToDate(t)
    setPatientName('')
    setPhone('')
    setCaseNo('')
    setDoctorFilter('')
    try {
      sessionStorage.removeItem(STORAGE_KEY)
    } catch {}
    setTimeout(() => {
      const qs = new URLSearchParams({ page: '1', limit: String(PAGE_SIZE), fromDate: t, toDate: t })
      setLoading(true)
      fetch(`/api/cases?${qs.toString()}`)
        .then((r) => r.json())
        .then((res) => {
          if (res.success) {
            setRows(res.data ?? [])
            setPaging({ page: 1, limit: PAGE_SIZE, total: res.pagination?.total ?? 0, totalPages: res.pagination?.totalPages ?? 0 })
          }
        })
        .catch(() => {})
        .finally(() => setLoading(false))
    }, 0)
  }

  const handleDelete = async (caseId: string) => {
    setDeleting(true)
    setError('')
    try {
      const res = await fetch(`/api/cases/${caseId}`, { method: 'DELETE' }).then((r) => r.json())
      if (!res.success) {
        setError(res.message || 'Delete failed')
        setConfirmDel(null)
        return
      }
      setConfirmDel(null)
      await load(paging.page > 1 && rows.length === 1 ? paging.page - 1 : paging.page)
    } catch {
      setError('Network error during delete')
    } finally {
      setDeleting(false)
    }
  }

  const sendWhatsApp = async (caseId: string, patientName: string | null | undefined) => {
    setWaSending(caseId)
    setWaNote('')
    setError('')
    try {
      const res = await fetch(`/api/cases/${caseId}/whatsapp`, { method: 'POST' }).then((r) => r.json())
      if (!res.success) {
        setError(res.message || 'WhatsApp send failed')
        return
      }
      setWaNote(`WhatsApp sent to ${patientName || 'patient'}!`)
    } catch {
      setError('Network error sending WhatsApp')
    } finally {
      setWaSending(null)
    }
  }

  const loadLogs = useCallback(
    async (page = 1) => {
      setLogsLoading(true)
      setLogsError('')
      try {
        const qs = new URLSearchParams({ action: 'edit_case_unlock', page: String(page), limit: '20' })
        if (!isSuperAdmin && me.userName) qs.set('username', me.userName)
        const res = await fetch(`/api/activity-log?${qs.toString()}`).then((r) => r.json())
        if (!res.success) {
          setLogsError(res.message || 'Could not load audit logs')
          setLogs([])
          return
        }
        setLogs(res.data ?? [])
        const total = res.total ?? 0
        setLogsPaging({ page: res.page ?? page, limit: 20, total, pages: Math.max(1, Math.ceil(total / 20)) })
      } catch {
        setLogsError('Network error while loading audit logs')
      } finally {
        setLogsLoading(false)
      }
    },
    [isSuperAdmin, me.userName]
  )

  useEffect(() => {
    if (activeTab === 'logs') {
      const t = setTimeout(() => loadLogs(1), 0)
      return () => clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, loadLogs])

  const from = (paging.page - 1) * paging.limit
  const showingFrom = paging.total === 0 ? 0 : from + 1
  const showingTo = Math.min(from + paging.limit, paging.total)

  return (
    <div className="flex min-h-0 flex-col gap-3 min-h-[calc(100dvh-32px)] lg:min-h-0" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}>
      {/* ---------------------------------------------------------- hero */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-cyan-950 via-sky-900 to-blue-800 px-5 py-5 text-white shadow-lg">
        <div className="orb left-[8%] top-[-60%] h-[22rem] w-[22rem] bg-cyan-400/25" aria-hidden />
        <div className="orb right-[-4%] bottom-[-80%] h-[24rem] w-[24rem] bg-blue-500/25" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-70" aria-hidden />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner backdrop-blur">
                <ClipboardList className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-black tracking-wide uppercase">
                  {activeTab === 'list' ? 'Case List' : 'Case Edit Audit Logs'}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-bold">
                  <p className="truncate text-[11px] font-semibold text-sky-100">
                    {activeTab === 'list'
                      ? 'Diagnostic cases · search, edit and audit'
                      : isSuperAdmin
                        ? 'System-wide unlock logs for all cashiers'
                        : 'Your own case edit logs'}
                  </p>
                  {activeTab === 'list' && (
                    <span className="rounded-full bg-white/15 px-2.5 py-1 whitespace-nowrap tabular-nums backdrop-blur">
                      {loading ? 'Syncing…' : `${paging.total.toLocaleString('en-IN')} cases`}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="flex rounded-xl bg-black/25 p-1 backdrop-blur">
              <button
                type="button"
                onClick={() => setActiveTab('list')}
                className={`rounded-lg px-3.5 py-1.5 text-[11px] font-black whitespace-nowrap transition ${
                  activeTab === 'list' ? 'bg-white text-sky-950 shadow' : 'text-white/70 hover:text-white'
                }`}
              >
                List
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('logs')}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[11px] font-black whitespace-nowrap transition ${
                  activeTab === 'logs' ? 'bg-white text-sky-950 shadow' : 'text-white/70 hover:text-white'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Audit Logs
              </button>
            </div>
            {activeTab === 'list' && (
              <>
                <button
                  type="button"
                  onClick={() => router.back()}
                  title="Back"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white transition hover:bg-white hover:text-sky-950"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => load(1, { resetPage: true })}
                  title="Refresh"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white transition hover:bg-white hover:text-sky-950"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
                <Link
                  href="/CaseEntry"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-[12px] font-black text-sky-950 shadow-lg transition hover:bg-sky-50"
                >
                  <Plus className="h-4 w-4" /> Add New Case
                </Link>
              </>
            )}
          </div>
        </div>

        {activeTab === 'list' && (
          <div className="relative grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { l: 'Showing', v: loading ? '…' : rows.length.toLocaleString('en-IN'), Icon: ClipboardList, bar: 'from-sky-500 to-cyan-400' },
              { l: 'Total Cases', v: loading ? '…' : paging.total.toLocaleString('en-IN'), Icon: Hash, bar: 'from-cyan-500 to-teal-400' },
              { l: 'Tests', v: loading ? '…' : rows.reduce((s, r) => s + Number(r.TestCount ?? 0), 0).toLocaleString('en-IN'), Icon: FileText, bar: 'from-indigo-500 to-violet-400' },
              { l: 'Gross (page)', v: loading ? '…' : `₹${rows.reduce((s, r) => s + Number(r.GrossAmt ?? 0), 0).toLocaleString('en-IN')}`, Icon: Hash, bar: 'from-amber-500 to-orange-400' },
            ].map(({ l, v, Icon, bar }) => (
              <div key={l} className="flex items-center gap-2.5 rounded-xl bg-white/[0.08] px-3 py-2 backdrop-blur">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${bar} text-white shadow`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[9px] font-bold tracking-wider text-sky-200/80 uppercase">{l}</span>
                  <span className="block truncate text-[14px] font-black text-white tabular-nums">{v}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {error && activeTab === 'list' && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-[11px] font-bold text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="underline">
            Dismiss
          </button>
        </div>
      )}
      {waNote && activeTab === 'list' && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-[11px] font-bold text-emerald-700">
          <span>{waNote}</span>
          <button type="button" onClick={() => setWaNote('')} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'list' ? (
        <>
          {/* ---------------------------------------------------------- filters */}
          <section className="shrink-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-cyan-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-cyan-100">
                <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="bg-transparent text-[12px] font-bold text-slate-700 outline-none" />
              </label>
              <span className="pb-2.5 text-xs font-black text-slate-300">→</span>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-cyan-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-cyan-100">
                <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
                <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="bg-transparent text-[12px] font-bold text-slate-700 outline-none" />
              </label>
              <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-cyan-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-cyan-100 sm:max-w-[190px]">
                <User className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && load(1, { resetPage: true })}
                  placeholder="Patient Name"
                  className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none placeholder:text-slate-400"
                />
              </label>
              <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-cyan-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-cyan-100 sm:max-w-[160px]">
                <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && load(1, { resetPage: true })}
                  placeholder="Phone"
                  className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none placeholder:text-slate-400"
                />
              </label>
              <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-cyan-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-cyan-100 sm:max-w-[160px]">
                <Hash className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  value={caseNo}
                  onChange={(e) => setCaseNo(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && load(1, { resetPage: true })}
                  placeholder="Case No"
                  className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none placeholder:text-slate-400"
                />
              </label>
              <select value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)} className={`${inputCls} shrink-0`} title="Doctor">
                <option value="">All Doctors</option>
                {doctors.map((d) => (
                  <option key={d.DoctorId} value={d.DoctorId}>
                    {d.Doctor}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => load(1, { resetPage: true })}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-sky-700 px-4 text-xs font-black text-white shadow transition hover:bg-sky-800"
              >
                <Search className="h-3.5 w-3.5" /> Search
              </button>
              <button
                type="button"
                onClick={handleClear}
                title="Reset to today"
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-slate-100 px-4 text-xs font-black text-slate-500 transition hover:bg-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Clear
              </button>
            </div>
          </section>

          {/* ---------------------------------------------------------- table */}
          <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1060px] border-collapse text-[12px]">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-gradient-to-r from-sky-800 via-sky-700 to-indigo-700 text-left text-[10px] font-black tracking-wider text-white uppercase shadow-[0_2px_0_0_rgba(56,189,248,0.4)]">
                    <th className="sticky left-0 bg-sky-800 px-3 py-2.5 border-r border-white/15">Action</th>
                    <th className="px-3 py-2.5 text-center border-r border-white/15">SL No.</th>
                    <th className="px-3 py-2.5 border-r border-white/15">Case No.</th>
                    <th className="px-3 py-2.5 text-center border-r border-white/15">Slip</th>
                    <th className="px-3 py-2.5 border-r border-white/15">Case Date</th>
                    <th className="px-3 py-2.5 border-r border-white/15">Patient Name</th>
                    <th className="px-3 py-2.5 border-r border-white/15">Agent Name</th>
                    <th className="px-3 py-2.5 text-right border-r border-white/15">Total</th>
                    <th className="px-3 py-2.5 text-right border-r border-white/15">Adv</th>
                    <th className="px-3 py-2.5 text-right">G.Total</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-10 text-center text-[12px] font-semibold text-slate-400">
                        Loading cases…
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-10 text-center">
                        <div className="flex flex-col items-center gap-1 text-slate-400">
                          <Inbox className="h-6 w-6" />
                          <p className="text-[12px] font-semibold">No cases found.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    rows.map((r, index) => (
                      <tr key={r.CaseId} className={`border-t border-slate-100 transition ${index % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-gradient-to-r hover:from-sky-50 hover:to-indigo-50/40`}>
                        <td className="sticky left-0 bg-inherit px-3 py-2 shadow-[1px_0_0_rgba(15,23,42,0.06)]">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => setViewId(r.CaseId)}
                              className="rounded-lg p-1.5 text-blue-500 transition hover:bg-blue-50 hover:text-blue-700"
                              title="View (read-only case sheet)"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setTraceId(r.CaseId)}
                              className="rounded-lg p-1.5 text-cyan-600 transition hover:bg-cyan-50 hover:text-cyan-800"
                              title="Trace Flow"
                            >
                              <Waypoints className="h-4 w-4" />
                            </button>
                            <Link
                              href={`/CaseEntry?caseId=${encodeURIComponent(r.CaseId)}`}
                              className="rounded-lg p-1.5 text-emerald-600 transition hover:bg-emerald-50 hover:text-emerald-800"
                              title="Edit"
                            >
                              <PencilLine className="h-4 w-4" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => setFilesId(r.CaseId)}
                              className="rounded-lg p-1.5 text-sky-500 transition hover:bg-sky-50 hover:text-sky-700"
                              title="Open Files"
                            >
                              <FileText className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setHistoryId(r.CaseId)}
                              className="rounded-lg p-1.5 text-amber-500 transition hover:bg-amber-50 hover:text-amber-700"
                              title="Case Version History & Audit Trail"
                            >
                              <History className="h-4 w-4" />
                            </button>
                            {confirmDel === r.CaseId ? (
                              <span className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={deleting}
                                  onClick={() => handleDelete(r.CaseId)}
                                  className="rounded-lg bg-red-600 px-2 py-1 text-[10px] font-black text-white hover:bg-red-700"
                                >
                                  {deleting ? '…' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDel(null)}
                                  className="rounded-lg bg-slate-200 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-300"
                                >
                                  No
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDel(r.CaseId)}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                                title="Delete"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => sendWhatsApp(r.CaseId, r.PatientName)}
                              disabled={waSending === r.CaseId}
                              className="rounded-lg p-1.5 text-emerald-500 transition hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
                              title="Send WhatsApp"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-center font-black text-slate-300 tabular-nums">
                          {from + index + 1}
                        </td>
                        <td
                          className="cursor-help px-3 py-2 whitespace-nowrap"
                          title={`Case ${r.CaseNo ?? r.CaseId} · ${r.TestCount ?? 0} test${(r.TestCount ?? 0) === 1 ? '' : 's'} in this bill`}
                        >
                          <span className="font-bold text-slate-800">{r.CaseNo ?? r.CaseId}</span>
                          <span className="ml-1.5 inline-block rounded-full bg-sky-100 px-1.5 py-px text-[9px] font-black whitespace-nowrap text-sky-700 tabular-nums">
                            {r.TestCount ?? 0} test{(r.TestCount ?? 0) === 1 ? '' : 's'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-center text-slate-500 tabular-nums">{r.SlipNo ?? '—'}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-500">{fmtDate(r.CaseDate)}</td>
                        <td className="px-3 py-2 font-bold text-slate-800">{r.PatientName ?? '—'}</td>
                        <td className="px-3 py-2 text-slate-500">{r.AgentName ?? ''}</td>
                        <td className="px-3 py-2 text-right whitespace-nowrap text-slate-700 tabular-nums">₹{num(r.Total)}</td>
                        <td className="px-3 py-2 text-right whitespace-nowrap text-slate-700 tabular-nums">₹{num(r.Advance)}</td>
                        <td className="px-3 py-2 text-right">
                          <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 font-black whitespace-nowrap text-emerald-700 tabular-nums">
                            ₹{num(r.GrossAmt)}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5">
              <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                Showing {showingFrom} to {showingTo} of {paging.total.toLocaleString('en-IN')} entries
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={paging.page <= 1}
                  onClick={() => load(paging.page - 1)}
                  className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-black text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </button>
                <span className="rounded-lg bg-sky-700 px-2.5 py-1.5 text-[11px] font-black text-white tabular-nums">
                  {paging.page}/{Math.max(paging.totalPages, 1)}
                </span>
                <button
                  type="button"
                  disabled={paging.page >= paging.totalPages}
                  onClick={() => load(paging.page + 1)}
                  className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-black text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>
        </>
      ) : (
        <>
          {/* ---------------------------------------------------------- audit logs */}
          <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-sky-100 bg-sky-50/60 px-4 py-3 text-[11px] leading-relaxed font-semibold text-sky-800">
              <strong>Audit Compliance Transparency:</strong> All completed case entry edits require
              mandatory unlocking and justification.{' '}
              {isSuperAdmin
                ? 'As Super Admin, you are viewing the complete system-wide edit logs for all cashiers.'
                : 'You are currently viewing your own personal case edit logs.'}
            </div>
            {logsError ? (
              <p className="px-4 py-8 text-center text-[12px] font-bold text-red-600">{logsError}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-[12px]">
                  <thead className="sticky top-0">
                    <tr className="bg-gradient-to-r from-sky-800 via-sky-700 to-indigo-700 text-left text-[10px] font-black tracking-wider text-white uppercase">
                      <th className="px-4 py-2.5 border-r border-white/15">Timestamp</th>
                      <th className="px-4 py-2.5 border-r border-white/15">Action By</th>
                      <th className="px-4 py-2.5 border-r border-white/15">Audit Details / Justification</th>
                      <th className="px-4 py-2.5">IP Address</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logsLoading ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-slate-400">Loading audit trail…</td>
                      </tr>
                    ) : logs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-slate-400">No case edit logs found.</td>
                      </tr>
                    ) : (
                      logs.map((log) => (
                        <tr key={log.id} className="border-t border-slate-100 align-top transition hover:bg-sky-50/50">
                          <td className="px-4 py-2 whitespace-nowrap text-slate-500">{fmtDateTime(log.createdAt)}</td>
                          <td className="px-4 py-2">
                            <span className="inline-block rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                              {log.username ?? '—'}
                            </span>
                          </td>
                          <td className="px-4 py-2">
                            <div className="text-[11px] font-black text-red-600 uppercase">
                              {(log.action ?? '').replace(/_/g, ' ')}
                            </div>
                            <div className="break-words text-slate-600">{log.details ?? ''}</div>
                          </td>
                          <td className="px-4 py-2 font-mono text-[11px] text-slate-400">{log.ipAddress ?? '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5">
              <button
                type="button"
                disabled={logsPaging.page <= 1}
                onClick={() => loadLogs(logsPaging.page - 1)}
                className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-black text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                Page <strong>{logsPaging.page}</strong> of <strong>{logsPaging.pages}</strong> — Total Audit Records: {logsPaging.total}
              </span>
              <button
                type="button"
                disabled={logsPaging.page >= logsPaging.pages}
                onClick={() => loadLogs(logsPaging.page + 1)}
                className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-black text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>
        </>
      )}

      {viewId && <CaseEntryModal caseId={viewId} onClose={() => setViewId(null)} />}
      {traceId && <TraceModal caseId={traceId} onClose={() => setTraceId(null)} />}
      {filesId && <FilesModal caseId={filesId} onClose={() => setFilesId(null)} />}
      {historyId && <CaseHistoryModal caseId={historyId} onClose={() => setHistoryId(null)} />}
    </div>
  )
}
