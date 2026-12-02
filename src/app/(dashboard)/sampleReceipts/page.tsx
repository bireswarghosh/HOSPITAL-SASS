'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft, Eye, History, List, Loader2, MessageCircle, PencilLine,
  Plus, Printer, Search, ShieldCheck, Trash2,
} from 'lucide-react'
import { swalAlert, swalConfirm, swalError, swalSuccess } from '@/lib/swal'
import CaseVersionDiffModal, { type AuditLogInput } from '@/components/audit/case-version-diff-modal'
import { AddReceiptModal } from '@/components/indoor-receipt/add-receipt-modal'

const PAYMENT_LABELS: Record<number, string> = { 0: 'Cash', 1: 'Bank', 2: 'Card', 3: 'UPI' }

type ReceiptRow = {
  ReceiptId?: string
  ReceiptNo?: string | null
  ReceiptDate?: string | Date | null
  ReceiptTime?: string | null
  PatientName?: string | null
  Phone?: string | null
  Amount?: number | null
  ReffId?: string | null
  PaymentType?: number | null
  Raw?: Record<string, unknown>
}

type LogRow = {
  id?: string | number
  createdAt?: string | Date | null
  username?: string | null
  action?: string | null
  details?: string | null
  ipAddress?: string | null
}

const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const fmtDT = (v: unknown) => {
  if (!v) return ''
  try {
    return new Date(String(v)).toLocaleString('en-IN', { hour12: true })
  } catch {
    return String(v)
  }
}
const fmtDate = (v: unknown) => {
  if (!v) return '-'
  return String(v).slice(0, 10)
}
const money = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const inputCls =
  'h-8 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100'

