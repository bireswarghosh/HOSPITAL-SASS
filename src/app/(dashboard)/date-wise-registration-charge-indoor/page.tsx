'use client'

/**
 * Date-wise IPD admission register - `/date-wise-registration-charge-indoor`
 * (Indoor Report section).
 *
 * Port of the legacy `pages/DateWiseAdmReg.jsx` (`GET /admission/filter`):
 * every indoor admission in the range with a department-wise breakdown and a
 * TOTAL ADMISSIONS box on the print. The legacy print listed ten hardcoded
 * bed-type lines that were always 0 — here each line carries its counted
 * admissions, which is what the DEPARTMENT-WISE title promises.
 *
 * The OPD registration-charge screen keeps living at
 * `/date-wise-registration-charge` (Outdoor Report); this is its indoor
 * sibling, reachable from the Indoor Report menu.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  BedDouble,
  Building2,
  CalendarDays,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Printer,
  Search,
  UserRound,
  X,
} from 'lucide-react'
import { todayLocal } from '@/lib/package-window'

type AdmRow = {
  AdmitionId?: string
  AdmitionNo?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  AdmitionDate?: string | null
  AdmitionTime?: string | null
  Age?: number | string | null
  Sex?: string | null
  Bed?: string | null
  DepartmentName?: string | null
}

type DeptCount = { department: string; count: number }

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const FILTER_KEY = 'dar:list-filter'

type Filter = { fromDate: string; toDate: string }

const defaultFilter = (): Filter => ({ fromDate: todayLocal(), toDate: todayLocal() })

function readStoredFilter(): Filter | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(FILTER_KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as Partial<Filter>
    let fromDate = typeof p.fromDate === 'string' && ISO_DAY.test(p.fromDate) ? p.fromDate : defaultFilter().fromDate
    let toDate = typeof p.toDate === 'string' && ISO_DAY.test(p.toDate) ? p.toDate : defaultFilter().toDate
    if (fromDate > toDate) [fromDate, toDate] = [toDate, fromDate]
    return { fromDate, toDate }
  } catch {
    return null
  }
}

function writeStoredFilter(f: Filter) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(FILTER_KEY, JSON.stringify(f))
  } catch {
    // Storage blocked: the filter still works for this visit.
  }
}

const fmtDay = (v: unknown) => {
  if (!v) return '—'
  const s = String(v).slice(0, 10)
  const d = new Date(`${s}T00:00:00`)
  return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

const money = (v: unknown) =>
  Number(v ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function DatewiseAdmissionRegisterPage() {
  const router = useRouter()
  const [filter, setFilter] = useState<Filter>(() => defaultFilter())
  const [ready, setReady] = useState(false)
  const [rows, setRows] = useState<AdmRow[]>([])
  const [byDepartment, setByDepartment] = useState<DeptCount[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null)
  const [relLoading, setRelLoading] = useState(false)
  const [rel, setRel] = useState<{
    charges: number
    visits: number
    transfers: number
    certificates: { id: string; no: string }[]
    bills: { id: string; no: string }[]
    receipts: { count: number; total: number }
  } | null>(null)

  const flash = (tone: 'ok' | 'bad', text: string) => {
    setNotice({ tone, text })
    window.setTimeout(() => setNotice(null), 4500)
  }

  const load = useCallback(async (f: Filter) => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ fromDate: f.fromDate, toDate: f.toDate })
      const j = await fetch(`/api/admissions/register?${qs.toString()}`, {
        cache: 'no-store',
      }).then((r) => r.json())
      if (!j.success) {
        setRows([])
        setByDepartment([])
        setTotal(0)
        flash('bad', j.message ?? 'Could not load the register')
        return
      }
      setRows(j.data ?? [])
      setByDepartment(j.byDepartment ?? [])
      setTotal(Number(j.total ?? 0))
    } catch {
      setRows([])
      setByDepartment([])
      setTotal(0)
      flash('bad', 'Network error while loading the register')
    } finally {
      setLoading(false)
    }
  }, [])

  // First visit: restore the stored range, or fall back to today.
  const prevDates = useRef({ from: '', to: '' })
  useEffect(() => {
    const next = readStoredFilter() ?? defaultFilter()
    const t = setTimeout(() => {
      setFilter(next)
      setReady(true)
      prevDates.current = { from: next.fromDate, to: next.toDate }
      void load(next)
    }, 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!ready) return
    writeStoredFilter(filter)
  }, [ready, filter])

  // Auto-reload the moment a date is picked (mount is covered above).
  useEffect(() => {
    if (!ready) return
    if (prevDates.current.from === filter.fromDate && prevDates.current.to === filter.toDate) return
    prevDates.current = { from: filter.fromDate, to: filter.toDate }
    const t = setTimeout(() => void load(filter), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, filter.fromDate, filter.toDate])

  const resetFilter = () => {
    const d = defaultFilter()
    setFilter(d)
    prevDates.current = { from: d.fromDate, to: d.toDate }
    void load(d)
  }

  /* Escape dismisses the detail popup; the page behind must not scroll. */
  useEffect(() => {
    if (!detailId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetailId(null)
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [detailId])
  /* Admission detail popup: full record + live counts of every linked record. */
  useEffect(() => {
    if (!detailId) {
      setDetail(null)
      setRel(null)
      return
    }
    let live = true
    setDetail(null)
    setRel(null)
    setRelLoading(true)
    ;(async () => {
      try {
        const enc = encodeURIComponent(detailId)
        const get = async (url: string) => {
          try {
            const j = await fetch(url, { cache: 'no-store' }).then((r) => r.json())
            return j.success ? (j.data ?? j) : null
          } catch {
            return null
          }
        }
        const [adm, charges, visits, beds, certs, bills, receipts] = await Promise.all([
          get(`/api/admissions/${enc}`).then((d) => (d && (d.admission ?? d)) as Record<string, unknown> | null),
          get(`/api/admission-charges?admissionId=${enc}`).then((d) => (Array.isArray(d) ? d : [])),
          get(`/api/doctor-visits?admissionId=${enc}`).then((d) => (Array.isArray(d) ? d : [])),
          get(`/api/admition-beds?admissionId=${enc}`).then((d) => (Array.isArray(d?.data ?? d) ? (d.data ?? d) : [])),
          get(`/api/discert?AdmitionId=${enc}&limit=50`).then((d) => (Array.isArray(d) ? d : [])),
          get(`/api/fb?search=${enc}&limit=20`).then((d) => (Array.isArray(d?.data ?? d) ? (d.data ?? d) : [])),
          get(`/api/indoor-money-receipts?admissionId=${enc}&limit=100`).then((d) => (Array.isArray(d?.data ?? d) ? (d.data ?? d) : [])),
        ])
        if (!live) return
        setDetail(adm)
        setRel({
          charges: (charges as unknown[]).length,
          visits: (visits as unknown[]).length,
          transfers: (beds as unknown[]).length,
          certificates: (certs as Record<string, unknown>[]).map((c) => ({
            id: String(c.DisCerId ?? ''),
            no: String(c.DisCerNo ?? c.DisCerId ?? ''),
          })).filter((c) => c.id),
          bills: (bills as Record<string, unknown>[]).map((b) => ({
            id: String(b.FinalBillId ?? ''),
            no: String(b.BillNo ?? b.FinalBillId ?? ''),
          })).filter((b) => b.id),
          receipts: {
            count: (receipts as Record<string, unknown>[]).length,
            total: (receipts as Record<string, unknown>[]).reduce((s, r) => s + (Number(r.Amount) || 0), 0),
          },
        })
      } finally {
        if (live) setRelLoading(false)
      }
    })()
    return () => {
      live = false
    }
  }, [detailId])

  const buildCsv = () => {
    if (rows.length === 0) return
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines = [
      ['SL', 'Admission Date', 'Admission No', 'Patient Name', 'Age', 'Sex', 'Phone', 'Department', 'Bed'].join(','),
    ]
    rows.forEach((r, i) => {
      lines.push(
        [
          i + 1,
          q(fmtDay(r.AdmitionDate)),
          q(r.AdmitionNo ?? r.AdmitionId ?? ''),
          q(r.PatientName ?? ''),
          q(r.Age ?? ''),
          q(r.Sex ?? ''),
          q(r.PhoneNo ?? ''),
          q(r.DepartmentName ?? 'General'),
          q(r.Bed ?? ''),
        ].join(',')
      )
    })
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Datewise_Admission_Register_${filter.fromDate}_to_${filter.toDate}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const printReport = async () => {
    if (rows.length === 0) {
      flash('bad', 'No data to print for this range')
      return
    }
    let hospital = {
      name: 'LORDS HEALTH CARE (NURSING HOME)',
      address: '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.',
      phone: '8272904444 | HELPLINE-7003378414 | Toll Free No:-1800-309-0895',
      email: 'patientdesk@lordshealthcare.org',
    }
    try {
      const j = await fetch('/api/hospital-settings', { cache: 'no-store' }).then((r) => r.json())
      if (j?.success && j.data) {
        hospital = {
          name: j.data.hospitalName || hospital.name,
          address: String(j.data.address || hospital.address),
          phone: [j.data.phone, j.data.email, j.data.website].filter(Boolean).join('  |  ') || hospital.phone,
          email: j.data.email || hospital.email,
        }
      }
    } catch {
      // keep defaults
    }

    const deptRows = byDepartment
      .map((d, i) => `<p>${i + 1} &nbsp; ${esc(d.department.toUpperCase())} : ${d.count}</p>`)
      .join('')
    const now = new Date()
    const printDate = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${(() => {
      let h = now.getHours()
      const a = h >= 12 ? 'PM' : 'AM'
      h = h % 12 || 12
      return `${String(h).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}${a}`
    })()}`

    const win = window.open('', '_blank', 'width=1000,height=800')
    if (!win) {
      flash('bad', 'Allow pop-ups to print the report.')
      return
    }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>Department-wise Admission Register</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 40px; color: #000; }
        .center { text-align: center; font-weight: bold; }
        .title-red { color: red; font-weight: bold; text-align: center; margin-top: 20px; text-transform: uppercase; }
        .section { margin-top: 30px; margin-left: 50px; font-size: 16px; }
        .section p { margin: 6px 0; }
        .total-box { margin-top: 40px; border: 1px solid #000; padding: 10px; width: 320px; margin-left: 50px; font-weight: bold; }
        .print-meta { margin-top: 24px; margin-left: 50px; font-size: 11px; font-weight: bold; }
        .org { font-size: 18px; } .addr { font-size: 12px; font-weight: normal; }
      </style></head><body>
      <div class="center"><span class="org">${esc(hospital.name)}</span><br /><span class="addr">${esc(hospital.address).replace(/\n/g, '<br/>')}</span><br /><span class="addr">${esc(hospital.phone)}</span></div>
      <div class="title-red">Department-wise Admission Register</div>
      <div class="center" style="margin-top: 10px;">From: ${esc(fmtDay(filter.fromDate))} &nbsp; To : ${esc(fmtDay(filter.toDate))}</div>
      <div class="section">${deptRows}</div>
      <div class="total-box">TOTAL ADMISSIONS : ${total}</div>
      <div class="print-meta">Print Date &Time : ${esc(printDate)}</div>
      </body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => {
      win.print()
      win.close()
    }, 250)
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-3 pb-8" style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-[#070a16] px-4 py-4 text-white shadow-lg sm:px-5">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="absolute right-[6%] top-[-110%] h-[14rem] w-[14rem] rounded-full bg-teal-600/30 blur-3xl" />
          <div className="absolute bottom-[-130%] left-[38%] h-[12rem] w-[12rem] rounded-full bg-cyan-500/25 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 via-cyan-500 to-sky-500 shadow-md shadow-teal-500/40">
              <Building2 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                Datewise <span className="bg-gradient-to-r from-teal-300 via-cyan-300 to-sky-300 bg-clip-text text-transparent">Admission Register</span>
              </h1>
              <p className="truncate text-[10.5px] font-semibold text-teal-100/70">
                Indoor admissions · {total} in range · {byDepartment.length} departments
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1 ring-1 ring-white/15">
              <input
                type="date"
                value={filter.fromDate}
                max={filter.toDate || undefined}
                onChange={(e) => setFilter((f) => ({ ...f, fromDate: e.target.value }))}
                className="h-7 rounded-lg bg-transparent px-2 text-[11px] font-bold text-white outline-none [color-scheme:dark]"
              />
              <span className="text-white/40">→</span>
              <input
                type="date"
                value={filter.toDate}
                min={filter.fromDate || undefined}
                onChange={(e) => setFilter((f) => ({ ...f, toDate: e.target.value }))}
                className="h-7 rounded-lg bg-transparent px-2 text-[11px] font-bold text-white outline-none [color-scheme:dark]"
              />
            </div>
            <button
              type="button"
              onClick={resetFilter}
              className="h-8 rounded-lg bg-white/10 px-2.5 text-[10.5px] font-black text-white ring-1 ring-white/15 transition hover:bg-white/20"
            >
              Today
            </button>
            <button
              type="button"
              onClick={buildCsv}
              disabled={rows.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-teal-500 px-2.5 text-[10.5px] font-black text-white shadow-sm transition hover:bg-teal-400 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() => void printReport()}
              disabled={rows.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-[10.5px] font-black text-slate-800 shadow-sm transition hover:bg-slate-100 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" /> Print Report
            </button>
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-[10.5px] font-black text-white ring-1 ring-white/15 transition hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
          </div>
        </div>
      </section>

      {notice ? (
        <div
          className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-[11.5px] font-bold ${
            notice.tone === 'ok' ? 'border border-emerald-200 bg-emerald-50 text-emerald-700' : 'border border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <span className="flex-1">{notice.text}</span>
          <button type="button" className="underline" onClick={() => setNotice(null)}>Dismiss</button>
        </div>
      ) : null}

      {/* ── Related links ── */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-bold text-slate-600 shadow-sm">
        <span className="font-black uppercase tracking-[0.12em] text-slate-400">Related:</span>
        <a href="/date-wise-registration-charge" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-teal-500 hover:text-white">OPD Registration Charge</a>
        <a href="/PatientRegistrationList" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-teal-500 hover:text-white">Admission List</a>
        <a href="/BedTransfer" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-teal-500 hover:text-white">Bed Transfer</a>
        <a href="/datawise-moneyreceipt" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-teal-500 hover:text-white">Datewise Money Receipt</a>
        <span className="ml-auto hidden font-mono font-semibold text-slate-400 md:inline">
          {filter.fromDate} → {filter.toDate}
        </span>
      </div>

      {/* ── Department breakdown ── */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <h2 className="flex items-center gap-1.5 text-[12px] font-black text-slate-800">
          <Building2 className="h-4 w-4 text-teal-600" /> Department breakdown
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-black text-slate-500">
            {total} admissions
          </span>
        </h2>
        {loading ? (
          <p className="py-6 text-center text-[11px] font-bold text-slate-400">Loading…</p>
        ) : byDepartment.length === 0 ? (
          <p className="py-6 text-center text-[11px] font-bold text-slate-400">No admissions in this range.</p>
        ) : (
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {byDepartment.map((d) => (
              <div
                key={d.department}
                className="w-[168px] shrink-0 rounded-xl border border-teal-200/70 bg-gradient-to-br from-teal-50 to-cyan-50/70 p-2 shadow-sm"
              >
                <p className="truncate text-[11px] font-black text-teal-950" title={d.department}>{d.department}</p>
                <p className="text-[16px] font-black tabular-nums text-teal-700">
                  {d.count} <span className="text-[9px] font-bold text-teal-600/70">{d.count === 1 ? 'admission' : 'admissions'}</span>
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── Register ── */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
          <h2 className="flex items-center gap-1.5 text-[12px] font-black text-slate-800">
            <CalendarDays className="h-4 w-4 text-teal-600" /> Admission register
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-black text-slate-500">
              {rows.length} rows
            </span>
          </h2>
          <p className="text-[10px] font-semibold text-slate-400">
            <Search className="mr-1 inline h-3 w-3" />Use the Admission List for patient search.
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-teal-500" />
            <p className="text-[12px] font-bold">Loading admissions…</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-center text-slate-400">
            <span className="text-3xl">📋</span>
            <p className="text-[13px] font-black text-slate-600">No admissions in this range</p>
            <p className="max-w-md text-[11px] font-semibold">Pick a wider date range.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-slate-800 text-left text-[9px] font-black uppercase tracking-wider text-white">
                  <th className="w-10 px-2 py-2 text-center">SL</th>
                  <th className="px-2 py-2">Admission Date</th>
                  <th className="px-2 py-2">Admission No</th>
                  <th className="px-2 py-2">Patient Name</th>
                  <th className="px-2 py-2 text-center">Age</th>
                  <th className="px-2 py-2">Sex</th>
                  <th className="px-2 py-2">Phone</th>
                  <th className="px-2 py-2">Department</th>
                  <th className="px-2 py-2">Bed</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.AdmitionId ?? i} className="border-b border-slate-100 align-top hover:bg-teal-50/40">
                    <td className="px-2 py-2 text-center">
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-slate-100 px-1 text-[9.5px] font-black text-slate-500">
                        {i + 1}
                      </span>
                    </td>
                    <td className="px-2 py-2 font-semibold tabular-nums text-slate-600">{fmtDay(r.AdmitionDate)}</td>
                    <td className="px-2 py-2">
                      <button
                        type="button"
                        onClick={() => r.AdmitionId && setDetailId(String(r.AdmitionId))}
                        title={`View details for ${r.AdmitionNo ?? r.AdmitionId ?? ''}`}
                        className="font-mono text-[11px] font-black text-teal-700 underline-offset-2 transition hover:text-teal-500 hover:underline"
                      >
                        {r.AdmitionNo ?? r.AdmitionId}
                      </button>
                    </td>
                    <td className="px-2 py-2">
                      <span className="flex items-center gap-1.5">
                        <UserRound className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                        <span className="font-black text-slate-800">{r.PatientName ?? '-'}</span>
                      </span>
                    </td>
                    <td className="px-2 py-2 text-center tabular-nums">{r.Age ?? '-'}</td>
                    <td className="px-2 py-2">{r.Sex ?? '-'}</td>
                    <td className="px-2 py-2 font-mono tabular-nums text-slate-600">{r.PhoneNo ?? '-'}</td>
                    <td className="px-2 py-2 font-bold text-slate-700">{r.DepartmentName ?? 'General'}</td>
                    <td className="px-2 py-2">
                      {r.Bed ? (
                        <span className="rounded-lg bg-violet-100 px-2 py-0.5 font-mono text-[11px] font-black text-violet-700">
                          <BedDouble className="mr-1 inline h-3 w-3" />{r.Bed}
                        </span>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-100 text-[11px] font-black text-slate-700">
                  <td colSpan={8} className="px-2 py-2 text-right">TOTAL ADMISSIONS :</td>
                  <td className="px-2 py-2 tabular-nums">{total}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* ── Admission detail popup: record + linked records ── */}
      {detailId ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setDetailId(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-900 via-teal-950 to-cyan-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-[14px] font-black">
                    {String(detail?.PatientName ?? rows.find((r) => String(r.AdmitionId) === detailId)?.PatientName ?? 'Admission')}
                  </h3>
                  <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[9px] font-black text-white ring-1 ring-white/20">
                    {String(detail?.AdmitionNo ?? rows.find((r) => String(r.AdmitionId) === detailId)?.AdmitionNo ?? detailId)}
                  </span>
                </div>
                <p className="mt-0.5 text-[10.5px] font-semibold text-teal-100/80">
                  {detail ? (
                    <>
                      Admitted {fmtDay(detail.AdmitionDate)}{detail.AdmitionTime ? ` · ${String(detail.AdmitionTime)}` : ''} ·{' '}
                      {String(detail.DepartmentName ?? (detail as Record<string, unknown>).Department ?? 'General')} ·{' '}
                      Bed {String(detail.Bed ?? (detail as Record<string, unknown>).BedName ?? 'N/A')}
                    </>
                  ) : (
                    'Loading record…'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailId(null)}
                className="shrink-0 rounded-lg bg-white/10 p-1.5 text-white transition hover:bg-white/20"
                title="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[70vh] flex-1 space-y-3 overflow-y-auto p-4">
              {!detail && relLoading ? (
                <p className="py-8 text-center text-[11px] font-bold text-slate-400">Loading record…</p>
              ) : null}

              {detail ? (
                <div className="rounded-xl border border-slate-200">
                  <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Admission record
                  </p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-2.5 text-[11px] sm:grid-cols-3">
                    {[
                      ['Admission ID', String(detail.AdmitionId ?? '—'), true],
                      ['Admission No', String(detail.AdmitionNo ?? detail.AdmitionId ?? '—'), true],
                      ['Patient', String(detail.PatientName ?? '—'), false],
                      ['Age / Sex', `${String(detail.Age ?? '—')} / ${String(detail.Sex ?? '—')}`, false],
                      ['Phone', String(detail.PhoneNo ?? '—'), true],
                      ['Address', String(detail.Add1 ?? '—'), false],
                      ['Department', String(detail.DepartmentName ?? 'General'), false],
                      ['Bed', `${String(detail.Bed ?? 'N/A')}${detail.BedId ? ` (#${String(detail.BedId)})` : ''}`, true],
                      ['Doctor', String(detail.DoctorName ?? detail.UnderCareDoctor ?? 'N/A'), false],
                      ['Admitted', `${fmtDay(detail.AdmitionDate)}${detail.AdmitionTime ? ` · ${String(detail.AdmitionTime)}` : ''}`, false],
                      ['Pay type', String(detail.CashLess === 'Y' || Number(detail.CashLessId) > 0 ? 'TPA' : 'CASH'), false],
                      ['Company', String((detail.CashLessName as string | undefined) ?? detail.Company ?? '—'), false],
                    ].map(([k, v, mono]) => (
                      <div key={k as string} className="min-w-0">
                        <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">{k}</p>
                        <p className={`truncate font-bold text-slate-700 ${mono ? 'font-mono' : ''}`} title={String(v)}>{String(v)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Linked records */}
              <div className="rounded-xl border border-teal-200 bg-teal-50/50">
                <p className="border-b border-teal-100 bg-teal-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-teal-700">
                  Linked records for this admission
                </p>
                {relLoading && !rel ? (
                  <p className="px-3 py-4 text-center text-[11px] font-bold text-slate-400">Counting linked records…</p>
                ) : rel ? (
                  <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3">
                    {[
                      { label: 'Other charges', count: rel.charges, href: `/othercharges?admissionId=${encodeURIComponent(detailId)}` },
                      { label: 'Doctor visits', count: rel.visits, href: `/DoctorVisit?admissionId=${encodeURIComponent(detailId)}` },
                      { label: 'Bed transfers', count: rel.transfers, href: `/Bed-Transfer/${encodeURIComponent(detailId)}/edit` },
                      { label: 'Discharge certs', count: rel.certificates.length, href: `/discharge?admissionId=${encodeURIComponent(detailId)}` },
                      { label: 'Final bills', count: rel.bills.length, href: '/fina-bill-list2' },
                      { label: `Receipts (${money(rel.receipts.total)})`, count: rel.receipts.count, href: '/datawise-moneyreceipt' },
                    ].map((t) => (
                      <a
                        key={t.label}
                        href={t.href}
                        target="_blank"
                        rel="noreferrer"
                        className="group rounded-xl border border-white bg-white px-3 py-2 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md"
                      >
                        <p className="text-lg font-black tabular-nums text-slate-800 group-hover:text-teal-700">{t.count}</p>
                        <p className="flex items-center gap-1 text-[10px] font-bold text-slate-500 group-hover:text-teal-700">
                          {t.label} <ExternalLink className="h-3 w-3" />
                        </p>
                      </a>
                    ))}
                    {rel.bills.length > 0 ? (
                      <div className="col-span-2 rounded-xl border border-white bg-white px-3 py-2 shadow-sm sm:col-span-3">
                        <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">Final bills</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {rel.bills.map((b) => (
                            <a
                              key={b.id}
                              href={`/fina-bill-copy/${encodeURIComponent(b.id)}/view`}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-lg bg-indigo-50 px-2 py-1 font-mono text-[10px] font-bold text-indigo-700 ring-1 ring-indigo-100 transition hover:bg-indigo-700 hover:text-white"
                            >
                              {b.no || b.id}
                            </a>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {rel.certificates.length > 0 ? (
                      <div className="col-span-2 rounded-xl border border-white bg-white px-3 py-2 shadow-sm sm:col-span-3">
                        <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">Discharge certificates</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {rel.certificates.map((c) => (
                            <a
                              key={c.id}
                              href={`/discharge/${encodeURIComponent(c.id)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-lg bg-sky-50 px-2 py-1 font-mono text-[10px] font-bold text-sky-700 ring-1 ring-sky-100 transition hover:bg-sky-700 hover:text-white"
                            >
                              {c.no || c.id}
                            </a>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="px-3 py-4 text-center text-[11px] font-bold text-slate-400">Could not load linked records.</p>
                )}
              </div>

              {/* Quick actions */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">New entries for this admission</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[
                    ['Other charges', `/othercharges?admissionId=${encodeURIComponent(detailId)}`],
                    ['Doctor visit', `/DoctorVisit?admissionId=${encodeURIComponent(detailId)}`],
                    ['OT billing', `/OTBillingIpd?admissionId=${encodeURIComponent(detailId)}`],
                    ['Discharge', `/discharge/add?admissionId=${encodeURIComponent(detailId)}`],
                    ['Final bill', `/fina-bill-add-copy?admissionId=${encodeURIComponent(detailId)}`],
                  ].map(([label, href]) => (
                    <a
                      key={href}
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-teal-300 hover:text-teal-700"
                    >
                      <FileText className="h-3 w-3" /> {label} <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5">
              <button
                type="button"
                onClick={() => setDetailId(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-[11px] font-black text-slate-600 transition hover:bg-slate-100"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
