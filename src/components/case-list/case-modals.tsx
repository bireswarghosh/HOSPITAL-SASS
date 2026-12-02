'use client'

/**
 * CaseList row modals, mirroring the legacy CaseList row actions:
 * View (read-only case sheet), Trace Flow (the case's journey from
 * registration through tests and receipts, the same tables legacy's
 * CaseFlowExplorer shows for a case), and Open Files (the case's Google
 * Drive documents via `/api/case-files`).
 */

import { useEffect, useState } from 'react'
import {
  FileText,
  FlaskConical,
  History,
  Inbox,
  Loader2,
  ReceiptText,
  ShieldAlert,
  Waypoints,
  X,
} from 'lucide-react'

export type CaseDetail = Record<string, unknown> & {
  tests?: Record<string, unknown>[]
  receipts?: Record<string, unknown>[]
}

function str(v: unknown, fb = '—'): string {
  if (v === null || v === undefined || v === '') return fb
  return String(v)
}

function fmtDate(v: unknown): string {
  if (!v) return '—'
  const d = new Date(String(v))
  if (Number.isNaN(d.getTime())) return String(v).slice(0, 10)
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function fmtDateTime(v: unknown): string {
  if (!v) return '—'
  const d = new Date(String(v))
  if (Number.isNaN(d.getTime())) return String(v)
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

function money(v: unknown): string {
  const n = Number(v ?? 0)
  return Number.isNaN(n) ? '—' : n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

function Shell({
  title,
  subtitle,
  onClose,
  children,
  wide,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onClose} />
      <div
        className={`rise-in relative flex max-h-[88vh] w-full ${wide ? 'max-w-3xl' : 'max-w-xl'} flex-col overflow-hidden rounded-2xl bg-white shadow-2xl`}
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-slate-100 px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[14px] font-black text-slate-800">{title}</h2>
            {subtitle && <p className="truncate text-[11px] font-semibold text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-full bg-slate-100 p-1.5 text-slate-500 transition hover:bg-slate-200"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  )
}

function useCaseDetail(caseId: string | null) {
  const [data, setData] = useState<CaseDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!caseId) return
    let active = true
    setLoading(true)
    setError('')
    setData(null)
    fetch(`/api/cases/${encodeURIComponent(caseId)}`)
      .then(async (res) => {
        const json = await res.json().catch(() => null)
        if (!active) return
        if (!res.ok || !json?.success) {
          setError(json?.message || `Failed to load case (HTTP ${res.status})`)
        } else {
          setData(json.data)
        }
      })
      .catch(() => {
        if (active) setError('Network error loading case')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [caseId])
  return { data, loading, error }
}

function Field({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2">
      <div className="text-[9px] font-black tracking-wider text-slate-400 uppercase">{label}</div>
      <div className="truncate text-[12px] font-bold text-slate-800" title={str(value)}>
        {str(value)}
      </div>
    </div>
  )
}

export function ViewModal({ caseId, onClose }: { caseId: string; onClose: () => void }) {
  const { data, loading, error } = useCaseDetail(caseId)
  return (
    <Shell title={`Case ${caseId}`} subtitle="Read-only case sheet" onClose={onClose} wide>
      {loading ? (
        <p className="flex items-center justify-center gap-2 py-10 text-[12px] font-semibold text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading case…
        </p>
      ) : error || !data ? (
        <p className="py-10 text-center text-[12px] font-bold text-red-600">{error || 'Case not found'}</p>
      ) : (
        <div className="flex flex-col gap-4">
          <div>
            <h3 className="mb-1.5 text-[11px] font-black tracking-wider text-slate-400 uppercase">Case</h3>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <Field label="Case No" value={data.CaseNo} />
              <Field label="Case Date" value={fmtDate(data.CaseDate)} />
              <Field label="Sample ID" value={data.CaseS} />
              <Field label="Slip No" value={data.SlipNo} />
              <Field label="Doctor" value={data.DoctorName ? `Dr. ${data.DoctorName}` : null} />
              <Field label="Collection" value={data.CollDt ? `${fmtDate(data.CollDt)} ${str(data.CollTime, '')}`.trim() : null} />
              <Field label="Report Date" value={fmtDate(data.ReportDate)} />
              <Field label="Status" value={data.CancelTest ? 'Cancelled' : 'Active'} />
            </div>
          </div>
          <div>
            <h3 className="mb-1.5 text-[11px] font-black tracking-wider text-slate-400 uppercase">Patient</h3>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <Field label="Name" value={data.PatientName} />
              <Field label="Age / Sex" value={`${str(data.Age, '')} ${str(data.AgeType, '')} / ${str(data.Sex, '')}`.trim()} />
              <Field label="Phone" value={data.MobileNo ?? data.Phone} />
              <Field label="Guardian" value={data.FName} />
              <Field label="Address" value={[data.Add1, data.Add2, data.Add3].filter(Boolean).join(', ')} />
              <Field label="Area" value={data.Area} />
              <Field label="Email" value={data.Email} />
              <Field label="Card No" value={data.CardNo} />
            </div>
          </div>
          <div>
            <h3 className="mb-1.5 text-[11px] font-black tracking-wider text-slate-400 uppercase">Amounts</h3>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <Field label="Total" value={data.Total != null ? `₹${money(data.Total)}` : null} />
              <Field label="Discount" value={data.DescAmt != null ? `₹${money(data.DescAmt)}` : null} />
              <Field label="Gross" value={data.GrossAmt != null ? `₹${money(data.GrossAmt)}` : null} />
              <Field label="Advance" value={data.Advance != null ? `₹${money(data.Advance)}` : null} />
              <Field label="Paid" value={data.ReceiptPaid != null ? `₹${money(data.ReceiptPaid)}` : null} />
              <Field label="Balance" value={data.Balance != null ? `₹${money(data.Balance)}` : null} />
              <Field label="Payment" value={data.PaymentType} />
              <Field label="Narration" value={data.Narration ?? data.Remarks} />
            </div>
          </div>
          <div>
            <h3 className="mb-1.5 text-[11px] font-black tracking-wider text-slate-400 uppercase">
              Tests ({(data.tests ?? []).length})
            </h3>
            {(data.tests ?? []).length === 0 ? (
              <p className="text-[12px] font-semibold text-slate-400">No test lines.</p>
            ) : (
              <ul className="space-y-1.5">
                {(data.tests ?? []).map((t, i) => (
                  <li key={i} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[12px]">
                    <span className="w-5 shrink-0 text-center font-black text-slate-400 tabular-nums">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate font-bold text-slate-700">
                      {str(t.TestName ?? t.TestId)}
                    </span>
                    <span className="shrink-0 font-semibold text-slate-400 tabular-nums">₹{money(t.Rate)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <a
              href={`/CaseEntry?caseId=${encodeURIComponent(caseId)}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 py-2 text-[11px] font-black text-white transition hover:bg-sky-800"
            >
              Open in Case Entry
            </a>
            <a
              href={`/CaseFlowExplorer?caseId=${encodeURIComponent(caseId)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[11px] font-black text-slate-600 transition hover:bg-slate-50"
            >
              Full trace in Case Flow Explorer
            </a>
          </div>
        </div>
      )}
    </Shell>
  )
}

export function TraceModal({ caseId, onClose }: { caseId: string; onClose: () => void }) {
  const { data, loading, error } = useCaseDetail(caseId)
  const tests = data?.tests ?? []
  const receipts = data?.receipts ?? []
  const reported = tests.filter((t) => String(t.CancelTast ?? '') !== '1' && String(t.CancelTast ?? '') !== '2').length
  const pending = tests.filter((t) => String(t.CancelTast ?? '') === '2').length
  const cancelled = tests.filter((t) => String(t.CancelTast ?? '') === '1').length
  const collected = receipts.reduce((s, r) => s + (Number(r.Amount) || 0), 0)

  const steps = data
    ? [
        {
          title: 'Registered',
          detail: `${fmtDate(data.CaseDate)} · ${str(data.PatientName)} (${str(data.CaseNo)})`,
          done: true,
        },
        {
          title: `Tests · ${tests.length}`,
          detail:
            tests.length === 0
              ? 'No test lines'
              : `${reported} reported · ${pending} pending · ${cancelled} cancelled`,
          done: tests.length > 0,
        },
        {
          title: `Collected · ₹${money(collected)}`,
          detail:
            receipts.length === 0
              ? 'No receipts yet'
              : `${receipts.length} receipt${receipts.length === 1 ? '' : 's'} on file`,
          done: receipts.length > 0,
        },
        {
          title: `Balance · ₹${money(data.Balance)}`,
          detail: Number(data.Balance ?? 0) > 0 ? 'Due outstanding' : 'Settled',
          done: Number(data.Balance ?? 0) <= 0,
        },
      ]
    : []

  return (
    <Shell title={`Trace Flow · ${caseId}`} subtitle="The case's journey through the system" onClose={onClose} wide>
      {loading ? (
        <p className="flex items-center justify-center gap-2 py-10 text-[12px] font-semibold text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Tracing case…
        </p>
      ) : error || !data ? (
        <p className="py-10 text-center text-[12px] font-bold text-red-600">{error || 'Case not found'}</p>
      ) : (
        <div className="flex flex-col gap-4">
          <ol className="relative space-y-4 border-l-2 border-slate-200 pl-5">
            {steps.map((s, i) => (
              <li key={i} className="relative">
                <span
                  className={`absolute top-0.5 -left-[27px] flex h-4 w-4 items-center justify-center rounded-full ${
                    s.done ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                >
                  <Waypoints className="h-2.5 w-2.5 text-white" />
                </span>
                <div className="text-[12.5px] font-black text-slate-800">{s.title}</div>
                <div className="text-[11px] font-semibold text-slate-400">{s.detail}</div>
              </li>
            ))}
          </ol>

          <div>
            <h3 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-black tracking-wider text-slate-400 uppercase">
              <FlaskConical className="h-3.5 w-3.5" /> Test lines ({tests.length})
            </h3>
            {tests.length === 0 ? (
              <p className="text-[12px] font-semibold text-slate-400">No test lines.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-100">
                <table className="w-full border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-slate-50 text-left text-[10px] font-black tracking-wider text-slate-400 uppercase">
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Test</th>
                      <th className="px-3 py-2 text-right">Rate</th>
                      <th className="px-3 py-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tests.map((t, i) => {
                      const c = String(t.CancelTast ?? '').trim()
                      return (
                        <tr key={i} className="border-t border-slate-100">
                          <td className="px-3 py-1.5 text-slate-400 tabular-nums">{i + 1}</td>
                          <td className="px-3 py-1.5 font-bold text-slate-700">{str(t.TestName ?? t.TestId)}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">₹{money(t.Rate)}</td>
                          <td className="px-3 py-1.5 text-center">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-black ${
                                c === '1'
                                  ? 'bg-red-50 text-red-700'
                                  : c === '2'
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {c === '1' ? 'Cancelled' : c === '2' ? 'Pending' : 'Reported'}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h3 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-black tracking-wider text-slate-400 uppercase">
              <ReceiptText className="h-3.5 w-3.5" /> Money receipts ({receipts.length})
            </h3>
            {receipts.length === 0 ? (
              <p className="text-[12px] font-semibold text-slate-400">No receipts yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-100">
                <table className="w-full border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-slate-50 text-left text-[10px] font-black tracking-wider text-slate-400 uppercase">
                      <th className="px-3 py-2">Receipt</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="px-3 py-2 text-right">Discount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {receipts.map((r, i) => (
                      <tr key={i} className="border-t border-slate-100">
                        <td className="px-3 py-1.5 font-bold text-slate-700">{str(r.ReceiptNo ?? r.ReceiptId)}</td>
                        <td className="px-3 py-1.5 text-slate-500">{fmtDate(r.ReceiptDate)}</td>
                        <td className="px-3 py-1.5 text-right font-bold text-emerald-700 tabular-nums">
                          ₹{money(r.Amount)}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums">₹{money(r.DiscAmt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="border-t border-slate-100 pt-3">
            <a
              href={`/CaseFlowExplorer?caseId=${encodeURIComponent(caseId)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[11px] font-black text-slate-600 transition hover:bg-slate-50"
            >
              Open full trace in Case Flow Explorer
            </a>
          </div>
        </div>
      )}
    </Shell>
  )
}

export function FilesModal({ caseId, onClose }: { caseId: string; onClose: () => void }) {
  const [files, setFiles] = useState<{ name: string; link: string }[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    fetch(`/api/case-files/${encodeURIComponent(caseId)}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return
        if (!json.success) setError(json.error || json.message || 'Could not load files')
        setFiles(json.files ?? [])
      })
      .catch(() => {
        if (active) setError('Network error loading files')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [caseId])

  return (
    <Shell title={`Files for Case: ${caseId}`} subtitle="Documents from Google Drive" onClose={onClose}>
      {loading ? (
        <p className="flex items-center justify-center gap-2 py-10 text-[12px] font-semibold text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading files…
        </p>
      ) : error ? (
        <p className="py-10 text-center text-[12px] font-bold text-red-600">{error}</p>
      ) : files.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-slate-400">
          <Inbox className="h-8 w-8" />
          <p className="text-[12px] font-semibold">No files found for this case</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {files.map((f, i) => (
            <li key={i} className="rounded-xl border border-slate-200 p-3">
              <p className="flex items-start gap-2 truncate text-[12px] font-bold text-slate-700" title={f.name}>
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span className="truncate">{f.name}</span>
              </p>
              <a
                href={f.link}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 block rounded-lg bg-sky-700 px-3 py-1.5 text-center text-[11px] font-black text-white transition hover:bg-sky-800"
              >
                View
              </a>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  )
}

/* ─────────────────────────── Case version history ─────────────────────────── */

export type HistoryRow = {
  id: number
  username?: string | null
  action?: string | null
  details?: string | null
  reason?: string | null
  ipAddress?: string | null
  createdAt?: string | null
  fieldChanges?: string | null
  patientId?: string | null
}

type FieldChange = {
  field?: string
  oldVal?: string
  newVal?: string
  diff?: string
  isNumeric?: boolean
  isFinancial?: boolean
  isReduction?: boolean
  isIncrease?: boolean
}

type ParsedChanges = {
  changedFields: FieldChange[]
  isTheftRisk?: boolean
  isVarianceAlert?: boolean
  summary?: Record<string, number>
}

/**
 * `fieldChanges` is stored as a JSON string written by the Case Entry audit
 * hook. Malformed or absent payloads must not break the timeline, so parsing is
 * total: anything unreadable simply yields no diff table and the row still
 * shows its human `details` line.
 */
function parseChanges(raw: string | null | undefined): ParsedChanges | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as ParsedChanges
    if (!parsed || typeof parsed !== 'object') return null
    return {
      ...parsed,
      changedFields: Array.isArray(parsed.changedFields) ? parsed.changedFields : [],
    }
  } catch {
    return null
  }
}

/** `case_edit_financial_alert` -> `Case Edit Financial Alert`. */
function actionLabel(action: string | null | undefined): string {
  return (action ?? 'activity')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function actionTone(action: string | null | undefined): string {
  const a = (action ?? '').toLowerCase()
  if (a.includes('financial') || a.includes('theft')) return 'bg-amber-100 text-amber-800'
  if (a.includes('unlock')) return 'bg-violet-100 text-violet-800'
  if (a.includes('delete')) return 'bg-red-100 text-red-700'
  if (a.includes('create')) return 'bg-emerald-100 text-emerald-700'
  if (a.includes('edit') || a.includes('update')) return 'bg-sky-100 text-sky-800'
  return 'bg-slate-100 text-slate-600'
}

function changeTone(c: FieldChange): string {
  if (c.isFinancial && (c.isIncrease || c.isReduction)) {
    return c.isIncrease ? 'text-red-600' : 'text-amber-600'
  }
  return 'text-slate-500'
}

export function VersionHistoryModal({
  refs,
  title,
  subject,
  emptyHint,
  keep,
  onClose,
}: {
  /** Activity-log `patientId` values that identify this record. */
  refs: string[]
  title: string
  /** Shown after the title, e.g. "Case 004864/26-27". */
  subject: string
  emptyHint: string
  /**
   * Optional client-side narrowing. Receipt rows are keyed inconsistently in the
   * audit trail (`receipt_edit` stores the case id while `edit_receipt_unlock`
   * stores the receipt no), so a receipt timeline matches on several refs and
   * then drops anything that is not about this receipt.
   */
  keep?: (row: HistoryRow) => boolean
  onClose: () => void
}) {
  const [rows, setRows] = useState<HistoryRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState<number | null>(null)

  const refKey = refs.join('|')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const qs = new URLSearchParams({ limit: '200' })
    for (const r of refs) if (r) qs.append('ref', r)
    fetch(`/api/activity-log?${qs.toString()}`)
      .then(async (res) => {
        const json = await res.json().catch(() => null)
        if (!active) return
        if (!res.ok || !json?.success) {
          setError(
            res.status === 403
              ? 'Your account cannot read the audit trail. Ask an administrator for Activity Log access.'
              : json?.message || `Could not load history (HTTP ${res.status})`
          )
          return
        }
        const all = (json.data ?? []) as HistoryRow[]
        setRows(keep ? all.filter(keep) : all)
        setTotal(Number(json.total ?? 0))
      })
      .catch(() => {
        if (active) setError('Network error loading history')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
    // `keep` is a render-scope predicate; the ref key is what actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refKey])

  const edits = rows.filter((r) => (r.action ?? '').toLowerCase().includes('edit')).length
  const unlocks = rows.filter((r) => (r.action ?? '').toLowerCase().includes('unlock')).length
  const alerts = rows.filter((r) =>
    (r.action ?? '').toLowerCase().includes('financial')
  ).length

  return (
    <Shell
      title={title}
      subtitle={`${subject} · ${rows.length} recorded event${rows.length === 1 ? '' : 's'}`}
      onClose={onClose}
      wide
    >
      {loading ? (
        <p className="flex items-center justify-center gap-2 py-10 text-[12px] font-semibold text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading audit trail…
        </p>
      ) : error ? (
        <p className="py-10 text-center text-[12px] font-bold text-red-600">{error}</p>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-slate-400">
          <History className="h-8 w-8" />
          <p className="text-[12px] font-semibold">No audit events recorded yet</p>
          <p className="text-[11px]">{emptyHint}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Events', String(rows.length)],
              ['Edits', String(edits)],
              ['Unlocks', String(unlocks)],
              ['Financial alerts', String(alerts)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-slate-50 px-3 py-2">
                <div className="text-[9px] font-black tracking-wider text-slate-400 uppercase">
                  {label}
                </div>
                <div className="text-[15px] font-black text-slate-800 tabular-nums">{value}</div>
              </div>
            ))}
          </div>

          <ol className="relative space-y-3 border-l-2 border-slate-200 pl-5">
            {rows.map((row) => {
              const parsed = parseChanges(row.fieldChanges)
              const changes = parsed?.changedFields ?? []
              const open = openId === row.id
              return (
                <li key={row.id} className="relative">
                  <span className="absolute top-3 -left-[27px] flex h-4 w-4 items-center justify-center rounded-full bg-slate-300">
                    <History className="h-2.5 w-2.5 text-white" />
                  </span>
                  <div className="rounded-xl border border-slate-200 px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide ${actionTone(row.action)}`}
                      >
                        {actionLabel(row.action)}
                      </span>
                      {(parsed?.isTheftRisk || parsed?.isVarianceAlert) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[9.5px] font-black text-red-700">
                          <ShieldAlert className="h-3 w-3" />
                          {parsed?.isTheftRisk ? 'Theft risk' : 'Variance'}
                        </span>
                      )}
                      <span className="ml-auto text-[10.5px] font-bold text-slate-400 whitespace-nowrap">
                        {fmtDateTime(row.createdAt)}
                      </span>
                    </div>

                    <p className="mt-1.5 text-[12px] font-semibold text-slate-700">
                      {row.details ?? 'No description'}
                    </p>

                    {row.reason?.trim() ? (
                      <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800">
                        Reason: {row.reason.trim()}
                      </p>
                    ) : null}

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] font-bold text-slate-400">
                      <span>By {row.username ?? '—'}</span>
                      {row.ipAddress ? <span className="font-mono">{row.ipAddress}</span> : null}
                      {changes.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setOpenId(open ? null : row.id)}
                          className="text-sky-700 underline underline-offset-2 hover:text-sky-500"
                        >
                          {open ? 'Hide' : 'Show'} {changes.length} field change
                          {changes.length === 1 ? '' : 's'}
                        </button>
                      )}
                    </div>

                    {open && changes.length > 0 && (
                      <div className="mt-2 overflow-x-auto rounded-lg border border-slate-100">
                        <table className="w-full border-collapse text-[11px]">
                          <thead>
                            <tr className="bg-slate-50 text-left text-[9px] font-black tracking-wider text-slate-400 uppercase">
                              <th className="px-2 py-1.5">Field</th>
                              <th className="px-2 py-1.5">Old value</th>
                              <th className="px-2 py-1.5">New value</th>
                              <th className="px-2 py-1.5 text-right">Δ</th>
                            </tr>
                          </thead>
                          <tbody>
                            {changes.map((c, i) => (
                              <tr key={`${row.id}-${c.field ?? i}`} className="border-t border-slate-100">
                                <td className="px-2 py-1.5 font-bold text-slate-600">
                                  {c.field ?? '—'}
                                  {c.isFinancial ? (
                                    <span className="ml-1 rounded bg-amber-100 px-1 py-px text-[8.5px] font-black text-amber-700">
                                      ₹
                                    </span>
                                  ) : null}
                                </td>
                                <td className="px-2 py-1.5 text-slate-500">{c.oldVal ?? '—'}</td>
                                <td className="px-2 py-1.5 font-bold text-slate-800">{c.newVal ?? '—'}</td>
                                <td className={`px-2 py-1.5 text-right font-bold tabular-nums ${changeTone(c)}`}>
                                  {c.diff && c.diff !== '0' ? c.diff : ''}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>

          {total > rows.length && !keep ? (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-center text-[11px] font-bold text-slate-500">
              Showing the latest {rows.length} of {total} events.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <p className="text-[10.5px] font-semibold text-slate-400">
              Every unlock, edit and override is written to the activity log and cannot be altered.
            </p>
            <a
              href="/activity-log"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[11px] font-black text-slate-600 transition hover:bg-slate-50"
            >
              Open full Activity Log
            </a>
          </div>
        </div>
      )}
    </Shell>
  )
}

/** Case List wrapper over the shared audit timeline. */
export function CaseHistoryModal({ caseId, onClose }: { caseId: string; onClose: () => void }) {
  return (
    <VersionHistoryModal
      refs={[caseId]}
      title="Case Version History & Audit Trail"
      subject={`Case ${caseId}`}
      emptyHint="Unlocks, edits and financial alerts appear here as they happen."
      onClose={onClose}
    />
  )
}
