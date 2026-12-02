'use client'

/**
 * Date-wise IPD money receipt register - `/datawise-moneyreceipt`
 * (Indoor Report section).
 *
 * Port of the legacy `templates/IPD_REPORT/DatewiseMoneyReceipt.jsx`: every
 * indoor receipt in the range, grouped by date and payment mode (Cash, Bank,
 * Card, UPI), each group receipt-sorted, with per-group cash/day totals, a
 * grand total and Cash/Bank/Card/UPI footer splits on the A4 landscape print.
 *
 * Two legacy quirks are fixed, not ported: the old screen fetched only
 * `limit=10` rows so the printed register was silently cut, and it did one
 * `/bedMaster/:id` call per row. Here the report API returns the whole range
 * with bed and user names already joined, and the on-screen preview shows
 * exactly what the print will carry.
 */

import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Banknote,
  CalendarDays,
  Download,
  ExternalLink,
  HandCoins,
  Loader2,
  Printer,
  Search,
  X,
} from 'lucide-react'
import { todayLocal } from '@/lib/package-window'

type Txn = {
  date: string
  receiptNo: string
  amount: number
  tds: number
  mode: string
  user: string
  patientName: string
  admNo: string
  admitionId: string
  bedNo: string
  bank: string
  cheque: string
}

type Group = { date: string; mode: string; records: Txn[]; totalAmount: number }

const MODE_ORDER = ['Cash', 'Bank', 'Card', 'UPI']

/** Legacy `getMode`: 0 Cash, 1 Bank, 2 Card, 3 UPI, anything else Other. */
const modeOf = (v: unknown): string => {
  const n = Number(v)
  if (n === 0) return 'Cash'
  if (n === 1) return 'Bank'
  if (n === 2) return 'Card'
  if (n === 3) return 'UPI'
  return 'Other'
}

const num = (v: unknown): number => {
  const n = Number(v)
  return v === undefined || v === null || v === '' || Number.isNaN(n) ? 0 : n
}

const money = (v: unknown) =>
  Number(v ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const FILTER_KEY = 'dmr:list-filter'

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

const fmtDay = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''))
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso ?? '')
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

