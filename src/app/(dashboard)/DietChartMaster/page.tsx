'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  ExternalLink,
  Eye,
  FileCode2,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  Unlink,
  Upload,
  Utensils,
  X,
} from 'lucide-react'

const GOOGLE_DOC_BASE = 'https://docs.google.com/document/d/'

const MARGIN_MODES = [
  { value: 'standard', label: 'Standard A4 Header (Fits 2 Pages)' },
  { value: 'letterhead', label: 'Pre-printed Hospital Letterhead Pad Margin' },
] as const

type TemplateItem = {
  id: number
  title: string
  file_name: string | null
  google_doc_id: string | null
  html_content: string | null
  is_default: number
  top_margin_mode: 'standard' | 'letterhead'
  updated_at?: string
}

type DietMasterItem = {
  DietChartId: number
  DietChart: string
  Description: string
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    return map[ch] ?? ch
  })
}

function writeSplash(docTab: Window | null, title: string) {
  if (!docTab || docTab.closed) return
  docTab.document.open()
  docTab.document.write(
    `<!DOCTYPE html><html><head><title>Preparing Google Doc...</title></head><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#1e293b;"><div style="text-align:center;"><div style="width:38px;height:38px;border:4px solid #e2e8f0;border-top-color:#0ea5e9;border-radius:50%;animation:spin .8s linear infinite;margin:0 auto 14px;"></div><div style="font-weight:600;font-size:15px;">Preparing Google Doc for ${escapeHtml(title)}...</div><div style="font-size:12px;color:#64748b;margin-top:4px;">Redirecting automatically in a moment</div></div><style>@keyframes spin{to{transform:rotate(360deg)}}</style></body></html>`
  )
  docTab.document.close()
}

