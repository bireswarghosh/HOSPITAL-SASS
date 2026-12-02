'use client'

/**
 * Discharge patient register - `/discharge-pateint-reg` (Indoor Report).
 *
 * Port of the legacy `templates/IPD_REPORT/DischargePatientReg.jsx`, which
 * read `/discert?startDate&endDate` and then fetched every admission (and the
 * doctor list) one row at a time. Here the certificate, admission, doctor,
 * latest final bill and indoor receipts all arrive in two tenant-scoped
 * queries, and the on-screen table shows exactly what the print carries.
 *
 * The print keeps the legacy DISCHARGE PATIENT REGISTER layout: one main row
 * per certificate (discharge date / bill no, patient / doctor, adm no /
 * receipt no, adm date / date, amounts), nested receipt lines, a dashed
 * summary row per certificate and the red/blue amount styling.
 */

import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  CalendarDays,
  Download,
  FileText,
  Loader2,
  Printer,
  Search,
  X,
} from 'lucide-react'
import { todayLocal } from '@/lib/package-window'
import { DischargeSummary } from '../discharge/_summary'

type ReceiptLine = { receiptNo: string; date: string; amount: number }

type RegRow = {
  DisCerId: string
  DisCerNo?: string | null
  DisCerDate?: string | null
  AdmitionId?: string | null
  AdmitionNo?: string | null
  PatientName?: string | null
  AdmitionDate?: string | null
  OprationDate?: string | null
  UCDoctor1Id?: number | null
  DoctorName?: string | null
  BillAmt?: number | null
  Discount?: number | null
  RecAmt?: number | null
  DueAmt?: number | null
  receipts: ReceiptLine[]
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const FILTER_KEY = 'dpr:list-filter'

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

const num = (v: unknown): number => {
  const n = Number(v)
  return v === undefined || v === null || v === '' || Number.isNaN(n) ? 0 : n
}

const money = (v: unknown) =>
  Number(v ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** ISO -> DD/MM/YYYY. */
const fmtDay = (v: unknown): string => {
  const s = String(v ?? '').slice(0, 10)
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s || '—'
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

export default function DischargePatientRegPage() {
  const router = useRouter()
  const [filter, setFilter] = useState<Filter>(() => defaultFilter())
  const [ready, setReady] = useState(false)
  const [rows, setRows] = useState<RegRow[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const [viewId, setViewId] = useState<string | null>(null)

  // Escape dismisses the summary popup; the page behind must not scroll.
  useEffect(() => {
    if (!viewId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewId(null)
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [viewId])

  const flash = (tone: 'ok' | 'bad', text: string) => {
    setNotice({ tone, text })
    window.setTimeout(() => setNotice(null), 4500)
  }

  const load = useCallback(async (f: Filter) => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ fromDate: f.fromDate, toDate: f.toDate })
      const j = await fetch(`/api/discert/register?${qs.toString()}`, {
        cache: 'no-store',
      }).then((r) => r.json())
      if (!j.success) {
        setRows([])
        flash('bad', j.message ?? 'Could not load the register')
        return
      }
      setRows(j.data ?? [])
    } catch {
      setRows([])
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

  const totals = rows.reduce(
    (s, r) => ({
      bill: s.bill + num(r.BillAmt),
      disc: s.disc + num(r.Discount),
      rec: s.rec + num(r.RecAmt),
      due: s.due + num(r.DueAmt),
    }),
    { bill: 0, disc: 0, rec: 0, due: 0 }
  )

  const buildCsv = () => {
    if (rows.length === 0) return
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines = [
      ['SL', 'Discharge Date', 'Bill No', 'Patient Name', 'Doctor', 'Adm No', 'Adm Date', 'Bill Amt', 'Disc Amt', 'Rec Amt', 'Due Amt', 'Refunded'].join(','),
    ]
    rows.forEach((r, i) => {
      lines.push(
        [
          i + 1,
          q(fmtDay(r.DisCerDate)),
          q(r.AdmitionId ?? ''),
          q(r.PatientName ?? ''),
          q(r.DoctorName ?? ''),
          q(r.AdmitionNo ?? r.AdmitionId ?? ''),
          q(fmtDay(r.AdmitionDate)),
          num(r.BillAmt).toFixed(2),
          num(r.Discount).toFixed(2),
          num(r.RecAmt).toFixed(2),
          num(r.DueAmt).toFixed(2),
          (0).toFixed(2),
        ].join(',')
      )
    })
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Discharge_Patient_Register_${filter.fromDate}_to_${filter.toDate}.csv`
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
      email: 'patientdesk@lordshealthcare.org',
      website: 'www.lordshealthcare.org',
      phone: '8272904444 | Helpline: 7003378414 | Toll Free No:-1800-309-0895',
    }
    try {
      const j = await fetch('/api/hospital-settings', { cache: 'no-store' }).then((r) => r.json())
      if (j?.success && j.data) {
        hospital = {
          name: j.data.hospitalName || hospital.name,
          address: String(j.data.address ?? hospital.address),
          email: j.data.email || hospital.email,
          website: j.data.website || hospital.website,
          phone: [j.data.phone, j.data.email, j.data.website].filter(Boolean).join('  |  ') || hospital.phone,
        }
      }
    } catch {
      // keep defaults
    }

    const meta = { asOn: fmtDay(new Date().toISOString()), fromDate: fmtDay(filter.fromDate), toDate: fmtDay(filter.toDate) }
    const unitLine = hospital.name.toUpperCase().includes('LORDS')
      ? '<div style="font-size: 11px; font-weight: bold; margin: 3px 0 0 0; color: #555;">(A Unit of MJJ Enterprises Pvt. Ltd.)</div>'
      : ''
    const headerHtml = `
    <table style="width: 100%; border-collapse: collapse; border: none; margin-bottom: 10px; font-family: 'Segoe UI', Arial, sans-serif;">
      <tr>
        <td style="width: 80px; text-align: left; vertical-align: middle; border: none; padding: 0;">
          <img src="/assets/lords.png" style="width: 80px; height: auto; display: block;" alt="Logo"/>
        </td>
        <td style="text-align: center; padding: 0 10px; vertical-align: middle; border: none;">
          <div style="font-size: 20px; font-weight: 800; margin: 0; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">${esc(hospital.name)}</div>
          ${unitLine}
          <div style="font-size: 11px; line-height: 1.4; margin-top: 5px; color: #333;">
            ${esc(hospital.address).split('\n').join('<br/>')}<br/>
            Email: ${esc(hospital.email)} | Website: ${esc(hospital.website)}<br/>
            Phone: ${esc(hospital.phone)}
          </div>
          <div style="font-size: 13px; color: red; text-transform: uppercase; margin-top: 6px; font-weight: 800;">Discharge Patient Register</div>
          <div style="font-size: 10px; margin-top: 4px;">Date From: ${esc(meta.fromDate)}<br/>Date To: ${esc(meta.toDate)}</div>
        </td>
        <td style="width: 80px; border: none;"></td>
      </tr>
    </table>
    <hr style="margin: 8px 0; border: none; border-top: 2px solid #000;"/>`

    const rowsHtml = rows
      .map((item, index) => {
        const rcpts = (item.receipts ?? [])
          .map(
            (rc) => `
      <tr class="receipt-row">
        <td></td><td></td><td></td>
        <td>${esc(rc.receiptNo)}</td>
        <td>${esc(fmtDay(rc.date))}</td>
        <td></td><td></td>
        <td class="text-right">${money(rc.amount)}</td>
        <td></td><td></td>
      </tr>`
          )
          .join('')
        return `
      <tr class="main-row">
        <td>${index + 1}</td>
        <td>${esc(fmtDay(item.DisCerDate))}<br><span class="sub-text">${esc(item.AdmitionId ?? '')}</span></td>
        <td>${esc(item.PatientName ?? '')}<br><span class="sub-text">${esc(item.DoctorName ?? '')}</span></td>
        <td>${esc(item.AdmitionNo ?? item.AdmitionId ?? '')}</td>
        <td>${esc(fmtDay(item.AdmitionDate))}</td>
        <td class="text-right text-magenta">${money(item.BillAmt)}</td>
        <td class="text-right">${money(item.Discount)}</td>
        <td class="text-right bold">${money(item.RecAmt)}</td>
        <td class="text-right text-red">${money(item.DueAmt)}</td>
        <td class="text-right text-blue">${money(0)}</td>
      </tr>
      ${rcpts}
      <tr class="summary-row">
        <td></td><td></td><td></td><td></td><td></td>
        <td class="text-right text-magenta">${money(item.BillAmt)}</td>
        <td class="text-right">${money(item.Discount)}</td>
        <td class="text-right bold">${money(item.RecAmt)}</td>
        <td class="text-right text-red">${money(item.DueAmt)}</td>
        <td class="text-right text-blue">${money(0)}</td>
      </tr>
      <tr class="spacer-row"><td colspan="10"></td></tr>`
      })
      .join('')

    const win = window.open('', '_blank', 'width=1100,height=800')
    if (!win) {
      flash('bad', 'Allow pop-ups to print the report')
      return
    }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>Discharge Patient Register</title>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap');
        body { font-family: 'Roboto', sans-serif; font-size: 11px; color: #000; margin: 0; padding: 20px; }
        .header { text-align: center; margin-bottom: 20px; }
        .header h1 { font-size: 14px; margin: 0; text-transform: uppercase; font-weight: bold; }
        .header p { margin: 2px 0; font-size: 11px; }
        .title-red { color: red; font-weight: bold; font-size: 14px; margin-top: 10px; text-transform: uppercase; }
        .meta-row { display: flex; justify-content: space-between; font-weight: bold; margin-bottom: 5px; padding-bottom: 5px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { text-align: left; vertical-align: top; padding: 4px 2px; }
        .text-right { text-align: right; }
        .text-red { color: red; }
        .text-blue { color: blue; }
        .text-magenta { color: #800080; font-weight: bold; }
        .bold { font-weight: bold; }
        thead th { font-weight: bold; border-top: 1px solid #999; border-bottom: 4px solid #999; padding: 8px 2px; white-space: nowrap; }
        .main-row td { padding-top: 10px; }
        .sub-text { font-size: 10px; color: #333; margin-top: 2px; display: block; }
        .receipt-row td { padding: 2px; font-size: 10px; color: #444; }
        .summary-row td { border-top: 1px dashed #008080; border-bottom: 1px dashed #008080; font-weight: bold; padding: 5px 2px; margin-top: 5px; }
        .spacer-row td { height: 10px; }
        .grand-row td { border-top: 2px solid #000; border-bottom: 2px solid #000; font-weight: bold; padding: 6px 2px; }
        .print-meta { margin-top: 14px; font-size: 10px; font-weight: bold; }
      </style></head><body>
      ${headerHtml}
      <div class="meta-row">
        <div>As On : ${esc(meta.asOn)}</div>
        <div>From : ${esc(meta.fromDate)} &nbsp;&nbsp; To : ${esc(meta.toDate)}</div>
      </div>
      <table><thead><tr>
        <th style="width:3%">SL<br>No.</th>
        <th style="width:10%">Disch Date<br>Bill No.</th>
        <th style="width:25%">Patient Name<br>Doctor</th>
        <th style="width:15%">Adm. No.<br>Receipt No</th>
        <th style="width:10%">Adm Date<br>Date</th>
        <th style="width:10%" class="text-right">Bill Amt</th>
        <th style="width:8%" class="text-right">Disc Amt</th>
        <th style="width:10%" class="text-right">RecAmt</th>
        <th style="width:10%" class="text-right text-red">Due Amt</th>
        <th style="width:5%" class="text-right text-blue">Refunded</th>
      </tr></thead><tbody>${rowsHtml}</tbody>
      <tfoot><tr class="grand-row">
        <td colspan="5" class="text-right">GRAND TOTAL (${rows.length})</td>
        <td class="text-right">${money(totals.bill)}</td>
        <td class="text-right">${money(totals.disc)}</td>
        <td class="text-right">${money(totals.rec)}</td>
        <td class="text-right text-red">${money(totals.due)}</td>
        <td class="text-right">${money(0)}</td>
      </tr></tfoot></table>
      <div class="print-meta">Print Date &Time : ${esc(new Date().toLocaleString('en-IN'))}</div>
      </body></html>`)
    win.document.close()
    win.focus()
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-3 pb-8" style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-[#070a16] px-4 py-4 text-white shadow-lg sm:px-5">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="absolute right-[6%] top-[-110%] h-[14rem] w-[14rem] rounded-full bg-rose-600/30 blur-3xl" />
          <div className="absolute bottom-[-130%] left-[38%] h-[12rem] w-[12rem] rounded-full bg-orange-500/25 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-rose-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 via-orange-500 to-amber-500 shadow-md shadow-orange-500/40">
              <FileText className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                Discharge <span className="bg-gradient-to-r from-rose-300 via-orange-300 to-amber-300 bg-clip-text text-transparent">Patient Register</span>
              </h1>
              <p className="truncate text-[10.5px] font-semibold text-orange-100/70">
                {rows.length} certificates · bill {money(totals.bill)} · received {money(totals.rec)}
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
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-2.5 text-[10.5px] font-black text-white shadow-sm transition hover:bg-emerald-400 disabled:opacity-50"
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
        <a href="/discharge" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-orange-500 hover:text-white">Discharge Register</a>
        <a href="/PatientWiseDueDetails" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-orange-500 hover:text-white">Patient Due Details</a>
        <a href="/fina-bill-list2" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-orange-500 hover:text-white">Final Bill Query</a>
        <a href="/datawise-moneyreceipt" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-orange-500 hover:text-white">Datewise Money Receipt</a>
        <span className="ml-auto hidden font-mono font-semibold text-slate-400 md:inline">
          {filter.fromDate} → {filter.toDate}
        </span>
      </div>

      {/* ── Register ── */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
          <h2 className="flex items-center gap-1.5 text-[12px] font-black text-slate-800">
            <CalendarDays className="h-4 w-4 text-orange-600" /> Discharge register
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-black text-slate-500">
              {rows.length} certificates
            </span>
          </h2>
          <p className="text-[10px] font-semibold text-slate-400">
            <Search className="mr-1 inline h-3 w-3" />Receipt lines expand under each certificate on print.
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
            <p className="text-[12px] font-bold">Loading discharge certificates…</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-center text-slate-400">
            <span className="text-3xl">📋</span>
            <p className="text-[13px] font-black text-slate-600">No discharges in this range</p>
            <p className="max-w-md text-[11px] font-semibold">Pick a wider date range.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-slate-800 text-left text-[9px] font-black uppercase tracking-wider text-white">
                  <th className="w-10 px-2 py-2 text-center">SL</th>
                  <th className="px-2 py-2">Disch Date / Bill No</th>
                  <th className="px-2 py-2">Patient Name / Doctor</th>
                  <th className="px-2 py-2">Adm No. / Receipt No</th>
                  <th className="px-2 py-2">Adm Date / Date</th>
                  <th className="px-2 py-2 text-right">Bill Amt</th>
                  <th className="px-2 py-2 text-right">Disc Amt</th>
                  <th className="px-2 py-2 text-right">Rec Amt</th>
                  <th className="px-2 py-2 text-right">Due Amt</th>
                  <th className="px-2 py-2 text-right">Refunded</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <Fragment key={r.DisCerId}>
                    <tr className="border-b border-slate-100 align-top hover:bg-orange-50/40">
                      <td className="px-2 py-2 text-center">
                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-slate-100 px-1 text-[9.5px] font-black text-slate-500">
                          {i + 1}
                        </span>
                      </td>
                      <td className="px-2 py-2">
                        <p className="font-bold text-slate-700">{fmtDay(r.DisCerDate)}</p>
                        <button
                          type="button"
                          onClick={() => setViewId(String(r.DisCerId))}
                          title={`View certificate ${r.DisCerNo ?? r.DisCerId}`}
                          className="font-mono text-[9px] font-semibold text-sky-700 underline-offset-2 transition hover:text-sky-500 hover:underline"
                        >
                          {(r.DisCerNo ?? r.DisCerId) as string} ⧉
                        </button>
                      </td>
                      <td className="px-2 py-2">
                        <p className="text-[12px] font-black text-slate-800">{r.PatientName ?? '—'}</p>
                        <p className="text-[9px] font-semibold text-slate-400">{r.DoctorName ?? ''}</p>
                      </td>
                      <td className="px-2 py-2">
                        <p className="font-mono text-[10px] font-bold text-slate-700">{r.AdmitionNo ?? r.AdmitionId ?? '—'}</p>
                        {r.receipts.length > 0 ? (
                          <p className="text-[9px] font-semibold text-slate-400">{r.receipts.length} receipt{r.receipts.length === 1 ? '' : 's'}</p>
                        ) : null}
                      </td>
                      <td className="px-2 py-2 font-semibold text-slate-600">{fmtDay(r.AdmitionDate)}</td>
                      <td className="px-2 py-2 text-right font-black tabular-nums text-fuchsia-700">{money(r.BillAmt)}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{money(r.Discount)}</td>
                      <td className="px-2 py-2 text-right font-black tabular-nums">{money(r.RecAmt)}</td>
                      <td className="px-2 py-2 text-right font-black tabular-nums text-rose-600">{money(r.DueAmt)}</td>
                      <td className="px-2 py-2 text-right tabular-nums text-sky-700">{money(0)}</td>
                    </tr>
                    {r.receipts.map((rc) => (
                      <tr key={`${r.DisCerId}-${rc.receiptNo}`} className="border-b border-slate-50 bg-slate-50/50 text-[10px] text-slate-500">
                        <td colSpan={3} />
                        <td className="px-2 py-1 font-mono">{rc.receiptNo}</td>
                        <td className="px-2 py-1">{fmtDay(rc.date)}</td>
                        <td colSpan={2} />
                        <td className="px-2 py-1 text-right font-bold tabular-nums">{money(rc.amount)}</td>
                        <td colSpan={2} />
                      </tr>
                    ))}
                    <tr className="border-b-2 border-dashed border-teal-600 bg-teal-50/40 text-[11px] font-black">
                      <td colSpan={5} />
                      <td className="px-2 py-1.5 text-right tabular-nums text-fuchsia-700">{money(r.BillAmt)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{money(r.Discount)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{money(r.RecAmt)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-rose-600">{money(r.DueAmt)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-sky-700">{money(0)}</td>
                    </tr>
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-100 text-[11px] font-black text-slate-700">
                  <td colSpan={5} className="px-2 py-2 text-right">GRAND TOTAL ({rows.length})</td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(totals.bill)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(totals.disc)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(totals.rec)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-rose-600">{money(totals.due)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(0)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* ── Certificate summary popup ── */}
      {viewId ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setViewId(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5">
              <p className="font-mono text-[11px] font-black text-slate-700">
                Discharge summary · {rows.find((r) => String(r.DisCerId) === viewId)?.DisCerNo ?? viewId}
              </p>
              <button
                type="button"
                onClick={() => setViewId(null)}
                title="Close"
                className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="scroll-warm min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
              <DischargeSummary key={viewId} disCerId={viewId} embedded onClose={() => setViewId(null)} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