export default function SampleReceiptsPage() {
  const router = useRouter()
  const [tab, setTab] = useState<'list' | 'logs'>('list')

  // list
  const [receipts, setReceipts] = useState<ReceiptRow[]>([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [limit] = useState(10)
  const [total, setTotal] = useState(0)
  const [pages, setPages] = useState(0)
  const [dateFrom, setDateFrom] = useState(todayStr())
  const [dateTo, setDateTo] = useState(todayStr())
  const [searchName, setSearchName] = useState('')
  const [searchReceiptNo, setSearchReceiptNo] = useState('')
  const [searchPhone, setSearchPhone] = useState('')
  const [searchRefId, setSearchRefId] = useState('')
  const [error, setError] = useState('')

  // audit logs
  const [logs, setLogs] = useState<LogRow[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [logsPage, setLogsPage] = useState(1)
  const [logsTotal, setLogsTotal] = useState(0)
  const [logsPages, setLogsPages] = useState(0)
  const [diffLog, setDiffLog] = useState<AuditLogInput | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [modalReceipt, setModalReceipt] = useState<{ id: string; mode: 'view' | 'edit' } | null>(null)

  const fetchReceipts = useCallback(
    async (p = page) => {
      setLoading(true)
      setError('')
      try {
        const qs = new URLSearchParams({
          page: String(p),
          limit: String(limit),
          fromDate: dateFrom,
          toDate: dateTo,
        })
        const search = searchReceiptNo || searchRefId || ''
        if (search) qs.set('search', search)
        if (searchName) qs.set('patientName', searchName)
        if (searchPhone) qs.set('phone', searchPhone)
        const j = await fetch(`/api/indoor-money-receipts?${qs.toString()}`).then((r) => r.json())
        if (!j.success) {
          setError(j.message || 'Failed to load receipts')
          return
        }
        setReceipts(
          (j.data ?? []).map((x: Record<string, unknown>) => ({
            ReceiptId: String(x.MoneyreeciptId ?? ''),
            ReceiptNo: (x.MoneyreeciptNo as string | null) ?? null,
            ReceiptDate: (x.ReceiptDate as string | null) ?? null,
            ReceiptTime: (x.ReceiptTime as string | null) ?? null,
            PatientName: (x.PatientName as string | null) ?? null,
            Phone: (x.PhoneNo as string | null) ?? null,
            Amount: (x.Amount as number | null) ?? null,
            ReffId: (x.RefferenceId as string | null) ?? null,
            PaymentType: (x.PaymentType as number | null) ?? null,
            Raw: x,
          }))
        )
        setTotal(j.pagination?.total ?? 0)
        setPages(j.pagination?.totalPages ?? 0)
        setPage(j.pagination?.page ?? p)
      } catch {
        setError('Network error loading receipts')
      } finally {
        setLoading(false)
      }
    },
    [page, limit, dateFrom, dateTo, searchName, searchReceiptNo, searchPhone, searchRefId]
  )

  const fetchLogs = useCallback(async (p = logsPage) => {
    setLogsLoading(true)
    try {
      const qs = new URLSearchParams({ action: 'edit_receipt_unlock', page: String(p), limit: '10' })
      const j = await fetch(`/api/activity-log?${qs.toString()}`).then((r) => r.json())
      if (j.success) {
        setLogs(j.data ?? [])
        setLogsTotal(j.total ?? 0)
        setLogsPages(Math.max(1, Math.ceil((j.total ?? 0) / 10)))
        setLogsPage(j.page ?? p)
      }
    } catch {
      setLogs([])
    } finally {
      setLogsLoading(false)
    }
  }, [logsPage])

  useEffect(() => {
    const t = setTimeout(() => fetchReceipts(1), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (tab === 'logs') {
      const t = setTimeout(() => fetchLogs(1), 0)
      return () => clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  const clearAll = () => {
    const t = todayStr()
    setDateFrom(t)
    setDateTo(t)
    setSearchName('')
    setSearchReceiptNo('')
    setSearchPhone('')
    setSearchRefId('')
    setTimeout(() => fetchReceipts(1), 0)
  }

  const handleDelete = async (rid: string) => {
    if (!(await swalConfirm('Are you sure you want to delete this receipt?'))) return
    try {
      const j = await fetch(`/api/indoor-money-receipts/${encodeURIComponent(rid)}`, { method: 'DELETE' }).then((r) => r.json())
      if (!j.success) swalError(j.message || 'Error deleting receipt')
      else {
        swalSuccess('Receipt deleted successfully')
        fetchReceipts(page)
      }
    } catch {
      swalError('Error deleting receipt')
    }
  }

  const whatsApp = async (r: ReceiptRow) => {
    let phone = String(r.Phone ?? '').replace(/\D/g, '')
    if (!phone) {
      swalAlert('No phone number found for this patient.')
      return
    }
    if (phone.length === 10) phone = '91' + phone

    const patientName = r.PatientName || 'Patient'
    try {
      const j = await fetch('/api/whatsapp-settings/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactNo: phone,
          messageType: 'template',
          templateName: 'payment_received',
          templateComponents: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: patientName },
                { type: 'text', text: Number(r.Amount ?? 0).toFixed(2) },
                { type: 'text', text: String(r.ReceiptNo ?? 'N/A') },
                {
                  type: 'text',
                  text: r.ReceiptDate
                    ? new Date(String(r.ReceiptDate)).toLocaleDateString('en-IN')
                    : new Date().toLocaleDateString('en-IN'),
                },
              ],
            },
          ],
          recipientRole: 'patient',
          recipientName: patientName,
        }),
      }).then((res) => res.json())
      if (!j.success) throw new Error(j.message || 'Failed to send WhatsApp')
      swalAlert(`WhatsApp sent to ${patientName}.`)
    } catch (e) {
      swalAlert(`WhatsApp send failed: ${e instanceof Error ? e.message : 'unknown error'}`)
    }
  }

  /** View/Edit open the same receipt popup; Print keeps the printable page. */
  const openReceipt = (rid: string, mode: 'view' | 'edit') => {
    setModalReceipt({ id: rid, mode })
  }

  const openPrint = (rid: string) => {
    router.push(`/initialFormData/${encodeURIComponent(rid)}?mode=view&print=1`)
  }

  /** Turns a receipt row into the audit-log shape the lifecycle modal expects. */
  const receiptAsLog = (r: ReceiptRow): AuditLogInput => ({
    id: String(r.ReceiptId ?? ''),
    patientId: String(r.ReffId ?? r.ReceiptNo ?? r.ReceiptId ?? ''),
    patientName: r.PatientName ?? null,
    username: 'Cashier',
    action: 'receipt',
    createdAt: r.ReceiptDate ? String(r.ReceiptDate) : null,
    fieldChanges: r.Raw ?? r,
    details: `Money receipt ${r.ReceiptNo ?? r.ReceiptId} for ${r.PatientName ?? 'Patient'}`,
  })

  const tabBtn = (active: boolean, danger = false) =>
    `inline-flex h-8 items-center gap-1.5 rounded-xl px-3.5 text-[11px] font-black transition ${
      active
        ? danger
          ? 'bg-red-600 text-white shadow'
          : 'bg-blue-600 text-white shadow'
        : danger
          ? 'bg-red-50 text-red-600 ring-1 ring-red-200 hover:bg-red-100'
          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
    }`

  return (
    <div className="flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col gap-2" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}>
      {/* header */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-900 px-5 py-3.5 text-white shadow-lg">
        <div className="orb left-[3%] top-[-90%] h-[14rem] w-[14rem] bg-cyan-400/25" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-60" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 shadow-inner backdrop-blur">
            {tab === 'list' ? <List className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-black uppercase tracking-wide">
              {tab === 'list' ? 'Money Receipt List' : '🔒 Money Receipt Edit Audit Logs'}
            </h1>
            <p className="truncate text-[11px] font-semibold text-indigo-100">
              {tab === 'list' ? `${total} receipts · ${dateFrom} → ${dateTo}` : `${logsTotal} audit records`}
            </p>
          </div>
          <div className="ml-auto flex shrink-0 flex-wrap items-center gap-1.5">
            {tab === 'list' && (
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-[11px] font-black text-white shadow-lg shadow-emerald-600/30 transition hover:bg-emerald-700"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            )}
            <button type="button" onClick={() => setTab('list')} className={tabBtn(tab === 'list')}>
              <List className="h-3.5 w-3.5" /> List
            </button>
            <button type="button" onClick={() => setTab('logs')} className={tabBtn(tab === 'logs', true)}>
              <ShieldCheck className="h-3.5 w-3.5" /> Audit Logs
            </button>
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-[11px] font-black backdrop-blur transition hover:bg-white/30"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-[11px] font-bold text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="underline">Dismiss</button>
        </div>
      )}

      {tab === 'list' ? (
        <>
          {/* filters */}
          <div className="flex shrink-0 flex-wrap items-end gap-2 rounded-2xl border-0 bg-white px-3 py-2.5 shadow-sm">
            <div>
              <label className="mb-0.5 block text-[10px] font-bold tracking-wider text-slate-400 uppercase">Date From</label>
              <input type="date" className={inputCls} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div>
              <label className="mb-0.5 block text-[10px] font-bold tracking-wider text-slate-400 uppercase">Date To</label>
              <input type="date" className={inputCls} value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
            <div>
              <label className="mb-0.5 block text-[10px] font-bold tracking-wider text-slate-400 uppercase">Patient Name</label>
              <input className={inputCls} placeholder="Search by name..." value={searchName} onChange={(e) => setSearchName(e.target.value)} />
            </div>
            <div>
              <label className="mb-0.5 block text-[10px] font-bold tracking-wider text-slate-400 uppercase">Receipt No</label>
              <input className={inputCls} placeholder="Receipt No" value={searchReceiptNo} onChange={(e) => setSearchReceiptNo(e.target.value)} />
            </div>
            <div>
              <label className="mb-0.5 block text-[10px] font-bold tracking-wider text-slate-400 uppercase">Phone</label>
              <input className={inputCls} placeholder="Phone No" value={searchPhone} onChange={(e) => setSearchPhone(e.target.value)} />
            </div>
            <div>
              <label className="mb-0.5 block text-[10px] font-bold tracking-wider text-slate-400 uppercase">Ref ID</label>
              <input className={inputCls} placeholder="Reference ID" value={searchRefId} onChange={(e) => setSearchRefId(e.target.value)} />
            </div>
            <button
              type="button"
              onClick={() => fetchReceipts(1)}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-[11px] font-black text-white transition hover:bg-blue-700"
            >
              <Search className="h-3.5 w-3.5" /> Search
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-slate-100 px-4 text-[11px] font-black text-slate-600 transition hover:bg-slate-200"
            >
              Clear
            </button>
          </div>

          {/* table */}
          <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border-0 bg-white shadow-sm">
            <div className="theme-scroll min-h-0 flex-1 overflow-auto">
              <table className="w-full min-w-[760px] border-collapse text-xs">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-blue-600 text-left text-[10px] font-black uppercase tracking-wider text-white">
                    <th className="px-2.5 py-2.5">Actions</th>
                    <th className="px-2.5 py-2.5">Receipt No</th>
                    <th className="px-2.5 py-2.5">Date</th>
                    <th className="px-2.5 py-2.5">Patient</th>
                    <th className="px-2.5 py-2.5">Mode</th>
                    <th className="px-2.5 py-2.5 text-right">Amount</th>
                    <th className="px-2.5 py-2.5">Admission</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-10 text-center font-semibold text-slate-400">
                        <Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" /> Loading...
                      </td>
                    </tr>
                  ) : receipts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-10 text-center font-semibold text-slate-400">
                        No receipts found
                      </td>
                    </tr>
                  ) : (
                    receipts.map((r, i) => (
                      <tr key={`${r.ReceiptId}-${i}`} className={`border-b border-slate-100 ${i % 2 ? 'bg-slate-50/40' : ''} hover:bg-blue-50/50`}>
                        <td className="px-2.5 py-1.5">
                          <span className="flex items-center gap-1">
                            <button type="button" onClick={() => openReceipt(String(r.ReceiptId ?? ''), 'view')} title="View" className="rounded-lg border border-cyan-200 bg-cyan-50 p-1.5 text-cyan-700 hover:bg-cyan-100">
                              <Eye className="h-3 w-3" />
                            </button>
                            <button type="button" onClick={() => openReceipt(String(r.ReceiptId ?? ''), 'edit')} title="Edit" className="rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100">
                              <PencilLine className="h-3 w-3" />
                            </button>
                            <button type="button" onClick={() => handleDelete(String(r.ReceiptId ?? ''))} title="Delete" className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100">
                              <Trash2 className="h-3 w-3" />
                            </button>
                            <button type="button" onClick={() => whatsApp(r)} title="Send WhatsApp" className="rounded-lg border border-green-200 bg-green-50 p-1.5 text-green-600 hover:bg-green-100">
                              <MessageCircle className="h-3 w-3" />
                            </button>
                            <button type="button" onClick={() => openPrint(String(r.ReceiptId ?? ''))} title="Print" className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-600 hover:bg-slate-100">
                              <Printer className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDiffLog(receiptAsLog(r))}
                              title="Version Control & Audit Trail"
                              className="rounded-lg border border-orange-200 bg-orange-50 p-1.5 text-orange-600 hover:bg-orange-100"
                            >
                              <History className="h-3 w-3" />
                            </button>
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 font-mono font-bold text-blue-700">{r.ReceiptNo ?? '-'}</td>
                        <td className="px-2.5 py-1.5 text-slate-600 tabular-nums">{fmtDate(r.ReceiptDate)}</td>
                        <td className="px-2.5 py-1.5 font-bold text-slate-800">{r.PatientName || '-'}</td>
                        <td className="px-2.5 py-1.5">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-600 ring-1 ring-slate-200">
                            {PAYMENT_LABELS[Number(r.PaymentType ?? 0)] ?? 'Cash'}
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-black text-emerald-700 tabular-nums">₹{money(Number(r.Amount ?? 0))}</td>
                        <td className="px-2.5 py-1.5 font-mono text-slate-500">{r.ReffId ?? '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* pagination */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => fetchReceipts(page - 1)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600 disabled:opacity-40"
              >
                ◀ Prev
              </button>
              <span className="text-[11px] font-semibold text-slate-500">
                Page <strong className="text-blue-700">{page}</strong> of <strong className="text-blue-700">{pages || 1}</strong> — Total Records: {total}
              </span>
              <button
                type="button"
                disabled={page >= pages}
                onClick={() => fetchReceipts(page + 1)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600 disabled:opacity-40"
              >
                Next ▶
              </button>
            </div>
          </section>
        </>
      ) : (
        <>
          {/* audit logs */}
          <div className="shrink-0 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-[12px] font-semibold text-blue-700">
            <span className="font-black">Audit Compliance Transparency:</span> All receipt edits require mandatory unlocking and justification.
          </div>
          <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border-0 bg-white shadow-sm">
            <div className="theme-scroll min-h-0 flex-1 overflow-auto">
              <table className="w-full min-w-[640px] border-collapse text-xs">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-slate-900 text-left text-[10px] font-black uppercase tracking-wider text-white">
                    <th className="px-2.5 py-2.5">Timestamp</th>
                    <th className="px-2.5 py-2.5">Action By</th>
                    <th className="px-2.5 py-2.5">Audit Details / Justification</th>
                    <th className="px-2.5 py-2.5">IP Address</th>
                  </tr>
                </thead>
                <tbody>
                  {logsLoading ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-10 text-center font-semibold text-slate-400">
                        <Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" /> Loading audit trail...
                      </td>
                    </tr>
                  ) : logs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-10 text-center font-semibold text-slate-400">
                        No receipt edit logs found.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log, i) => (
                      <tr key={`${log.id}-${i}`} className={`border-b border-slate-100 ${i % 2 ? 'bg-slate-50/40' : ''}`}>
                        <td className="px-2.5 py-2 whitespace-nowrap text-slate-600 tabular-nums">{fmtDT(log.createdAt)}</td>
                        <td className="px-2.5 py-2">
                          <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">{log.username ?? '-'}</span>
                        </td>
                        <td className="px-2.5 py-2">
                          <span className="block text-[11px] font-black text-red-600">{String(log.action ?? '').toUpperCase()}</span>
                          <span className="block break-words text-[11px] text-slate-600">{log.details ?? ''}</span>
                        </td>
                        <td className="px-2.5 py-2 font-mono text-[11px] text-slate-400">{log.ipAddress ?? '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2">
              <button
                type="button"
                disabled={logsPage <= 1}
                onClick={() => fetchLogs(logsPage - 1)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600 disabled:opacity-40"
              >
                ◀ Prev
              </button>
              <span className="text-[11px] font-semibold text-slate-500">
                Page <strong className="text-blue-700">{logsPage}</strong> of <strong className="text-blue-700">{logsPages || 1}</strong> — Total Audit Records: {logsTotal}
              </span>
              <button
                type="button"
                disabled={logsPage >= logsPages}
                onClick={() => fetchLogs(logsPage + 1)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600 disabled:opacity-40"
              >
                Next ▶
              </button>
            </div>
          </section>
        </>
      )}

      <CaseVersionDiffModal log={diffLog} onClose={() => setDiffLog(null)} />
      <AddReceiptModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={() => {
          setTab('list')
          fetchReceipts(1)
        }}
      />
      <AddReceiptModal
        open={Boolean(modalReceipt)}
        receiptId={modalReceipt?.id}
        initialMode={modalReceipt?.mode ?? 'view'}
        onClose={() => setModalReceipt(null)}
        onCreated={() => {
          setTab('list')
          fetchReceipts(page)
        }}
      />
    </div>
  )
}