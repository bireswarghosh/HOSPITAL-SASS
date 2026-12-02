'use client'

/**
 * Final Billing Summary & Reports (`/fina-bill-list2`), ported from the legacy
 * `src/pages/FinalBillingList2.jsx` in the Vite app.
 *
 * The legacy screen read `GET /fb` (date range + BillType + name search
 * server-side, admission no / phone / bill no filtered in the browser), offered
 * Export PDF / Export Excel, opened view/edit via `/fina-bill-copy/:id/:mode`,
 * created via `/fina-bill-add-copy`, deleted via `DELETE /fb/:id` (super admin
 * only) and sent the `bill_generated` WhatsApp template straight from the
 * browser.
 *
 * Everything here maps to this app's authenticated, tenant-scoped routes:
 *   - list  -> GET    /api/fb
 *   - delete -> DELETE /api/fb/[id]
 *   - whatsapp -> POST /api/fb/[id]/whatsapp   (secrets stay server-side)
 * View/edit/create still navigate to the same legacy URLs, which now fall
 * through to the module placeholder until those screens are ported.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Download,
  Eye,
  FileText,
  Filter,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import FinalBillingCopy from '@/components/fina-bill-copy/final-billing-copy'

type PermissionMap = Record<string, boolean | string[]>

type FinalBillRow = {
  FinalBillId: string
  BillNo?: string | null
  BillDate?: string | null
  BillTime?: string | null
  BillType?: string | null
  ReffId?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  ReciptAmt?: number | null
  AdmitionNo?: string | null
}

type Pagination = {
  page: number
  limit: number
  total: number
  pages: number
}

const DEFAULT_PAGINATION: Pagination = { page: 1, limit: 10, total: 0, pages: 1 }

/** `YYYY-MM-DD` for today in the user's own timezone. */
function today() {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

async function readJson(res: Response) {
  try {
    return await res.json()
  } catch {
    return { success: false, message: `Unexpected response (${res.status})` }
  }
}

export default function FinalBillingList2({
  isSuperAdmin,
  permissions,
}: {
  isSuperAdmin: boolean
  permissions: PermissionMap
}) {
  const router = useRouter()

  const [finalBillings, setFinalBillings] = useState<FinalBillRow[]>([])
  const [loading, setLoading] = useState(false)
  const [pagination, setPagination] = useState<Pagination>(DEFAULT_PAGINATION)

  const [fromDate, setFromDate] = useState(today())
  const [toDate, setToDate] = useState(today())
  const [searchName, setSearchName] = useState('')
  const [searchAdmNo, setSearchAdmNo] = useState('')
  const [searchPhone, setSearchPhone] = useState('')
  const [searchBillNo, setSearchBillNo] = useState('')
  const [searchBillType, setSearchBillType] = useState('')
  const [page, setPage] = useState(1)

  const [showConfirm, setShowConfirm] = useState(false)
  const [delId, setDelId] = useState('')
  const [delBtnLoading, setDelBtnLoading] = useState(false)

  const [viewBillId, setViewBillId] = useState<string | null>(null)
  const [editBillId, setEditBillId] = useState<string | null>(null)

  const [toasts, setToasts] = useState<{ id: number; kind: 'ok' | 'err' | 'info'; text: string }[]>([])
  const toastSeq = useRef(0)
  const toast = useCallback((kind: 'ok' | 'err' | 'info', text: string) => {
    const id = ++toastSeq.current
    setToasts((prev) => [...prev, { id, kind, text }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500)
  }, [])

  const may = useCallback(
    (key: string) => isSuperAdmin || permissions[key] !== false,
    [isSuperAdmin, permissions]
  )

  const fetchFinalBillings = useCallback(
    async (from: string, to: string, pageNo = 1) => {
      setLoading(true)
      try {
        const qs = new URLSearchParams({ startDate: from, endDate: to, page: String(pageNo), limit: '20' })
        if (searchName.trim()) qs.set('search', searchName.trim())
        if (searchBillType) qs.set('BillType', searchBillType)
        const res = await readJson(await fetch(`/api/fb?${qs.toString()}`))

        if (res.success) {
          let data = (res.data ?? []) as FinalBillRow[]
          // Legacy filtered these three fields in the browser after the server
          // returned the date/billtype/name-scoped page.
          if (searchAdmNo.trim()) data = data.filter((d) => d.ReffId && String(d.ReffId).includes(searchAdmNo.trim()))
          if (searchPhone.trim()) data = data.filter((d) => d.PhoneNo?.includes(searchPhone.trim()))
          if (searchBillNo.trim()) data = data.filter((d) => d.BillNo?.toLowerCase().includes(searchBillNo.trim().toLowerCase()))
          setFinalBillings(data)

          if (res.pagination) {
            setPagination({
              page: res.pagination.page,
              limit: res.pagination.limit,
              total: res.pagination.total,
              pages: res.pagination.totalPages,
            })
          }
        } else {
          setFinalBillings([])
          toast('err', res.message ?? 'Could not load final bills.')
        }
      } catch {
        setFinalBillings([])
        toast('err', 'Could not reach the server. Please try again.')
      } finally {
        setLoading(false)
      }
    },
    [searchName, searchAdmNo, searchPhone, searchBillNo, searchBillType, toast]
  )

  useEffect(() => {
    // Deferred to a task so the first paint happens before the request goes out
    // and `setLoading` is not called synchronously from the effect body.
    const t = setTimeout(() => {
      void fetchFinalBillings(fromDate, toDate, page)
    }, 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  // Deep link (parity with the register popups elsewhere): `?billId=<FinalBillId>`
  // opens that invoice in the view popup, e.g. from a bookmarked URL.
  // `?billId=<id>&mode=edit` opens it in the edit popup instead.
  useEffect(() => {
    try {
      const qs = new URLSearchParams(window.location.search)
      const deepId = qs.get('billId')?.trim()
      if (deepId) {
        if (qs.get('mode') === 'edit') setEditBillId(deepId)
        else setViewBillId(deepId)
      }
    } catch {
      // Non-browser or malformed query: the list still loads normally.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Escape dismisses the topmost popup.
  useEffect(() => {
    if (!viewBillId && !editBillId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editBillId) setEditBillId(null)
        else setViewBillId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [viewBillId, editBillId])

  const applyFilter = () => {
    setPage(1)
    // When already on page 1 the mount effect has nothing to re-run on, so the
    // fetch has to be triggered here; otherwise the page change does it.
    if (page === 1) void fetchFinalBillings(fromDate, toDate, 1)
  }

  const clearFilter = () => {
    setSearchName('')
    setSearchAdmNo('')
    setSearchPhone('')
    setSearchBillNo('')
    setSearchBillType('')
    const t = today()
    setFromDate(t)
    setToDate(t)
    setPage(1)
    if (page === 1) void fetchFinalBillings(t, t, 1)
  }

  const handleDelete = async (id: string) => {
    setDelBtnLoading(true)
    try {
      const res = await readJson(await fetch(`/api/fb/${encodeURIComponent(id)}`, { method: 'DELETE' }))
      if (res.success) {
        setShowConfirm(false)
        toast('ok', 'Final Bill Deleted Successfully.')
        setDelId('')
        void fetchFinalBillings(fromDate, toDate, page)
      } else {
        toast('err', res.message ?? 'Could not delete the final bill.')
        setShowConfirm(false)
      }
    } catch {
      toast('err', 'Could not delete the final bill.')
      setShowConfirm(false)
    } finally {
      setDelBtnLoading(false)
    }
  }

  const sendFinalBillWhatsApp = async (bill: FinalBillRow) => {
    if (!bill.FinalBillId) return
    try {
      const res = await readJson(
        await fetch(`/api/fb/${encodeURIComponent(bill.FinalBillId)}/whatsapp`, { method: 'POST' })
      )
      if (res.success) toast('ok', res.message ?? `WhatsApp sent to ${bill.PatientName}!`)
      else toast('err', res.message ?? 'WhatsApp send failed')
    } catch {
      toast('err', 'WhatsApp send failed')
    }
  }

  const exportListPDF = () => {
    if (!finalBillings || finalBillings.length === 0) {
      toast('info', 'No billing data to export')
      return
    }
    const doc = new jsPDF()
    doc.setFontSize(16)
    doc.setTextColor(6, 78, 59)
    doc.text('LORDS HEALTHCARE - FINAL BILLING SUMMARY REPORT', 14, 18)
    doc.setFontSize(10)
    doc.setTextColor(100)
    doc.text(`Filter Date Range: ${fromDate} to ${toDate}  |  Total Records: ${finalBillings.length}`, 14, 25)
    doc.line(14, 28, 196, 28)

    const tableData = finalBillings.map((b) => [
      b.BillNo || 'N/A',
      b.BillDate?.split('T')[0] || 'N/A',
      b.ReffId ? `A-${b.ReffId}` : 'N/A',
      b.PatientName || 'N/A',
      b.BillType || 'N/A',
      `Rs. ${b.ReciptAmt || 0}`,
    ])

    autoTable(doc, {
      startY: 32,
      head: [['Bill No', 'Bill Date', 'Admission No', 'Patient Name', 'Type', 'Receipt Amt']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [16, 185, 129] },
    })

    doc.save(`Final_Billing_Report_${fromDate}_to_${toDate}.pdf`)
    toast('ok', 'PDF Report Exported Successfully!')
  }

  const exportListExcel = () => {
    if (!finalBillings || finalBillings.length === 0) {
      toast('info', 'No billing data to export')
      return
    }
    let csvContent = 'data:text/csv;charset=utf-8,'
    csvContent += 'Bill No,Bill Date,Bill Time,Admission No,Patient Name,Bill Type,Receipt Amount\n'

    finalBillings.forEach((b) => {
      const row = [
        `"${b.BillNo || ''}"`,
        `"${b.BillDate?.split('T')[0] || ''}"`,
        `"${b.BillTime || ''}"`,
        `"${b.ReffId ? `A-${b.ReffId}` : ''}"`,
        `"${b.PatientName || ''}"`,
        `"${b.BillType || ''}"`,
        `"${b.ReciptAmt || 0}"`,
      ].join(',')
      csvContent += row + '\n'
    })

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `Final_Billing_Report_${fromDate}_to_${toDate}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    toast('ok', 'Excel/CSV File Downloaded!')
  }

const inputCls =
  'h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100'
const btnPrimary =
  'inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-3 text-sm font-black text-white shadow-md shadow-emerald-600/25 transition-all hover:brightness-110 active:scale-[0.97] disabled:opacity-60'
const btnGhost =
  'inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-600 shadow-sm transition hover:bg-slate-50 active:scale-[0.97] disabled:opacity-60'
const initialsOf = (name?: string | null) => {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}
const fmtRs = (v: number | null | undefined) =>
  '₹' + (Number(v ?? 0) || 0).toLocaleString('en-IN')

  const filteredCount = useMemo(() => finalBillings.length, [finalBillings])

  return (
    <div className="mx-auto w-full max-w-[1500px]">
      <style>{`
        .fb2-root * { box-sizing: border-box; }
        .fb2-root .fb2-toast {
          position: fixed; z-index: 60; top: 16px; right: 16px;
          display: flex; flex-direction: column; gap: 8px; max-width: 360px;
        }
        .fb2-root .fb2-toast-item {
          display: flex; align-items: flex-start; gap: 8px;
          padding: 10px 14px; border-radius: 12px; font-size: 0.85rem;
          color: #fff; box-shadow: 0 6px 18px rgba(15,23,42,.18); animation: fb2-pop .18s ease-out;
        }
        .fb2-root .fb2-toast-item.ok { background: #059669; }
        .fb2-root .fb2-toast-item.err { background: #dc2626; }
        .fb2-root .fb2-toast-item.info { background: #0284c7; }
        .fb2-root .btn-hero {
          display: inline-flex; align-items: center; gap: 6px;
          height: 34px; padding: 0 14px; border-radius: 10px;
          font-size: 0.8rem; font-weight: 800; color: #fff;
          backdrop-filter: blur(6px); transition: filter .15s, transform .1s;
          cursor: pointer;
        }
        .fb2-root .btn-hero:hover { filter: brightness(1.12); }
        .fb2-root .btn-hero:active { transform: scale(.97); }
        .fb2-root .btn-hero:disabled { opacity: .5; cursor: not-allowed; }
        @keyframes fb2-pop { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
      `}</style>

      <div className="fb2-root space-y-4">
        {/* Hero header */}
        <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#04140d] px-6 py-6 text-white shadow-xl shadow-emerald-950/40 sm:px-8">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
            <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-emerald-500/30" />
            <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-teal-500/25" style={{ animationDelay: '-3s' }} />
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent" />
          </div>

          <div className="relative flex flex-wrap items-center gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400 shadow-lg shadow-emerald-500/40">
                <FileText className="h-7 w-7" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-black uppercase tracking-[0.28em] text-emerald-300">Indoor · Final Billing</p>
                <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">
                  Final Billing{' '}
                  <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
                    Summary & Reports
                  </span>
                </h1>
                <p className="mt-1 text-[13px] text-slate-300">
                  Query indoor final bills by date, patient, admission, bill number or phone
                </p>
              </div>
            </div>

            <div className="ml-auto flex flex-wrap items-stretch gap-2">
              <span className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-red-500 to-rose-600 text-white shadow">
                  <FileText className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-lg leading-none font-black tabular-nums text-white">
                    {loading ? '…' : pagination.total.toLocaleString('en-IN')}
                  </span>
                  <span className="mt-1 block text-[10px] font-black tracking-[0.14em] text-slate-300 uppercase">Total Bills</span>
                </span>
              </span>
              <span className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow">
                  <Filter className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-lg leading-none font-black tabular-nums text-white">{pagination.page}/{pagination.pages || 1}</span>
                  <span className="mt-1 block text-[10px] font-black tracking-[0.14em] text-slate-300 uppercase">Page</span>
                </span>
              </span>
            </div>
          </div>

          <div className="relative mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
            <button className="btn-hero" onClick={exportListPDF} disabled={loading} style={{ background: 'linear-gradient(90deg,#10b981,#14b8a6)' }}>
              <FileText size={15} /> Export PDF
            </button>
            <button className="btn-hero" onClick={exportListExcel} disabled={loading} style={{ background: 'rgba(255,255,255,.12)', border: '1px solid rgba(255,255,255,.2)' }}>
              <Download size={15} /> Export Excel
            </button>
            {may('indoor_finalBillQuery_create') && (
              <button className="btn-hero" onClick={() => router.push('/fina-bill-add-copy')} style={{ background: 'rgba(255,255,255,.12)', border: '1px solid rgba(255,255,255,.2)' }}>
                <Plus size={15} /> New Bill
              </button>
            )}
            <button className="btn-hero ml-auto" onClick={() => router.back()} style={{ background: 'rgba(239,68,68,.85)' }}>
              <ArrowLeft size={15} /> Back
            </button>
          </div>
        </div>

        {/* ── Related links (parity map: legacy sidebar + due-details shortcuts) ── */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-[11px] font-bold text-slate-600 shadow-sm">
          <span className="font-black uppercase tracking-[0.12em] text-slate-400">Related:</span>
          <a href="/PatientRegistrationList" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-emerald-500 hover:text-white">Admission List</a>
          <a href="/othercharges" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-emerald-500 hover:text-white">Other Charges</a>
          <a href="/DoctorVisit" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-emerald-500 hover:text-white">Doctor Visit</a>
          <a href="/OTBillingIpd" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-emerald-500 hover:text-white">OT Billing</a>
          <a href="/BedTransfer" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-emerald-500 hover:text-white">Bed Transfer</a>
          <a href="/discharge" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-emerald-500 hover:text-white">Discharge</a>
          <a href="/PatientWiseDueDetails" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-emerald-500 hover:text-white">Patient Due Details</a>
          <span className="ml-auto hidden font-mono font-semibold text-slate-400 md:inline">deep link: ?billId=…</span>
        </div>

        {/* Filter panel */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-2 bg-gradient-to-r from-slate-800 via-slate-700 to-emerald-800 px-4 py-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-white/15 text-white">
              <Filter className="h-3.5 w-3.5" />
            </span>
            <h2 className="text-[11px] font-black tracking-wider text-white uppercase">Filters</h2>
            <span className="ml-auto rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-bold text-slate-200 tabular-nums">
              {fromDate} → {toDate}
            </span>
          </div>
          <div className="px-5 py-4">
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Patient Name</label>
                <input className={inputCls} style={{ width: 150 }} placeholder="Patient Name" value={searchName}
                  onChange={(e) => setSearchName(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Admission No</label>
                <input className={inputCls} style={{ width: 130 }} placeholder="Admission No" value={searchAdmNo}
                  onChange={(e) => setSearchAdmNo(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Bill No</label>
                <input className={inputCls} style={{ width: 120 }} placeholder="Bill No" value={searchBillNo}
                  onChange={(e) => setSearchBillNo(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Phone</label>
                <input className={inputCls} style={{ width: 130 }} placeholder="Phone" value={searchPhone}
                  onChange={(e) => setSearchPhone(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Bill Type</label>
                <select className={inputCls} style={{ width: 110 }} value={searchBillType}
                  onChange={(e) => setSearchBillType(e.target.value)}>
                  <option value="">All Type</option>
                  <option value="F">Final</option>
                  <option value="I">Interim</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">From</label>
                <input type="date" className={inputCls} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">To</label>
                <input type="date" className={inputCls} value={toDate} onChange={(e) => setToDate(e.target.value)} />
              </div>
              <div className="flex gap-2">
                <button className={btnPrimary} onClick={applyFilter} disabled={loading}>
                  <Filter size={15} /> Filter
                </button>
                <button className={btnGhost} onClick={clearFilter} disabled={loading}>
                  <RotateCcw size={15} /> Clear
                </button>
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="max-h-[440px] overflow-auto px-2 pb-2">
            <table className="w-full border-collapse text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 text-left text-xs font-black uppercase tracking-wide text-white">
                  <th className="px-4 py-3">Actions</th>
                  <th className="px-3 py-3">Bill No.</th>
                  <th className="px-3 py-3">Bill Date</th>
                  <th className="px-3 py-3">Bill Time</th>
                  <th className="px-3 py-3">Admission No.</th>
                  <th className="px-3 py-3">Patient Name</th>
                  <th className="px-3 py-3">Bill Type</th>
                  <th className="px-3 py-3 text-right">Receipt Amt.</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-10 text-center text-slate-400">
                      <Loader2 size={20} className="mx-auto animate-spin" />
                    </td>
                  </tr>
                ) : finalBillings.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-10 text-center text-slate-400">
                      No final bills found
                    </td>
                  </tr>
                ) : (
                  finalBillings.map((admission, i) => (
                    <tr key={admission.FinalBillId || i} className="group border-b border-slate-100 transition-colors hover:bg-emerald-50/40">
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <div className="flex items-center gap-1">
                          {may('indoor_finalBillQuery_view') && (
                            <button title="View" className="rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                              onClick={() => setViewBillId(admission.FinalBillId)}>
                              <Eye size={14} />
                            </button>
                          )}
                          {may('indoor_finalBillQuery_edit') && (
                            <button title="Edit" className="rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                              onClick={() => setEditBillId(admission.FinalBillId)}>
                              <Pencil size={14} />
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button title="Delete" className="rounded-lg bg-gradient-to-r from-red-500 to-rose-500 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                              onClick={() => {
                                setDelId(admission.FinalBillId)
                                setShowConfirm(true)
                              }}>
                              <Trash2 size={14} />
                            </button>
                          )}
                          {may('indoor_finalBillQuery_whatsapp') && (
                            <button title="Send WhatsApp" className="rounded-lg bg-gradient-to-r from-green-500 to-emerald-600 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                              onClick={() => void sendFinalBillWhatsApp(admission)}>
                              <MessageCircle size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs font-black text-slate-700 ring-1 ring-inset ring-slate-200">
                          {admission.BillNo || 'N/A'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 tabular-nums">
                        {admission.BillDate?.split('T')[0]?.split('-')?.reverse()?.join('/') || 'N/A'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{admission.BillTime || 'N/A'}</td>
                      <td className="px-3 py-2.5 font-mono text-xs text-slate-500">
                        {admission.ReffId ? `A-${admission.ReffId}` : 'N/A'}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="flex items-center gap-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-400 text-[11px] font-black text-white shadow">
                            {initialsOf(admission.PatientName)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-slate-800">{admission.PatientName || 'N/A'}</span>
                            {admission.PhoneNo ? (
                              <span className="block font-mono text-[10px] text-slate-400">{admission.PhoneNo}</span>
                            ) : null}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black uppercase ${
                          admission.BillType === 'F'
                            ? 'bg-emerald-100 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                            : 'bg-sky-100 text-sky-700 ring-1 ring-inset ring-sky-200'
                        }`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${admission.BillType === 'F' ? 'bg-emerald-500' : 'bg-sky-500'}`} />
                          {admission.BillType === 'F' ? 'Final' : admission.BillType === 'I' ? 'Interim' : admission.BillType || 'N/A'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-black tabular-nums text-slate-800">{fmtRs(admission.ReciptAmt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Footer / pagination */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3">
            <div className="flex items-center gap-2">
              <button className={btnGhost} disabled={pagination.page === 1 || loading} onClick={() => setPage((p) => p - 1)}>
                ← Previous
              </button>
              <span className="text-sm font-semibold text-slate-600">
                Page <span className="font-black text-slate-800">{pagination.page}</span> of{' '}
                <span className="font-black text-slate-800">{pagination.pages || 1}</span> ·{' '}
                <span className="font-black text-slate-800">{pagination.total}</span> bills · showing{' '}
                <span className="font-black text-emerald-700">{filteredCount}</span>
              </span>
              <button className={btnGhost} disabled={pagination.page >= pagination.pages || loading} onClick={() => setPage((p) => p + 1)}>
                Next →
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Final Bill View popup */}
      {viewBillId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-5" onClick={() => setViewBillId(null)}>
          <div
            className="rise-in relative flex max-h-[calc(100vh-3rem)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Popup header — compact */}
            <div className="relative shrink-0 overflow-hidden border-b border-white/10 bg-[#0b1020] px-4 py-2.5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="orb right-[-5rem] top-[-5rem] h-48 w-48 bg-cyan-500/20" />
                <div className="orb bottom-[-6rem] left-[40%] h-48 w-48 bg-indigo-600/30" />
              </div>
              <div className="relative flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 shadow-md shadow-sky-900/40 ring-1 ring-white/20">
                  <Eye size={15} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black leading-tight">
                    Bill&nbsp;
                    <span className="bg-gradient-to-r from-cyan-200 via-sky-100 to-emerald-200 bg-clip-text text-transparent">
                      {finalBillings.find((b) => b.FinalBillId === viewBillId)?.BillNo || viewBillId}
                    </span>
                    <span className="mx-2 text-slate-600">·</span>
                    <span className="font-semibold text-slate-300">
                      {finalBillings.find((b) => b.FinalBillId === viewBillId)?.PatientName || 'Patient'}
                    </span>
                  </p>
                </div>
                <button
                  onClick={() => setViewBillId(null)}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white transition hover:bg-white/15"
                  aria-label="Close preview"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Scrollable body */}
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
              <FinalBillingCopy
                billId={viewBillId}
                mode="view"
                isSuperAdmin={isSuperAdmin}
                permissions={permissions}
                hideHeader
              />
            </div>
          </div>
        </div>
      )}

      {/* Final Bill Edit popup — normal content width, same as view.
          Full header is kept: the Estimate/Final toggle and Save Settlement
          live in it, so hiding it would leave no way to save. */}
      {editBillId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-5" onClick={() => setEditBillId(null)}>
          <div
            className="rise-in relative flex max-h-[calc(100vh-3rem)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Scrollable body */}
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
              <FinalBillingCopy
                billId={editBillId}
                mode="edit"
                isSuperAdmin={isSuperAdmin}
                permissions={permissions}
                onClose={() => setEditBillId(null)}
                onSaved={() => {
                  setEditBillId(null)
                  void fetchFinalBillings(fromDate, toDate, page)
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onClick={() => setShowConfirm(false)}>
          <div className="rise-in w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-black text-slate-900">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-red-500 to-rose-500 text-white shadow">
                  <Trash2 size={16} />
                </span>
                Confirm Delete
              </h3>
              <button className="text-slate-400 hover:text-slate-600" onClick={() => setShowConfirm(false)}>
                <X size={18} />
              </button>
            </div>
            <p className="text-sm text-slate-600">Are you sure you want to delete this final bill?</p>
            <div className="mt-5 flex justify-end gap-3">
              <button className={btnGhost} onClick={() => setShowConfirm(false)} disabled={delBtnLoading}>
                Cancel
              </button>
              <button className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 px-4 text-sm font-black text-white shadow-md shadow-red-600/25 transition-all hover:brightness-110 disabled:opacity-60"
                onClick={() => void handleDelete(delId)} disabled={delBtnLoading}>
                {delBtnLoading && <Loader2 size={15} className="animate-spin" />} Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="fb2-root fb2-toast" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`fb2-toast-item ${t.kind}`}>
            <span className="flex-1">{t.text}</span>
            <button className="text-white/80 hover:text-white" onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}>
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}