export default function DietChartMasterPage() {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [templates, setTemplates] = useState<TemplateItem[]>([])
  const [loading, setLoading] = useState(true)
  const [googleConnected, setGoogleConnected] = useState(false)

  const [showCreate, setShowCreate] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    title: '',
    marginMode: 'standard' as 'standard' | 'letterhead',
    isDefault: false,
  })

  const [busyId, setBusyId] = useState<number | null>(null)
  const [uploadTargetId, setUploadTargetId] = useState<number | null>(null)
  const [previewTpl, setPreviewTpl] = useState<TemplateItem | null>(null)
  const [editHtmlTpl, setEditHtmlTpl] = useState<TemplateItem | null>(null)
  const [editHtmlDraft, setEditHtmlDraft] = useState('')
  const [savingHtml, setSavingHtml] = useState(false)

  // Legacy `dietchart` master plans
  const [activeTab, setActiveTab] = useState<'templates' | 'plans'>('templates')
  const [dietPlans, setDietPlans] = useState<DietMasterItem[]>([])
  const [plansLoading, setPlansLoading] = useState(false)
  const [planForm, setPlanForm] = useState<{ id: number | null; DietChart: string; Description: string }>({
    id: null,
    DietChart: '',
    Description: '',
  })
  const [savingPlan, setSavingPlan] = useState(false)

  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const notify = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text })
    setTimeout(() => setToast(null), 4000)
  }, [])

  const fetchTemplates = useCallback(async (withSpinner = true) => {
    if (withSpinner) setLoading(true)
    try {
      const res = await fetch('/api/diet-chart-docs/templates')
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to load templates')
      setTemplates(Array.isArray(j.data) ? j.data : [])
      setGoogleConnected(Boolean(j.googleConnected))
    } catch (e) {
      notify('err', (e as Error).message)
      setTemplates([])
    } finally {
      setLoading(false)
    }
  }, [notify])

  const fetchDietPlans = useCallback(async (withSpinner = true) => {
    if (withSpinner) setPlansLoading(true)
    try {
      const res = await fetch('/api/dietchart?limit=100')
      const j = await res.json()
      if (j.success) setDietPlans(Array.isArray(j.data) ? j.data : [])
    } catch {
      // ignore
    } finally {
      setPlansLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const [tplRes, planRes] = await Promise.all([
          fetch('/api/diet-chart-docs/templates'),
          fetch('/api/dietchart?limit=100'),
        ])
        const [tplJ, planJ] = await Promise.all([tplRes.json(), planRes.json()])
        if (!active) return
        if (tplRes.ok && tplJ.success) {
          setTemplates(Array.isArray(tplJ.data) ? tplJ.data : [])
          setGoogleConnected(Boolean(tplJ.googleConnected))
        } else {
          notify('err', tplJ.message || 'Failed to load templates')
        }
        if (planJ.success) {
          setDietPlans(Array.isArray(planJ.data) ? planJ.data : [])
        }
      } catch (e) {
        if (active) notify('err', (e as Error).message)
      } finally {
        if (active) {
          setLoading(false)
          setPlansLoading(false)
        }
      }
    })()
    return () => {
      active = false
    }
  }, [notify])

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) {
      notify('err', 'Please enter a template title.')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/diet-chart-docs/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title.trim(),
          top_margin_mode: form.marginMode,
          is_default: form.isDefault,
        }),
      })
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to create template')
      notify('ok', 'Diet Chart template created.')
      setShowCreate(false)
      setForm({ title: '', marginMode: 'standard', isDefault: false })
      await fetchTemplates()
    } catch (err) {
      notify('err', (err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const handleMarginChange = async (tpl: TemplateItem, mode: 'standard' | 'letterhead') => {
    if (mode === tpl.top_margin_mode) return
    setTemplates((prev) =>
      prev.map((item) => (item.id === tpl.id ? { ...item, top_margin_mode: mode } : item))
    )
    try {
      const res = await fetch(`/api/diet-chart-docs/templates/${tpl.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ top_margin_mode: mode }),
      })
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to update margin mode')
      notify('ok', 'Print margin mode updated.')
    } catch (err) {
      notify('err', (err as Error).message)
      await fetchTemplates()
    }
  }

  const handleSetDefault = async (tpl: TemplateItem) => {
    setBusyId(tpl.id)
    try {
      const res = await fetch(`/api/diet-chart-docs/templates/${tpl.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_default: true }),
      })
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to set default template')
      notify('ok', `"${tpl.title}" is now the default template.`)
      await fetchTemplates()
    } catch (err) {
      notify('err', (err as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const handleOpenTemplateDoc = async (tpl: TemplateItem) => {
    const docTab = window.open('', '_blank')
    writeSplash(docTab, tpl.title)
    try {
      const res = await fetch(`/api/diet-chart-docs/templates/${tpl.id}/get-or-create`, {
        method: 'POST',
      })
      const j = await res.json()
      const docId = j.docId || j.data?.docId
      if (!res.ok || !j.success || !docId) {
        if (docTab && !docTab.closed) docTab.close()
        throw new Error(j.message || 'Could not open Google Doc for template')
      }
      const url = `${GOOGLE_DOC_BASE}${docId}/edit`
      if (docTab && !docTab.closed) docTab.location.replace(url)
      else window.open(url, '_blank')
      notify('ok', 'Google Doc is ready.')
      await fetchTemplates()
    } catch (err) {
      if (docTab && !docTab.closed) docTab.close()
      notify('err', (err as Error).message)
    }
  }

  const handleSync = async (tpl: TemplateItem) => {
    setBusyId(tpl.id)
    try {
      const res = await fetch(`/api/diet-chart-docs/templates/${tpl.id}/sync`, { method: 'POST' })
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to sync')
      notify('ok', 'Synced template from Google Docs.')
      await fetchTemplates()
    } catch (err) {
      notify('err', (err as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const handleUnlink = async (tpl: TemplateItem) => {
    if (!window.confirm(`Unlink Google Doc from "${tpl.title}"?`)) return
    setBusyId(tpl.id)
    try {
      const res = await fetch(`/api/diet-chart-docs/templates/${tpl.id}/unlink`, { method: 'POST' })
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to unlink')
      notify('ok', 'Google Doc unlinked.')
      await fetchTemplates()
    } catch (err) {
      notify('err', (err as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (tpl: TemplateItem) => {
    if (templates.length <= 1) {
      notify('err', 'At least one Diet Chart template must remain.')
      return
    }
    if (!window.confirm(`Delete template "${tpl.title}"?`)) return
    setBusyId(tpl.id)
    try {
      const res = await fetch(`/api/diet-chart-docs/templates/${tpl.id}`, { method: 'DELETE' })
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to delete')
      notify('ok', 'Template deleted.')
      await fetchTemplates()
    } catch (err) {
      notify('err', (err as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !uploadTargetId) return
    setBusyId(uploadTargetId)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch(`/api/diet-chart-docs/templates/${uploadTargetId}/upload-docx`, {
        method: 'POST',
        body: fd,
      })
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to import file')
      notify('ok', 'Template file imported successfully.')
      await fetchTemplates()
    } catch (err) {
      notify('err', (err as Error).message)
    } finally {
      setBusyId(null)
      setUploadTargetId(null)
    }
  }

  const handleSaveInlineHtml = async () => {
    if (!editHtmlTpl) return
    setSavingHtml(true)
    try {
      const res = await fetch(`/api/diet-chart-docs/templates/${editHtmlTpl.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html_content: editHtmlDraft }),
      })
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to save HTML')
      notify('ok', 'Template HTML updated.')
      setEditHtmlTpl(null)
      await fetchTemplates()
    } catch (err) {
      notify('err', (err as Error).message)
    } finally {
      setSavingHtml(false)
    }
  }

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!planForm.DietChart.trim()) {
      notify('err', 'Diet plan name is required.')
      return
    }
    setSavingPlan(true)
    try {
      const url = planForm.id ? `/api/dietchart/${planForm.id}` : '/api/dietchart'
      const res = await fetch(url, {
        method: planForm.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          DietChart: planForm.DietChart.trim(),
          Description: planForm.Description.trim(),
        }),
      })
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to save diet plan')
      notify('ok', planForm.id ? 'Diet plan updated.' : 'Diet plan created.')
      setPlanForm({ id: null, DietChart: '', Description: '' })
      await fetchDietPlans()
    } catch (err) {
      notify('err', (err as Error).message)
    } finally {
      setSavingPlan(false)
    }
  }

  const handleDeletePlan = async (id: number) => {
    if (!window.confirm('Delete this diet plan?')) return
    try {
      const res = await fetch(`/api/dietchart/${id}`, { method: 'DELETE' })
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to delete')
      notify('ok', 'Diet plan deleted.')
      await fetchDietPlans()
    } catch (err) {
      notify('err', (err as Error).message)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/40 to-sky-50/50 p-4 lg:p-6">
      <input
        ref={fileInputRef}
        type="file"
        accept=".docx,.html,.htm"
        className="hidden"
        onChange={handleFileChange}
      />

      {toast ? (
        <div
          className={`fixed right-5 top-5 z-50 rounded-2xl px-4 py-2.5 text-xs font-bold text-white shadow-xl ${
            toast.kind === 'ok' ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        >
          {toast.text}
        </div>
      ) : null}

      <div className="mx-auto max-w-7xl space-y-5">
        {/* Hero */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-950 via-emerald-800 to-teal-700 p-6 text-white shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
                <Utensils className="h-6 w-6 text-emerald-200" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold tracking-tight">Diet Chart Master</h1>
                <p className="mt-0.5 text-xs text-emerald-100/80">
                  Manage hospital-specific A4 Diet Chart templates, Google Docs sync, letterhead margins &amp; therapeutic diet plans.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold ${
                  googleConnected
                    ? 'bg-emerald-400/20 text-emerald-100 ring-1 ring-emerald-300/40'
                    : 'bg-amber-400/20 text-amber-100 ring-1 ring-amber-300/40'
                }`}
              >
                {googleConnected ? <Cloud className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
                {googleConnected ? 'Google Docs Connected' : 'Google Docs Not Linked (Offline HTML Active)'}
              </span>
              <button
                type="button"
                onClick={() => router.push('/PatientDietChart')}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-white px-4 py-2 text-xs font-extrabold text-emerald-900 shadow hover:bg-emerald-50"
              >
                <FileText className="h-3.5 w-3.5" /> Patient Diet Charts
              </button>
              <button
                type="button"
                onClick={() => setShowCreate((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-white/30 bg-white/15 px-4 py-2 text-xs font-extrabold text-white hover:bg-white/25"
              >
                <Plus className="h-3.5 w-3.5" /> New Template
              </button>
            </div>
          </div>

          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('templates')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                activeTab === 'templates'
                  ? 'bg-white text-emerald-900 shadow'
                  : 'border border-white/25 bg-white/10 text-emerald-100 hover:bg-white/20'
              }`}
            >
              Document Templates ({templates.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('plans')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                activeTab === 'plans'
                  ? 'bg-white text-emerald-900 shadow'
                  : 'border border-white/25 bg-white/10 text-emerald-100 hover:bg-white/20'
              }`}
            >
              Diet Plan Catalogue ({dietPlans.length})
            </button>
          </div>
        </div>

        {activeTab === 'templates' ? (
          <>
            {showCreate ? (
              <form
                onSubmit={handleCreateTemplate}
                className="grid gap-4 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm md:grid-cols-4 md:items-end"
              >
                <div className="md:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Template Title
                  </label>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-400 focus:bg-white"
                    placeholder="e.g. Cardiac & Low-Sodium Diet Chart"
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Page Margin Mode
                  </label>
                  <select
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-400 focus:bg-white"
                    value={form.marginMode}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        marginMode: e.target.value === 'letterhead' ? 'letterhead' : 'standard',
                      }))
                    }
                  >
                    {MARGIN_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.isDefault}
                      onChange={(e) => setForm((p) => ({ ...p, isDefault: e.target.checked }))}
                    />
                    Default
                  </label>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                    Create
                  </button>
                </div>
              </form>
            ) : null}

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900 text-[11px] uppercase tracking-wider text-slate-200">
                    <tr>
                      <th className="px-4 py-3">Template</th>
                      <th className="px-4 py-3">Margin Mode</th>
                      <th className="px-4 py-3">Sync Status</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-10 text-center text-slate-400">
                          <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                        </td>
                      </tr>
                    ) : templates.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-10 text-center text-slate-400">
                          No templates found.
                        </td>
                      </tr>
                    ) : (
                      templates.map((tpl) => {
                        const busy = busyId === tpl.id
                        return (
                          <tr key={tpl.id} className="hover:bg-emerald-50/30">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900">{tpl.title}</span>
                                {tpl.is_default === 1 ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                    <CheckCircle2 className="h-3 w-3" /> Default
                                  </span>
                                ) : null}
                              </div>
                              {tpl.file_name ? (
                                <div className="mt-0.5 text-[11px] text-slate-400">{tpl.file_name}</div>
                              ) : null}
                            </td>
                            <td className="px-4 py-3">
                              <select
                                value={tpl.top_margin_mode || 'standard'}
                                onChange={(e) =>
                                  handleMarginChange(
                                    tpl,
                                    e.target.value === 'letterhead' ? 'letterhead' : 'standard'
                                  )
                                }
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                              >
                                {MARGIN_MODES.map((m) => (
                                  <option key={m.value} value={m.value}>
                                    {m.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1.5">
                                {tpl.google_doc_id ? (
                                  <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-bold text-sky-800">
                                    Google Doc Linked
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                                    Local Template
                                  </span>
                                )}
                                {tpl.html_content ? (
                                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                    HTML Ready
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy || !googleConnected}
                                  onClick={() => handleOpenTemplateDoc(tpl)}
                                  title={googleConnected ? 'Open / Create Google Doc' : 'Connect Google Docs in Settings first'}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
                                >
                                  <ExternalLink className="h-3 w-3" /> Google Doc
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setEditHtmlTpl(tpl)
                                    setEditHtmlDraft(tpl.html_content || '')
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  <FileCode2 className="h-3 w-3" /> Edit HTML
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setUploadTargetId(tpl.id)
                                    fileInputRef.current?.click()
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  <Upload className="h-3 w-3" /> Upload .docx
                                </button>
                                {tpl.google_doc_id ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleSync(tpl)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                                  >
                                    <RefreshCw className="h-3 w-3" /> Sync
                                  </button>
                                ) : null}
                                {tpl.html_content ? (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewTpl(tpl)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <Eye className="h-3 w-3" /> Preview
                                  </button>
                                ) : null}
                                {tpl.is_default !== 1 ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleSetDefault(tpl)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                                  >
                                    <Star className="h-3 w-3" /> Set Default
                                  </button>
                                ) : null}
                                {tpl.google_doc_id ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleUnlink(tpl)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                                  >
                                    <Unlink className="h-3 w-3" /> Unlink
                                  </button>
                                ) : null}
                                {templates.length > 1 ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleDelete(tpl)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                                  >
                                    <Trash2 className="h-3 w-3" /> Delete
                                  </button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="grid gap-5 lg:grid-cols-3">
            <form
              onSubmit={handleSavePlan}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-1"
            >
              <h2 className="text-sm font-extrabold text-slate-800">
                {planForm.id ? 'Edit Diet Plan' : 'Add Diet Plan'}
              </h2>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                  Diet Plan Name
                </label>
                <input
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:bg-white"
                  placeholder="e.g. Diabetic Diet / Renal Diet"
                  value={planForm.DietChart}
                  onChange={(e) => setPlanForm((p) => ({ ...p, DietChart: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                  Description / Notes
                </label>
                <textarea
                  rows={5}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:bg-white"
                  placeholder="Meal instructions, restrictions..."
                  value={planForm.Description}
                  onChange={(e) => setPlanForm((p) => ({ ...p, Description: e.target.value }))}
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingPlan ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  {planForm.id ? 'Update Plan' : 'Save Plan'}
                </button>
                {planForm.id ? (
                  <button
                    type="button"
                    onClick={() => setPlanForm({ id: null, DietChart: '', Description: '' })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                ) : null}
              </div>
            </form>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-[11px] uppercase tracking-wider text-slate-200">
                  <tr>
                    <th className="px-4 py-3">Diet Plan</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {plansLoading ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center text-slate-400">
                        Loading...
                      </td>
                    </tr>
                  ) : dietPlans.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center text-slate-400">
                        No diet plans added for this hospital yet.
                      </td>
                    </tr>
                  ) : (
                    dietPlans.map((p) => (
                      <tr key={p.DietChartId} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-bold text-slate-900">{p.DietChart}</td>
                        <td className="max-w-md whitespace-pre-wrap px-4 py-3 text-slate-600">
                          {p.Description || '-'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setPlanForm({
                                id: p.DietChartId,
                                DietChart: p.DietChart ?? '',
                                Description: p.Description ?? '',
                              })
                            }
                            className="mr-2 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePlan(p.DietChartId)}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {previewTpl ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-extrabold text-slate-800">{previewTpl.title}</h3>
              <button
                type="button"
                onClick={() => setPreviewTpl(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              className="overflow-y-auto p-6 text-sm text-slate-800"
              dangerouslySetInnerHTML={{ __html: previewTpl.html_content || '' }}
            />
          </div>
        </div>
      ) : null}

      {/* Inline HTML Editor Modal */}
      {editHtmlTpl ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-slate-800">
                  Edit Template Content — {editHtmlTpl.title}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Customize the HTML layout directly (used immediately for local printing &amp; seeding Google Docs).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditHtmlTpl(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid flex-1 gap-4 overflow-hidden p-5 md:grid-cols-2">
              <textarea
                value={editHtmlDraft}
                onChange={(e) => setEditHtmlDraft(e.target.value)}
                className="h-[58vh] w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 outline-none focus:border-emerald-400"
              />
              <div
                className="h-[58vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 text-xs"
                dangerouslySetInnerHTML={{ __html: editHtmlDraft }}
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button
                type="button"
                onClick={() => setEditHtmlTpl(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingHtml}
                onClick={handleSaveInlineHtml}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {savingHtml ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Save HTML
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
