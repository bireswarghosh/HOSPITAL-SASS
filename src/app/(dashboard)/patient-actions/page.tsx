'use client'

/**
 * Ported from legacy `pages/Emr dummy/PatientActions.jsx`
 * (route `/patient-actions`, sidebar "Daily Manager Activity").
 *
 * Legacy shape kept: From/To date filters + PDF report button, patient
 * search + Add Patient, table (checkbox, Action view/edit/delete, SLNo,
 * Patient Name, Age, Phone, Bed No badge, truncated Case Details, Date),
 * pager, and the right drawer with admission autocomplete prefilling the
 * form (name, age, address, phone, bed, admission-no remarks).
 *
 * Legacy differences worth naming:
 *
 * 1. Data comes from the tenant-gated `/api/patient-actions*` endpoints
 *    instead of the unscoped legacy endpoints; search is debounced
 *    server-side rather than refetching per keystroke.
 * 2. The PDF is generated in-browser with the shared jsPDF + autotable
 *    stack from the `/api/patient-actions/report` rows.
 * 3. Admission lookup uses `/api/admissions?search=` (which selects Add1
 *    only, so the prefilled address is the first address line).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  FileDown,
  Plus,
  Search,
  X,
} from 'lucide-react'
import { generatePatientActionsPDF } from '@/components/patient-actions/patient-actions-pdf'
import { swalConfirm, swalError } from '@/lib/swal'

type ActionRow = {
  admin_action_no: number
  patient_name: string
  age: number | null
  address: string | null
  phone: string | null
  case_details: string | null
  bed_number: string | null
  remarks: string | null
  created_at: string | null
}

type AdmissionHit = {
  AdmitionNo?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  Age?: number | string | null
  Add1?: string | null
  Bed?: string | null
}

type FormState = {
  patient_name: string
  age: string
  address: string
  phone: string
  case_details: string
  bed_number: string
  remarks: string
}

const EMPTY_FORM: FormState = {
  patient_name: '',
  age: '',
  address: '',
  phone: '',
  case_details: '',
  bed_number: '',
  remarks: '',
}

type ModalKind = 'add' | 'edit' | 'view'

const PAGE_SIZE = 20

function fmtDate(value: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10)
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function PatientActionsPage() {
  const [rows, setRows] = useState<ActionRow[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [loading, setLoading] = useState(true)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Drawer
  const [modalOpen, setModalOpen] = useState(false)
  const [modalKind, setModalKind] = useState<ModalKind>('add')
  const [selected, setSelected] = useState<ActionRow | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Admission autocomplete
  const [admitQuery, setAdmitQuery] = useState('')
  const [admitHits, setAdmitHits] = useState<AdmissionHit[]>([])
  const [admitOpen, setAdmitOpen] = useState(false)
  const [admitLoading, setAdmitLoading] = useState(false)
  const admitBoxRef = useRef<HTMLDivElement | null>(null)

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) })
      if (searchInput.trim()) params.set('search', searchInput.trim())
      if (fromDate) params.set('fromDate', fromDate)
      if (toDate) params.set('toDate', toDate)
      const r = await fetch(`/api/patient-actions?${params}`, { signal }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to fetch patient records')
      setRows(r.data ?? [])
      setTotal(r.pagination?.total ?? 0)
      setTotalPages(Math.max(1, r.pagination?.totalPages ?? 1))
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [page, searchInput, fromDate, toDate])

  // Search keystrokes reset to page 1 (debounced); the loader below refetches.
  useEffect(() => {
    const t = setTimeout(() => setPage(1), 350)
    return () => clearTimeout(t)
  }, [searchInput])

  useEffect(() => {
    const ctrl = new AbortController()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(ctrl.signal)
    return () => ctrl.abort()
  }, [load])

  // Close the admission dropdown on outside click.
  useEffect(() => {
    if (!admitOpen) return
    const h = (e: MouseEvent) => {
      if (admitBoxRef.current && !admitBoxRef.current.contains(e.target as Node)) setAdmitOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [admitOpen])

  const searchAdmissions = useCallback(async (query: string) => {
    if (!query || query.trim().length < 2) {
      setAdmitHits([])
      setAdmitOpen(false)
      return
    }
    setAdmitLoading(true)
    try {
      const r = await fetch(`/api/admissions?search=${encodeURIComponent(query.trim())}&limit=8`).then((x) =>
        x.json()
      )
      const hits: AdmissionHit[] = r.success ? (r.data ?? []) : []
      setAdmitHits(hits)
      setAdmitOpen(true)
    } catch {
      setAdmitHits([])
      setAdmitOpen(false)
    } finally {
      setAdmitLoading(false)
    }
  }, [])

  useEffect(() => {
    if (modalKind === 'view' || !modalOpen) return
    const t = setTimeout(() => void searchAdmissions(admitQuery), 350)
    return () => clearTimeout(t)
  }, [admitQuery, modalKind, modalOpen, searchAdmissions])

  const pickAdmission = (a: AdmissionHit) => {
    setForm({
      patient_name: a.PatientName || '',
      age: a.Age === null || a.Age === undefined ? '' : String(a.Age),
      address: a.Add1 || '',
      phone: a.PhoneNo || '',
      case_details: '',
      bed_number: typeof a.Bed === 'string' ? a.Bed : '',
      remarks: `Admission No: ${a.AdmitionNo || ''}`,
    })
    setAdmitQuery(a.PatientName || '')
    setAdmitOpen(false)
  }

  const openModal = (kind: ModalKind, row?: ActionRow) => {
    setModalKind(kind)
    setSelected(row ?? null)
    setFormError(null)
    if (row) {
      setForm({
        patient_name: row.patient_name || '',
        age: row.age === null || row.age === undefined ? '' : String(row.age),
        address: row.address || '',
        phone: row.phone || '',
        case_details: row.case_details || '',
        bed_number: row.bed_number || '',
        remarks: row.remarks || '',
      })
      setAdmitQuery(row.patient_name || '')
    } else {
      setForm(EMPTY_FORM)
      setAdmitQuery('')
    }
    setAdmitHits([])
    setAdmitOpen(false)
    setModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      const payload = {
        patient_name: form.patient_name.trim(),
        age: form.age === '' ? null : Number(form.age),
        address: form.address.trim(),
        phone: form.phone.trim(),
        case_details: form.case_details.trim(),
        bed_number: form.bed_number.trim() || null,
        remarks: form.remarks.trim() || null,
      }
      const url =
        modalKind === 'edit' && selected
          ? `/api/patient-actions/${selected.admin_action_no}`
          : '/api/patient-actions'
      const r = await fetch(url, {
        method: modalKind === 'edit' ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to save patient record')
      setModalOpen(false)
      await load()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save patient record')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (row: ActionRow) => {
    if (!(await swalConfirm('Are you sure you want to delete this patient record?'))) return
    try {
      const r = await fetch(`/api/patient-actions/${row.admin_action_no}`, { method: 'DELETE' }).then((x) =>
        x.json()
      )
      if (!r.success) throw new Error(r.message || 'Failed to delete patient record')
      if (rows.length === 1 && page > 1) setPage((p) => p - 1)
      else await load()
    } catch (e) {
      swalError(e instanceof Error ? e.message : 'Failed to delete patient record')
    }
  }

  const handlePdf = async () => {
    setPdfBusy(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (fromDate) params.set('date_from', fromDate)
      if (toDate) params.set('date_to', toDate)
      const r = await fetch(`/api/patient-actions/report?${params}`).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to load report')
      const doc = generatePatientActionsPDF(r.data ?? [], fromDate || 'All', toDate || 'All')
      doc.save(`Patient_Actions_Report_${new Date().toISOString().split('T')[0]}.pdf`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to generate PDF report')
    } finally {
      setPdfBusy(false)
    }
  }

  const readOnly = modalKind === 'view'

  return (
    <div className="space-y-5">
      {error && (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg p-1 hover:bg-red-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-rose-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-orange-600/40" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-rose-400/60 to-transparent" />
        </div>
        <div className="relative space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 via-red-500 to-orange-400 shadow-lg shadow-rose-500/40">
              <Activity className="h-7 w-7" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-black uppercase tracking-[0.28em] text-rose-300">Marketing</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">
                Patient Actions{' '}
                <span className="bg-gradient-to-r from-rose-300 via-red-300 to-orange-300 bg-clip-text text-transparent">
                  Management
                </span>
              </h1>
              <p className="mt-1 text-[13px] text-slate-300">
                {loading ? 'Loading…' : `${total} record(s) · Page ${page} of ${totalPages}`}
              </p>
            </div>
            <button
              onClick={handlePdf}
              disabled={loading || pdfBusy}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-5 py-2.5 text-[13px] font-black text-white shadow-lg shadow-emerald-500/30 hover:brightness-110 disabled:opacity-40"
            >
              <FileDown className="h-4 w-4" /> {pdfBusy ? 'Preparing…' : 'PDF'}
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-300">
              From:
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-2 text-[13px] text-white outline-none backdrop-blur [color-scheme:dark] focus:border-rose-400"
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-300">
              To:
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-2 text-[13px] text-white outline-none backdrop-blur [color-scheme:dark] focus:border-rose-400"
              />
            </label>
            <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search Patient Name, Case Details, Bed No..."
                className="w-full rounded-2xl border border-white/10 bg-white/[0.06] py-2.5 pl-10 pr-3 text-[13px] font-medium text-white shadow-sm outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/20"
              />
            </div>
            <button
              onClick={() => openModal('add')}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-500 px-5 py-2.5 text-[13px] font-black text-white shadow-lg shadow-sky-500/30 hover:brightness-110"
            >
              <Plus className="h-4 w-4" /> Add Patient
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] uppercase tracking-[0.14em] text-slate-400">
                <th className="w-10 px-4 py-3.5"><input type="checkbox" disabled className="h-4 w-4 rounded border-slate-300" /></th>
                <th className="px-4 py-3.5 font-black">Action</th>
                <th className="px-4 py-3.5 font-black">SLNo.</th>
                <th className="px-4 py-3.5 font-black">Patient Name</th>
                <th className="px-4 py-3.5 font-black">Age</th>
                <th className="px-4 py-3.5 font-black">Phone</th>
                <th className="px-4 py-3.5 font-black">Bed No.</th>
                <th className="px-4 py-3.5 font-black">Case Details</th>
                <th className="px-4 py-3.5 font-black">Date</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} className="px-5 py-4"><div className="h-4 animate-pulse rounded bg-slate-100" /></td></tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-14 text-center">
                    <Activity className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-bold text-slate-600">No patient records found</p>
                    <p className="mt-0.5 text-xs text-slate-400">Add the first one to get started.</p>
                  </td>
                </tr>
              ) : (
                rows.map((p, i) => (
                  <tr key={p.admin_action_no} className="border-b border-slate-50 transition-colors last:border-0 hover:bg-rose-50/40">
                    <td className="px-4 py-3"><input type="checkbox" className="h-4 w-4 cursor-pointer rounded border-slate-300" /></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button onClick={() => openModal('view', p)} title="View" className="rounded-lg border border-blue-200 px-2 py-1 text-xs font-bold text-blue-600 hover:bg-blue-50">
                          View
                        </button>
                        <button onClick={() => openModal('edit', p)} title="Edit" className="rounded-lg border border-blue-200 px-2 py-1 text-xs font-bold text-blue-600 hover:bg-blue-50">
                          Edit
                        </button>
                        <button onClick={() => void handleDelete(p)} title="Delete" className="rounded-lg border border-red-200 px-2 py-1 text-xs font-bold text-red-600 hover:bg-red-50">
                          Delete
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-500">{(page - 1) * PAGE_SIZE + i + 1}</td>
                    <td className="max-w-[180px] truncate px-4 py-3 font-bold text-slate-900">{p.patient_name}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-600">{p.age ?? '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[13px] text-slate-600">{p.phone || '—'}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-black text-sky-700">{p.bed_number || 'N/A'}</span>
                    </td>
                    <td className="max-w-[200px] truncate px-4 py-3 text-slate-600" title={p.case_details || ''}>{p.case_details || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{fmtDate(p.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-sm">
          <span className="text-slate-500">
            Page <span className="font-bold text-slate-700">{page}</span> of{' '}
            <span className="font-bold text-slate-700">{totalPages}</span> · {total} record(s)
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((v) => Math.max(1, v - 1))}
              disabled={page <= 1 || loading}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ← Previous
            </button>
            <button
              onClick={() => setPage((v) => Math.min(totalPages, v + 1))}
              disabled={page >= totalPages || loading}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next →
            </button>
          </div>
        </div>
      </div>

      {/* Drawer */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <div className="relative flex h-full w-full max-w-[500px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">
                {modalKind === 'add' ? 'Add New Patient' : modalKind === 'edit' ? 'Edit Patient' : 'View Patient'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="rounded-lg p-1 text-white/70 hover:bg-white/10">✕</button>
            </div>
            <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-4 overflow-auto p-6">
                {formError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{formError}</div>
                )}
                {!readOnly && (
                  <div ref={admitBoxRef} className="relative">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Search Patient from Admission
                    </span>
                    <div className="mt-1 flex gap-2">
                      <input
                        value={admitQuery}
                        onChange={(e) => setAdmitQuery(e.target.value)}
                        placeholder="Type Admission No or Patient Name..."
                        autoComplete="off"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                      />
                      <button
                        type="button"
                        onClick={() => void searchAdmissions(admitQuery)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700"
                      >
                        <Search className="h-3.5 w-3.5" /> Search
                      </button>
                    </div>
                    {admitOpen && (
                      <div className="absolute left-0 right-0 z-10 mt-1 max-h-[200px] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                        {admitLoading ? (
                          <p className="px-4 py-3 text-center text-sm text-slate-500">Searching…</p>
                        ) : admitHits.length > 0 ? (
                          admitHits.map((a, idx) => (
                            <button
                              key={`${a.AdmitionNo}-${idx}`}
                              type="button"
                              onClick={() => pickAdmission(a)}
                              className="block w-full px-4 py-2.5 text-left hover:bg-slate-50"
                            >
                              <span className="block text-sm font-bold text-slate-800">{a.PatientName}</span>
                              <span className="block text-xs text-slate-500">
                                {a.AdmitionNo} | Age: {a.Age ?? '—'} | Phone: {a.PhoneNo || '—'}
                              </span>
                            </button>
                          ))
                        ) : admitQuery.trim().length >= 2 ? (
                          <p className="px-4 py-3 text-center text-sm text-slate-500">No patients found</p>
                        ) : null}
                      </div>
                    )}
                  </div>
                )}
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Patient Name <span className="text-red-500">*</span>
                  </span>
                  <input
                    value={form.patient_name}
                    disabled={readOnly}
                    onChange={(e) => setForm((f) => ({ ...f, patient_name: e.target.value }))}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-50"
                  />
                </label>
                <div className="grid grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Age <span className="text-red-500">*</span>
                    </span>
                    <input
                      type="number"
                      min="0"
                      max="150"
                      value={form.age}
                      disabled={readOnly}
                      onChange={(e) => setForm((f) => ({ ...f, age: e.target.value }))}
                      required
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-50"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Phone <span className="text-red-500">*</span>
                    </span>
                    <input
                      type="tel"
                      value={form.phone}
                      disabled={readOnly}
                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                      required
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-50"
                    />
                  </label>
                </div>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Bed Number</span>
                  <input
                    value={form.bed_number}
                    disabled={readOnly}
                    onChange={(e) => setForm((f) => ({ ...f, bed_number: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-50"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Address <span className="text-red-500">*</span>
                  </span>
                  <textarea
                    rows={3}
                    value={form.address}
                    disabled={readOnly}
                    onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-50"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Case Details <span className="text-red-500">*</span>
                  </span>
                  <textarea
                    rows={4}
                    value={form.case_details}
                    disabled={readOnly}
                    onChange={(e) => setForm((f) => ({ ...f, case_details: e.target.value }))}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-50"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Remarks</span>
                  <textarea
                    rows={3}
                    value={form.remarks}
                    disabled={readOnly}
                    onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-50"
                  />
                </label>
              </div>
              <div className="flex gap-3 border-t border-slate-200 p-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold hover:bg-slate-50"
                >
                  {readOnly ? 'Close' : 'Cancel'}
                </button>
                {!readOnly && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {saving ? 'Saving…' : modalKind === 'edit' ? 'Update Patient' : 'Add Patient'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