export default function DatewiseMoneyReceiptPage() {
  const router = useRouter()
  const [filter, setFilter] = useState<Filter>(() => defaultFilter())
  const [ready, setReady] = useState(false)
  const [groups, setGroups] = useState<Group[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const [detail, setDetail] = useState<Txn | null>(null)

  // Escape dismisses the detail popup; the page behind must not scroll.
  useEffect(() => {
    if (!detail) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetail(null)
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [detail])

  const flash = (tone: 'ok' | 'bad', text: string) => {
    setNotice({ tone, text })
    window.setTimeout(() => setNotice(null), 4500)
  }

  const load = useCallback(
    async (f: Filter) => {
      setLoading(true)
      try {
        const qs = new URLSearchParams({ fromDate: f.fromDate, toDate: f.toDate })
        const j = await fetch(`/api/indoor-money-receipts/report?${qs.toString()}`, {
          cache: 'no-store',
        }).then((r) => r.json())
        if (!j.success) {
          setGroups([])
          setTotal(0)
          flash('bad', j.message ?? 'Could not load the register')
          return
        }
        const txns: Txn[] = ((j.data ?? []) as Record<string, unknown>[]).map((r) => ({
          date: fmtDay(String(r.ReceiptDate ?? '').slice(0, 10)),
          receiptNo: String(r.MoneyreeciptNo ?? ''),
          amount: num(r.Amount),
          tds: num(r.TDS),
          mode: modeOf(r.PaymentType),
          user: String(r.UserName ?? ''),
          patientName: String(r.PatientName ?? ''),
          admNo: String(r.AdmitionNo ?? ''),
          admitionId: String(r.AdmitionId ?? ''),
          bedNo: String(r.BedName ?? ''),
          bank: String(r.Bank ?? '').trim(),
          cheque: String(r.Cheque ?? '').trim(),
        }))

        // Group by date + payment mode, receipt-sorted inside each group, then
        // date-ascending with Cash/Bank/Card/UPI first — as on the legacy print.
        const byKey = new Map<string, Group>()
        for (const t of txns) {
          const key = `${t.date}_${t.mode}`
          const g = byKey.get(key) ?? { date: t.date, mode: t.mode, records: [], totalAmount: 0 }
          g.records.push(t)
          g.totalAmount += t.amount
          byKey.set(key, g)
        }
        const grouped = [...byKey.values()]
        for (const g of grouped) g.records.sort((a, b) => a.receiptNo.localeCompare(b.receiptNo))
        const rank = (m: string) => {
          const i = MODE_ORDER.indexOf(m)
          return i === -1 ? MODE_ORDER.length : i
        }
        const toISO = (d: string) => d.split('/').reverse().join('-')
        grouped.sort((a, b) => (a.date !== b.date ? (toISO(a.date) < toISO(b.date) ? -1 : 1) : rank(a.mode) - rank(b.mode)))

        setGroups(grouped)
        setTotal(txns.reduce((s, t) => s + t.amount, 0))
      } catch {
        setGroups([])
        setTotal(0)
        flash('bad', 'Network error while loading the register')
      } finally {
        setLoading(false)
      }
    },
    []
  )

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

  const modeTotals = (() => {
    const m: Record<string, number> = { Cash: 0, Bank: 0, Card: 0, UPI: 0 }
    for (const g of groups) {
      if (g.mode in m) m[g.mode] += g.totalAmount
    }
    return m
  })()

  const tdsTotal = groups.reduce(
    (s, g) => s + g.records.reduce((a, t) => a + (num(t.tds) || 0), 0),
    0
  )

  const buildCsv = () => {
    if (groups.length === 0) return
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines = [
      ['SL', 'Receipt Date', 'Receipt No', 'Receipt Amt', 'TDS', 'Mode', 'User', 'Patient Name', 'ADM No.', 'Bed No.', 'Bank', 'Transaction No'].join(','),
    ]
    let i = 0
    for (const g of groups) {
      for (const t of g.records) {
        i += 1
        lines.push(
          [
            i,
            q(t.date),
            q(t.receiptNo),
            t.amount.toFixed(2),
            q(t.tds || ''),
            q(t.mode),
            q(t.user),
            q(t.patientName),
            q(t.admNo),
            q(t.bedNo),
            q(t.bank),
            q(t.cheque),
          ].join(',')
        )
      }
    }
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Datewise_Money_Receipt_${filter.fromDate}_to_${filter.toDate}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const printReport = async () => {
    if (groups.length === 0) {
      flash('bad', 'No data to print for this range')
      return
    }
    let hospital = { name: 'LORDS HEALTH CARE (NURSING HOME)', address: '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.', contact: '8272904444 | HELPLINE: 7003378414', email: 'patientdesk@lordshealthcare.org', website: 'www.lordshealthcare.org' }
    try {
      const j = await fetch('/api/hospital-settings', { cache: 'no-store' }).then((r) => r.json())
      if (j?.success && j.data) {
        hospital = {
          name: j.data.hospitalName || hospital.name,
          address: String(j.data.address || hospital.address),
          contact: [j.data.phone, j.data.email, j.data.website].filter(Boolean).join('  |  ') || hospital.contact,
          email: j.data.email || hospital.email,
          website: j.data.website || hospital.website,
        }
      }
    } catch {
      // keep defaults
    }

    const headerHtml = `
    <table style="width: 100%; border-collapse: collapse; border: none; margin-bottom: 10px; font-family: 'Segoe UI', Arial, sans-serif;">
      <tr>
        <td style="width: 80px; text-align: left; vertical-align: middle; border: none; padding: 0;">
          <img src="/assets/lords.png" style="width: 80px; height: auto; display: block;" alt="Logo"/>
        </td>
        <td style="text-align: center; padding: 0 10px; vertical-align: middle; border: none;">
          <div style="font-size: 20px; font-weight: 800; margin: 0; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">${esc(hospital.name)}</div>
          ${hospital.name.toUpperCase().includes('LORDS') ? '<div style="font-size: 11px; font-weight: bold; margin: 3px 0 0 0; color: #555;">(A Unit of MJJ Enterprises Pvt. Ltd.)</div>' : ''}
          <div style="font-size: 11px; line-height: 1.4; margin-top: 5px; color: #333;">
            ${esc(hospital.address).replace(/\n/g, '<br/>')}<br/>
            Email: ${esc(hospital.email)} | Website: ${esc(hospital.website)}<br/>
            Phone: ${esc(hospital.contact)}
          </div>
        </td>
        <td style="width: 180px; text-align: right; vertical-align: middle; border: none; padding: 0; font-size: 10px; font-weight: bold; color: #000; line-height: 1.4;">
          <div style="font-size: 13px; color: red; text-transform: uppercase; margin-bottom: 4px; font-weight: 800;">Indoor Money Receipt Details</div>
          Date From: ${esc(fmtDay(filter.fromDate))}<br/>Date To: ${esc(fmtDay(filter.toDate))}
        </td>
      </tr>
    </table>
    <hr style="margin: 8px 0; border: none; border-top: 2px solid #000;"/>`

    const rowsHtml = groups
      .map(
        (g) => `
      <tr class="group-row"><td colspan="11">
        <div class="group-date">Date : ${esc(g.date)}</div>
        <div class="group-mode">${esc(g.mode)}</div>
      </td></tr>
      ${g.records
        .map(
          (t) => `
      <tr class="data-row">
        <td>${esc(t.date)}</td>
        <td>${esc(t.receiptNo)}</td>
        <td class="text-right">${money(t.amount)}</td>
        <td class="text-center">${t.tds ? esc(t.tds) : ''}</td>
        <td class="text-red">${esc(t.mode)}</td>
        <td>${esc(t.user)}</td>
        <td class="font-bold">${esc(t.patientName)}</td>
        <td>${esc(t.admNo)}</td>
        <td class="text-blue italic">${esc(t.bedNo)}</td>
        <td>${esc(t.bank)}</td>
        <td>${esc(t.cheque)}</td>
      </tr>`
        )
        .join('')}
      <tr><td colspan="11" style="padding: 5px 0 0 0;">
        <div class="total-box cash-total-row">
          <div class="total-label">${esc(g.mode)} Total :</div>
          <div class="total-value">${money(g.totalAmount)}</div>
          <div class="total-value text-center" style="width: 50px">0</div>
          <div class="total-spacer"></div>
        </div>
      </td></tr>
      <tr><td colspan="11" style="padding: 2px 0 10px 0;">
        <div class="total-box day-total-row">
          <div class="total-label">DAY Total :</div>
          <div class="total-value">${money(g.totalAmount)}</div>
          <div class="total-value text-center" style="width: 50px">0</div>
          <div class="total-spacer"></div>
        </div>
      </td></tr>`
      )
      .join('')

    const now = new Date()
    const printDate = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${(() => {
      let h = now.getHours()
      const a = h >= 12 ? 'PM' : 'AM'
      h = h % 12 || 12
      return `${String(h).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}${a}`
    })()}`

    const win = window.open('', '_blank', 'width=1100,height=800')
    if (!win) {
      flash('bad', 'Allow pop-ups to print the report.')
      return
    }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>Datewise Indoor Money Receipt</title>
      <style>
        @media print {
          @page { margin: 10mm; size: A4 landscape; }
          body { -webkit-print-color-adjust: exact; margin: 0; }
        }
        body { font-family: Arial, sans-serif; font-size: 12px; color: #000; padding: 20px; }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        .text-red { color: red; }
        .text-blue { color: #000080; }
        .font-bold { font-weight: bold; }
        .italic { font-style: italic; }
        .filters-row { display: flex; justify-content: space-between; margin: 0 5px 10px 5px; font-weight: bold; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 0px; }
        td, th { white-space: nowrap; }
        thead th { background-color: #f2f2f2; border-top: 2px solid #ccc; border-bottom: 2px solid #ccc; padding: 8px 5px; text-align: left; font-weight: bold; font-size: 11px; }
        thead th.text-right { text-align: right; }
        thead th.text-center { text-align: center; }
        .group-row td { padding: 15px 5px 5px 5px; }
        .group-date { color: #800080; font-weight: bold; margin-bottom: 2px; }
        .group-mode { color: #000080; font-weight: bold; text-decoration: underline; }
        .data-row td { padding: 4px 5px; font-size: 11px; vertical-align: top; }
        .total-box { display: flex; justify-content: space-between; padding: 5px 0; font-weight: bold; font-size: 11px; }
        .total-label { width: 40%; text-align: right; padding-right: 15px; }
        .total-value { width: 15%; text-align: left; }
        .total-spacer { flex-grow: 1; }
        .cash-total-row { border: 1px dashed #000080; color: #000080; padding: 6px; }
        .day-total-row { border: 1px dashed green; padding: 6px; }
        .grand-total-row { border: 1px solid green; padding: 6px; margin-top: 5px; font-weight: bold; display: flex; justify-content: space-between; font-size: 11px; }
        .footer-summary { border: 1px solid green; display: flex; margin-top: 20px; padding: 10px; font-weight: bold; }
        .footer-item { flex: 1; display: flex; justify-content: center; }
        .footer-divider { border-right: 1px solid green; }
        .print-meta { margin-top: 10px; font-size: 10px; font-weight: bold; }
      </style></head><body>
      ${headerHtml}
      <div class="filters-row">
        <span>Admision No.</span>
        <span>From: &nbsp; ${esc(fmtDay(filter.fromDate))} &nbsp;&nbsp; To: &nbsp; ${esc(fmtDay(filter.toDate))}</span>
      </div>
      <table><thead><tr>
        <th>Receipt Dt.</th><th>Receipt No</th><th class="text-right">Receipt Amt</th>
        <th class="text-center">TDS</th><th class="text-red">Mode</th><th>User</th>
        <th>Patient Name</th><th>ADM No.</th><th>Bed No.</th><th>Bank</th><th>Transaction No</th>
      </tr></thead><tbody>${rowsHtml}</tbody></table>
      <div class="grand-total-row">
        <div class="total-label">GRAND Total :</div>
        <div class="total-value">${money(total)}</div>
        <div class="total-value text-center" style="width: 50px">0</div>
        <div class="total-spacer"></div>
      </div>
      <div class="text-right" style="margin: 5px 0; font-weight: bold; padding-right: 200px;">
        TDS Total &nbsp;&nbsp;&nbsp; : &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ${money(tdsTotal)}
      </div>
      <div class="footer-summary">
        <div class="footer-item footer-divider">Cash Total &nbsp;&nbsp; : &nbsp;&nbsp; ${money(modeTotals.Cash)}</div>
        <div class="footer-item footer-divider">Bank Total &nbsp;&nbsp; : &nbsp;&nbsp; ${money(modeTotals.Bank)}</div>
        <div class="footer-item footer-divider">Card Total &nbsp;&nbsp; : &nbsp;&nbsp; ${money(modeTotals.Card)}</div>
        <div class="footer-item">UPI Total &nbsp;&nbsp; : &nbsp;&nbsp; ${money(modeTotals.UPI)}</div>
      </div>
      <div class="print-meta">Print Date &Time : ${esc(printDate)}</div>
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
          <div className="absolute right-[6%] top-[-110%] h-[14rem] w-[14rem] rounded-full bg-emerald-600/30 blur-3xl" />
          <div className="absolute bottom-[-130%] left-[38%] h-[12rem] w-[12rem] rounded-full bg-teal-500/25 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-500 shadow-md shadow-emerald-500/40">
              <HandCoins className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                Datewise <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">Money Receipt</span>
              </h1>
              <p className="truncate text-[10.5px] font-semibold text-emerald-100/70">
                Indoor receipts · {groups.reduce((n, g) => n + g.records.length, 0)} receipts · total {money(total)}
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
              disabled={groups.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-2.5 text-[10.5px] font-black text-white shadow-sm transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() => void printReport()}
              disabled={groups.length === 0}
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

      {/* ── Related links (parity map: legacy sidebar + due-details shortcuts) ── */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-bold text-slate-600 shadow-sm">
        <span className="font-black uppercase tracking-[0.12em] text-slate-400">Related:</span>
        <a href="/sampleReceipts" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-emerald-500 hover:text-white">Money Receipt List</a>
        <a href="/PatientRegistrationList" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-emerald-500 hover:text-white">Admission List</a>
        <a href="/PatientWiseDueDetails" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-emerald-500 hover:text-white">Patient Due Details</a>
        <a href="/fina-bill-list2" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-emerald-500 hover:text-white">Final Bill Query</a>
        <span className="ml-auto hidden font-mono font-semibold text-slate-400 md:inline">
          {filter.fromDate} → {filter.toDate}
        </span>
      </div>

      {/* ── Register ── */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
          <h2 className="flex items-center gap-1.5 text-[12px] font-black text-slate-800">
            <CalendarDays className="h-4 w-4 text-emerald-600" /> Datewise register
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-black text-slate-500">
              {groups.reduce((n, g) => n + g.records.length, 0)} receipts
            </span>
          </h2>
          <p className="text-[10px] font-semibold text-slate-400">
            Grouped by date + payment mode, receipt-sorted — exactly what the print carries.
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-emerald-500" />
            <p className="text-[12px] font-bold">Loading indoor receipts…</p>
          </div>
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-center text-slate-400">
            <span className="text-3xl">🧾</span>
            <p className="text-[13px] font-black text-slate-600">No receipts in this range</p>
            <p className="max-w-md text-[11px] font-semibold">Pick a wider date range. Only receipts with a receipt date inside the range are listed.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-slate-800 text-left text-[9px] font-black uppercase tracking-wider text-white">
                  <th className="px-2 py-2">Receipt Dt.</th>
                  <th className="px-2 py-2">Receipt No</th>
                  <th className="px-2 py-2 text-right">Receipt Amt</th>
                  <th className="px-2 py-2 text-center">TDS</th>
                  <th className="px-2 py-2">Mode</th>
                  <th className="px-2 py-2">User</th>
                  <th className="px-2 py-2">Patient Name</th>
                  <th className="px-2 py-2">ADM No.</th>
                  <th className="px-2 py-2">Bed No.</th>
                  <th className="px-2 py-2">Bank</th>
                  <th className="px-2 py-2">Transaction No</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={`${g.date}-${g.mode}`}>
                    <tr className="bg-violet-50/60">
                      <td colSpan={11} className="px-2 py-1.5">
                        <span className="font-black text-violet-800">Date : {g.date}</span>
                        <span className="ml-4 font-black text-sky-800 underline">{g.mode}</span>
                      </td>
                    </tr>
                    {g.records.map((t) => (
                      <tr key={t.receiptNo} className="border-b border-slate-100 align-top hover:bg-emerald-50/40">
                        <td className="px-2 py-1.5">{t.date}</td>
                        <td className="px-2 py-1.5">
                          <button
                            type="button"
                            onClick={() => setDetail(t)}
                            title={`View receipt ${t.receiptNo}`}
                            className="font-mono font-bold text-emerald-700 underline-offset-2 transition hover:text-emerald-500 hover:underline"
                          >
                            {t.receiptNo}
                          </button>
                        </td>
                        <td className="px-2 py-1.5 text-right font-black tabular-nums">{money(t.amount)}</td>
                        <td className="px-2 py-1.5 text-center">{t.tds ? money(t.tds) : ''}</td>
                        <td className="px-2 py-1.5 font-bold text-rose-600">{t.mode}</td>
                        <td className="px-2 py-1.5">{t.user}</td>
                        <td className="px-2 py-1.5 font-black text-slate-800">{t.patientName}</td>
                        <td className="px-2 py-1.5">{t.admNo}</td>
                        <td className="px-2 py-1.5 italic text-sky-800">{t.bedNo}</td>
                        <td className="px-2 py-1.5">{t.bank}</td>
                        <td className="px-2 py-1.5">{t.cheque}</td>
                      </tr>
                    ))}
                    <tr key={`${g.date}-${g.mode}-t`} className="bg-slate-50 font-black">
                      <td colSpan={2} className="px-2 py-1.5 text-right text-sky-800">{g.mode} Total :</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-sky-800">{money(g.totalAmount)}</td>
                      <td colSpan={8} className="px-2 py-1.5" />
                    </tr>
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-100 text-[12px] font-black">
                  <td colSpan={2} className="px-2 py-2 text-right">GRAND Total :</td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(total)}</td>
                  <td colSpan={8} className="px-2 py-2" />
                </tr>
                <tr className="bg-slate-50 text-[11px] font-black text-slate-600">
                  <td colSpan={11} className="px-2 py-2">
                    Cash : {money(modeTotals.Cash)} &nbsp;·&nbsp; Bank : {money(modeTotals.Bank)} &nbsp;·&nbsp;
                    Card : {money(modeTotals.Card)} &nbsp;·&nbsp; UPI : {money(modeTotals.UPI)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* ── Receipt detail popup ── */}
      {detail ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setDetail(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-900 via-emerald-950 to-teal-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <h3 className="truncate text-[14px] font-black">
                  {detail.patientName || 'Money Receipt'}
                </h3>
                <p className="mt-0.5 font-mono text-[10.5px] font-bold text-emerald-100/80">
                  Receipt {detail.receiptNo} · {detail.date} · {detail.mode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="shrink-0 rounded-lg bg-white/10 p-1.5 text-white transition hover:bg-white/20"
                title="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[70vh] flex-1 space-y-3 overflow-y-auto p-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  ['Receipt amount', money(detail.amount), 'bg-emerald-600 text-white'],
                  ['TDS', money(detail.tds), 'bg-slate-900 text-white'],
                  ['Payment mode', detail.mode, 'bg-sky-600 text-white'],
                ].map(([l, v, cls]) => (
                  <div key={l} className={`rounded-xl px-3 py-2 shadow-sm ${cls}`}>
                    <p className="text-[9px] font-black uppercase tracking-wider opacity-80">{l}</p>
                    <p className="text-[14px] font-black tabular-nums">{v}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200">
                <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Receipt record
                </p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-2.5 text-[11px] sm:grid-cols-3">
                  {[
                    ['Receipt No', detail.receiptNo, true],
                    ['Receipt date', detail.date, false],
                    ['Patient', detail.patientName || '—', false],
                    ['Admission No', detail.admNo || '—', true],
                    ['Bed', detail.bedNo || 'N/A', false],
                    ['Received by', detail.user || '—', false],
                    ['Bank', detail.bank || '—', false],
                    ['Transaction No', detail.cheque || '—', true],
                  ].map(([k, v, mono]) => (
                    <div key={k as string} className="min-w-0">
                      <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">{k}</p>
                      <p className={`truncate font-bold text-slate-700 ${mono ? 'font-mono' : ''}`} title={String(v)}>{String(v)}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Linked records</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {detail.admitionId ? (
                    <>
                      <a href={`/othercharges?admissionId=${encodeURIComponent(detail.admitionId)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700">
                        Other charges <ExternalLink className="h-3 w-3" />
                      </a>
                      <a href={`/DoctorVisit?admissionId=${encodeURIComponent(detail.admitionId)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700">
                        Doctor visits <ExternalLink className="h-3 w-3" />
                      </a>
                      <a href={`/discharge/add?admissionId=${encodeURIComponent(detail.admitionId)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700">
                        Discharge <ExternalLink className="h-3 w-3" />
                      </a>
                      <a href={`/fina-bill-add-copy?admissionId=${encodeURIComponent(detail.admitionId)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700">
                        Final bill <ExternalLink className="h-3 w-3" />
                      </a>
                    </>
                  ) : null}
                  <a href="/datawise-moneyreceipt" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700">
                    Datewise register <ExternalLink className="h-3 w-3" />
                  </a>
                  <a href="/sampleReceipts" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700">
                    Receipt list <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5">
              <button
                type="button"
                onClick={() => setDetail(null)}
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
