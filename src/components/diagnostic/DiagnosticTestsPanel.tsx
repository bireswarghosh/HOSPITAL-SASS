'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react'

type DiagnosticTest = {
  TestId: number
  Test: string | null
  TestCode: string | null
  Rate: number | null
  Method: string | null
  DeliveryAfter: number | null
  Introduction: string | null
  Active: number | null
}

function parseCsvRows(text: string): Array<Record<string, string>> {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length < 2) return []

  const splitLine = (line: string) => {
    const out: string[] = []
    let cur = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = !inQuotes
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim())
        cur = ''
      } else {
        cur += ch
      }
    }
    out.push(cur.trim())
    return out
  }

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, ''))
  return lines.slice(1).map((line) => {
    const cols = splitLine(line)
    const obj: Record<string, string> = {}
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? ''
    })
    return obj
  })
}

export default function DiagnosticTestsPanel() {
  const [tests, setTests] = useState<DiagnosticTest[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editItem, setEditItem] = useState<DiagnosticTest | null>(null)
  const [saving, setSaving] = useState(false)
  const [importing, setImporting] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const [form, setForm] = useState({
    Test: '',
    TestCode: '',
    Rate: '',
    Method: '',
    DeliveryAfter: '1',
    Introduction: '',
    Active: true,
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''
      const r = await fetch(`/api/v1/diagnostic-tests${q}`, { cache: 'no-store' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to load tests')
      setTests((r.tests ?? []) as DiagnosticTest[])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load diagnostic tests')
    } finally {
      setLoading(false)
    }
  }, [search])

  useEffect(() => {
    void load()
  }, [load])

  const openAdd = () => {
    setEditItem(null)
    setForm({ Test: '', TestCode: '', Rate: '', Method: '', DeliveryAfter: '1', Introduction: '', Active: true })
    setModalOpen(true)
  }

  const openEdit = (t: DiagnosticTest) => {
    setEditItem(t)
    setForm({
      Test: t.Test ?? '',
      TestCode: t.TestCode ?? '',
      Rate: t.Rate != null ? String(t.Rate) : '',
      Method: t.Method ?? '',
      DeliveryAfter: t.DeliveryAfter != null ? String(t.DeliveryAfter) : '1',
      Introduction: t.Introduction ?? '',
      Active: t.Active !== 0,
    })
    setModalOpen(true)
  }

  const saveTest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.Test.trim() || saving) return
    setSaving(true)
    setError(null)
    try {
      const url = editItem ? `/api/v1/diagnostic-tests/${editItem.TestId}` : '/api/v1/diagnostic-tests'
      const r = await fetch(url, {
        method: editItem ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          Test: form.Test.trim(),
          TestCode: form.TestCode.trim() || null,
          Rate: Number(form.Rate || 0),
          Method: form.Method.trim() || null,
          DeliveryAfter: Number(form.DeliveryAfter || 1),
          Introduction: form.Introduction.trim() || null,
          Active: form.Active ? 1 : 0,
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Save failed')
      setNotice(editItem ? 'Diagnostic test updated' : 'Diagnostic test added')
      setModalOpen(false)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save test')
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (t: DiagnosticTest) => {
    try {
      const next = t.Active === 0 ? 1 : 0
      const r = await fetch(`/api/v1/diagnostic-tests/${t.TestId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ Active: next }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Toggle failed')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update status')
    }
  }

  const deleteTest = async (t: DiagnosticTest) => {
    try {
      const r = await fetch(`/api/v1/diagnostic-tests/${t.TestId}`, { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Delete failed')
      setNotice(`Deleted "${t.Test}"`)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete test')
    }
  }

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImporting(true)
    setError(null)
    setNotice(null)
    try {
      const text = await file.text()
      const parsed = parseCsvRows(text)
      const items = parsed
        .map((row) => ({
          Test: row.testname || row.test || row.name || '',
          TestCode: row.testcode || row.code || '',
          Rate: Number(row.rate || row.price || 0),
          Method: row.method || '',
          DeliveryAfter: Number(row.deliveryafter || row.deliverydays || 1),
          Introduction: row.description || row.introduction || '',
        }))
        .filter((x) => x.Test.trim())
      if (items.length === 0) throw new Error('No valid test rows found in CSV')

      const r = await fetch('/api/v1/diagnostic-tests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'CSV import failed')
      setNotice(`Imported ${r.count ?? items.length} diagnostic tests for your hospital`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV import failed')
    } finally {
      setImporting(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      {error ? (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700">
          {error}
          <button type="button" onClick={() => setError(null)}>✕</button>
        </div>
      ) : null}
      {notice ? (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-700">
          {notice}
          <button type="button" onClick={() => setNotice(null)}>✕</button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-black text-slate-900">App Diagnostic Tests &amp; Rate Master</h2>
          <p className="text-[11px] text-slate-500">Hospital-scoped tests &amp; rates visible to your patients in the User App.</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tests or code…"
              className="h-8 w-44 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2 text-[11px] font-semibold outline-none focus:border-violet-400 focus:bg-white"
            />
          </div>
          <a
            href="/api/v1/diagnostic-tests?template=csv"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[10.5px] font-bold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-sky-600" /> Example CSV
          </a>
          <a
            href="/api/v1/diagnostic-tests?format=csv"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[10.5px] font-bold text-emerald-700 hover:bg-emerald-100"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
          <label className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-[10.5px] font-bold text-indigo-700 hover:bg-indigo-100">
            <Upload className="h-3.5 w-3.5" /> {importing ? 'Importing…' : 'Bulk Import CSV'}
            <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="hidden" />
          </label>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-violet-600 px-3 text-[10.5px] font-black text-white hover:bg-violet-700"
          >
            <Plus className="h-3.5 w-3.5" /> Add Test
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[780px] border-collapse text-left">
          <thead>
            <tr className="bg-slate-50 text-[9.5px] font-black uppercase tracking-wider text-slate-500">
              <th className="px-3 py-2.5">Test Name</th>
              <th className="px-3 py-2.5">Code</th>
              <th className="px-3 py-2.5">Rate (₹)</th>
              <th className="px-3 py-2.5">Method</th>
              <th className="px-3 py-2.5">Report Days</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-3 py-10 text-center text-[11px] text-slate-400">Loading diagnostic tests…</td></tr>
            ) : tests.length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-10 text-center text-[11px] font-semibold text-slate-400">No diagnostic tests yet. Click &ldquo;Add Test&rdquo; or &ldquo;Bulk Import CSV&rdquo;.</td></tr>
            ) : tests.map((t) => (
              <tr key={t.TestId} className="border-t border-slate-100 text-[11px] font-semibold text-slate-700 hover:bg-slate-50/80">
                <td className="px-3 py-2.5">
                  <p className="font-black text-slate-800">{t.Test}</p>
                  {t.Introduction ? <p className="max-w-xs truncate text-[9.5px] text-slate-400">{t.Introduction}</p> : null}
                </td>
                <td className="px-3 py-2.5 font-mono text-[10px]">{t.TestCode || '—'}</td>
                <td className="px-3 py-2.5 font-black text-emerald-700">₹{Number(t.Rate ?? 0).toLocaleString('en-IN')}</td>
                <td className="px-3 py-2.5 text-[10.5px]">{t.Method || '—'}</td>
                <td className="px-3 py-2.5 text-[10.5px]">{t.DeliveryAfter ?? 1} day(s)</td>
                <td className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => void toggleActive(t)}
                    className={`rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${
                      t.Active !== 0
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-slate-100 text-slate-500'
                    }`}
                  >
                    {t.Active !== 0 ? 'Active' : 'Inactive'}
                  </button>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button type="button" onClick={() => openEdit(t)} className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100" title="Edit"><Pencil className="h-3 w-3" /></button>
                    <button type="button" onClick={() => void deleteTest(t)} className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100" title="Delete"><Trash2 className="h-3 w-3" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <form onSubmit={saveTest} className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-violet-700 to-indigo-600 px-4 py-3 text-white">
              <h3 className="text-[12.5px] font-black">{editItem ? 'Edit Diagnostic Test' : 'Add Diagnostic Test'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1 hover:bg-white/20"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid gap-3 p-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-[10px] font-black text-slate-600">Test Name *</span>
                <input required value={form.Test} onChange={(e) => setForm({ ...form, Test: e.target.value })} placeholder="e.g. Complete Blood Count (CBC)" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-violet-400 focus:bg-white" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-black text-slate-600">Test Code</span>
                <input value={form.TestCode} onChange={(e) => setForm({ ...form, TestCode: e.target.value })} placeholder="e.g. CBC01" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-violet-400 focus:bg-white" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-black text-slate-600">Rate (₹) *</span>
                <input required type="number" min="0" step="0.01" value={form.Rate} onChange={(e) => setForm({ ...form, Rate: e.target.value })} placeholder="350" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-violet-400 focus:bg-white" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-black text-slate-600">Method</span>
                <input value={form.Method} onChange={(e) => setForm({ ...form, Method: e.target.value })} placeholder="e.g. CLIA / HPLC" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-violet-400 focus:bg-white" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-black text-slate-600">Delivery After (Days)</span>
                <input type="number" min="0" value={form.DeliveryAfter} onChange={(e) => setForm({ ...form, DeliveryAfter: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold outline-none focus:border-violet-400 focus:bg-white" />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-[10px] font-black text-slate-600">Description</span>
                <textarea rows={2} value={form.Introduction} onChange={(e) => setForm({ ...form, Introduction: e.target.value })} placeholder="Test details for patients…" className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11.5px] font-semibold outline-none focus:border-violet-400 focus:bg-white" />
              </label>
              <label className="flex items-center gap-2 sm:col-span-2">
                <input type="checkbox" checked={form.Active} onChange={(e) => setForm({ ...form, Active: e.target.checked })} className="h-4 w-4 rounded accent-violet-600" />
                <span className="text-[11px] font-bold text-slate-700">Visible in User App</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-full border border-slate-300 bg-white px-4 py-1.5 text-[11px] font-bold text-slate-600">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-full bg-violet-600 px-4 py-1.5 text-[11px] font-black text-white hover:bg-violet-700 disabled:opacity-50">{saving ? 'Saving…' : 'Save Test'}</button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
