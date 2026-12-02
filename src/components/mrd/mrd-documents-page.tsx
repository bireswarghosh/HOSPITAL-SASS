'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  Files,
  FileText,
  Filter,
  Layers3,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react'

type Mode = 'all' | 'own' | 'archive' | 'trash'

type DocumentRow = {
  id: number
  document_no: string
  name: string
  description: string | null
  category_id: number | null
  subcategory_id: number | null
  stage_id: number | null
  folder_id: number | null
  assign_to: number | null
  patient_registration_id: string | null
  admission_id: string | null
  case_id: string | null
  expires_at: string | null
  legal_hold: boolean
  restricted: boolean
  archived: boolean
  watermark_enabled: boolean
  text_extraction_status: string
  created_by: number
  created_by_name: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
  category: string | null
  subcategory: string | null
  stage: { id: number; title: string; color: string } | null
  folder: string | null
  tagNames: string[]
  versions: { id: number; version_no: number }[]
  _count: { files: number; versions: number; tags: number }
}

type Lookups = {
  categories: { id: number; title: string }[]
  subcategories: { id: number; category_id: number; title: string }[]
  tags: { id: number; title: string }[]
  stages: { id: number; title: string; color: string }[]
  folders: { id: number; name: string; parent_folder_id: number | null }[]
  users: { id: number; name: string; role: string; admin: number | null }[]
  access: { userId: number; canCreate: boolean; canManage: boolean; canDelete: boolean; canViewAll: boolean; canManageTaxonomy: boolean; canManageFolders: boolean; canArchive: boolean; canTrash: boolean }
}

type FormState = {
  name: string
  description: string
  category_id: string
  subcategory_id: string
  stage_id: string
  folder_id: string
  assign_to: string
  patient_registration_id: string
  admission_id: string
  case_id: string
  expires_at: string
  restricted: boolean
  legal_hold: boolean
  watermark_enabled: boolean
  tag_ids: number[]
  files: File[]
}

const emptyForm: FormState = {
  name: '', description: '', category_id: '', subcategory_id: '', stage_id: '', folder_id: '',
  assign_to: '', patient_registration_id: '', admission_id: '', case_id: '', expires_at: '',
  restricted: false, legal_hold: false, watermark_enabled: false, tag_ids: [], files: [],
}

const inputClass = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'
const textareaClass = 'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'

const modeMeta: Record<Mode, { title: string; subtitle: string; status: string; mine: boolean }> = {
  all: { title: 'All Documents', subtitle: 'Every medical record available to your role.', status: 'active', mine: false },
  own: { title: 'My Documents', subtitle: 'Documents you created or uploaded.', status: 'active', mine: true },
  archive: { title: 'Archive Documents', subtitle: 'Documents archived from the active register.', status: 'archive', mine: false },
  trash: { title: 'Document Trash', subtitle: 'Deleted documents can be restored or permanently removed.', status: 'trash', mine: false },
}

const modeHero: Record<Mode, string> = {
  all: 'from-slate-950 via-indigo-950 to-violet-950',
  own: 'from-slate-950 via-indigo-950 to-fuchsia-950',
  archive: 'from-slate-950 via-amber-950 to-orange-950',
  trash: 'from-slate-950 via-rose-950 to-red-950',
}

function initialsOf(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '—'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export default function MrdDocumentsPage({ mode }: { mode: Mode }) {
  const meta = modeMeta[mode]
  const [rows, setRows] = useState<DocumentRow[]>([])
  const [lookups, setLookups] = useState<Lookups | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [stage, setStage] = useState('')
  const [folder, setFolder] = useState('')
  const [tag, setTag] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<DocumentRow | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState('')

  const loadLookups = useCallback(async () => {
    const response = await fetch('/api/mrd/lookups', { cache: 'no-store' })
    const json = await response.json()
    if (response.ok && json.success) setLookups(json.data as Lookups)
  }, [])

  const loadDocuments = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ status: meta.status, page: String(page), limit: '25' })
      if (meta.mine) params.set('mine', '1')
      if (q.trim()) params.set('q', q.trim())
      if (category) params.set('category_id', category)
      if (stage) params.set('stage_id', stage)
      if (folder) params.set('folder_id', folder)
      if (tag) params.set('tag_id', tag)
      const response = await fetch(`/api/mrd/documents?${params}`, { cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not load documents')
      setRows(json.data)
      setTotal(json.pagination.total)
      setTotalPages(json.pagination.totalPages)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load documents')
    } finally {
      setLoading(false)
    }
  }, [meta.status, meta.mine, page, q, category, stage, folder, tag])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadLookups()
    if (window.location.search.includes('upload=1')) setShowForm(true)
  }, [loadLookups])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadDocuments()
  }, [loadDocuments])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const subcategories = useMemo(
    () => (lookups?.subcategories ?? []).filter((item) => !form.category_id || item.category_id === Number(form.category_id)),
    [lookups, form.category_id]
  )

  const pageStats = useMemo(
    () => ({
      files: rows.reduce((sum, row) => sum + row._count.files, 0),
      versions: rows.reduce((sum, row) => sum + row._count.versions, 0),
      restricted: rows.filter((row) => row.restricted).length,
      tagged: rows.filter((row) => row.tagNames.length > 0).length,
    }),
    [rows]
  )

  const activeFilters = [q, category, stage, folder, tag].filter(Boolean).length

  const openUpload = () => {
    setEditing(null)
    setForm(emptyForm)
    setShowForm(true)
  }

  const selectedTagIds = async (document: DocumentRow) => {
    const response = await fetch(`/api/mrd/documents/${document.id}`, { cache: 'no-store' })
    const json = await response.json()
    return response.ok && json.success ? (json.data.tags as { tag_id: number }[]).map((tag) => tag.tag_id) : []
  }

  const saveDocument = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!form.name.trim()) return
    setSaving(true)
    setError('')
    try {
      if (editing) {
        const response = await fetch(`/api/mrd/documents/${editing.id}`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            name: form.name,
            description: form.description,
            category_id: form.category_id || null,
            subcategory_id: form.subcategory_id || null,
            stage_id: form.stage_id || null,
            folder_id: form.folder_id || null,
            assign_to: form.assign_to || null,
            patient_registration_id: form.patient_registration_id,
            admission_id: form.admission_id,
            case_id: form.case_id,
            expires_at: form.expires_at || null,
            restricted: form.restricted,
            legal_hold: form.legal_hold,
            watermark_enabled: form.watermark_enabled,
            tag_ids: form.tag_ids,
          }),
        })
        const json = await response.json()
        if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not update document')
        setToast('Document updated.')
      } else {
        if (!form.files.length) throw new Error('Choose at least one file to upload.')
        const data = new FormData()
        for (const [key, value] of Object.entries({
          name: form.name,
          description: form.description,
          category_id: form.category_id,
          subcategory_id: form.subcategory_id,
          stage_id: form.stage_id,
          folder_id: form.folder_id,
          assign_to: form.assign_to,
          patient_registration_id: form.patient_registration_id,
          admission_id: form.admission_id,
          case_id: form.case_id,
          expires_at: form.expires_at,
          restricted: form.restricted ? 'true' : 'false',
          legal_hold: form.legal_hold ? 'true' : 'false',
          watermark_enabled: form.watermark_enabled ? 'true' : 'false',
          tag_ids: JSON.stringify(form.tag_ids),
        })) {
          if (value) data.append(key, String(value))
        }
        for (const file of form.files) data.append('files', file)
        const response = await fetch('/api/mrd/documents', { method: 'POST', body: data })
        const json = await response.json()
        if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not upload document')
        setToast(`Document created: ${json.data.document.document_no}`)
      }
      setShowForm(false)
      setEditing(null)
      setForm(emptyForm)
      await loadDocuments()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save document')
    } finally {
      setSaving(false)
    }
  }

  const action = async (document: DocumentRow, actionName: 'archive' | 'unarchive' | 'restore') => {
    const response = await fetch(`/api/mrd/documents/${document.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: actionName }),
    })
    const json = await response.json()
    if (!response.ok || !json.success) {
      setError(json.message ?? 'Action failed')
      return
    }
    setToast(json.message)
    await loadDocuments()
  }

  const trashDocument = async (document: DocumentRow, permanent = false) => {
    if (!window.confirm(permanent ? 'Permanently delete this document and its files?' : 'Move this document to trash?')) return
    const response = await fetch(`/api/mrd/documents/${document.id}${permanent ? '?permanent=1' : ''}`, { method: 'DELETE' })
    const json = await response.json()
    if (!response.ok || !json.success) {
      setError(json.message ?? 'Delete failed')
      return
    }
    setToast(json.message)
    await loadDocuments()
  }

  const startEdit = async (document: DocumentRow) => {
    const tags = await selectedTagIds(document)
    setEditing(document)
    setForm({
      name: document.name,
      description: document.description ?? '',
      category_id: document.category_id ? String(document.category_id) : '',
      subcategory_id: document.subcategory_id ? String(document.subcategory_id) : '',
      stage_id: document.stage_id ? String(document.stage_id) : '',
      folder_id: document.folder_id ? String(document.folder_id) : '',
      assign_to: document.assign_to ? String(document.assign_to) : '',
      patient_registration_id: document.patient_registration_id ?? '',
      admission_id: document.admission_id ?? '',
      case_id: document.case_id ?? '',
      expires_at: document.expires_at ? document.expires_at.slice(0, 10) : '',
      restricted: document.restricted,
      legal_hold: document.legal_hold,
      watermark_enabled: document.watermark_enabled,
      tag_ids: tags,
      files: [],
    })
    setShowForm(true)
  }

  const toggleTag = (id: number) => {
    setForm((current) => ({
      ...current,
      tag_ids: current.tag_ids.includes(id) ? current.tag_ids.filter((tagId) => tagId !== id) : [...current.tag_ids, id],
    }))
  }

  return (
    <div className="space-y-4">
      {toast ? <div className="fixed right-4 top-4 z-50 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">{toast}</div> : null}

      <div className={`relative overflow-hidden rounded-3xl bg-gradient-to-r ${modeHero[mode]} p-5 text-white shadow-xl shadow-indigo-950/20 sm:p-6`}>
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="absolute right-[-4rem] top-[-5rem] h-64 w-64 rounded-full bg-cyan-500/20 blur-3xl" />
          <div className="absolute bottom-[-6rem] left-[30%] h-56 w-56 rounded-full bg-fuchsia-500/20 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-blue-600 to-cyan-400 shadow-lg shadow-indigo-500/40">
              <FileText className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.28em] text-cyan-300">Medical Records Department</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight">{meta.title}</h1>
              <p className="mt-1 text-xs text-slate-300">{meta.subtitle}</p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-white ring-1 ring-white/15">{total} record{total === 1 ? '' : 's'}</span>
                <span className="rounded-full bg-white/5 px-2.5 py-1 text-slate-300 ring-1 ring-white/10">Page {page} of {totalPages}</span>
                <span className="rounded-full bg-white/5 px-2.5 py-1 text-slate-300 ring-1 ring-white/10">{pageStats.files} files in view</span>
              </div>
            </div>
          </div>
          {lookups?.access.canCreate ? <button type="button" onClick={openUpload} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-black text-indigo-900 shadow-lg shadow-black/20 transition hover:bg-cyan-50"><Plus className="h-4 w-4" /> Upload Document</button> : null}
        </div>

        <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: 'Total records', value: total, icon: Files, tone: 'from-sky-500 to-blue-500' },
            { label: 'Files in view', value: pageStats.files, icon: FileText, tone: 'from-indigo-500 to-violet-500' },
            { label: 'Versions', value: pageStats.versions, icon: Layers3, tone: 'from-violet-500 to-fuchsia-500' },
            { label: 'Restricted', value: pageStats.restricted, icon: ShieldAlert, tone: 'from-amber-500 to-orange-500' },
          ].map((stat) => (
            <div key={stat.label} className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2.5 backdrop-blur">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${stat.tone} text-white shadow`}>
                <stat.icon className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-lg leading-none font-black tabular-nums">{stat.value}</span>
                <span className="mt-1 block text-[9px] font-black uppercase tracking-[0.14em] text-slate-300">{stat.label}</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50/70 p-3 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wide text-white">
            <Filter className="h-3 w-3" /> Filters
            {activeFilters ? <span className="rounded-full bg-cyan-400 px-1.5 py-0.5 text-[9px] text-slate-950">{activeFilters}</span> : null}
          </span>
          <span className="text-[10px] font-semibold text-slate-400">Search and narrow the record register</span>
          {activeFilters ? <button type="button" onClick={() => { setQ(''); setCategory(''); setStage(''); setFolder(''); setTag(''); setPage(1) }} className="ml-auto inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"><X className="h-3 w-3" /> Clear</button> : null}
        </div>
        <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(event) => { setQ(event.target.value); setPage(1) }} placeholder="Search name, document no, patient ID…" className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" />
          </div>
          <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1) }} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 outline-none focus:border-indigo-400"><option value="">All Categories</option>{lookups?.categories.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
          <select value={stage} onChange={(event) => { setStage(event.target.value); setPage(1) }} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 outline-none focus:border-indigo-400"><option value="">All Stages</option>{lookups?.stages.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
          <select value={folder} onChange={(event) => { setFolder(event.target.value); setPage(1) }} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 outline-none focus:border-indigo-400"><option value="">All Folders</option>{lookups?.folders.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          <select value={tag} onChange={(event) => { setTag(event.target.value); setPage(1) }} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 outline-none focus:border-indigo-400"><option value="">All Tags</option>{lookups?.tags.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
        </div>
      </div>

      {error ? <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"><ShieldAlert className="h-4 w-4" /> {error}</div> : null}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-indigo-50/40 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/20"><Files className="h-4 w-4" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-black text-slate-900">{meta.title}</h2>
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Record register · newest first</p>
          </div>
          <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-black text-slate-600 ring-1 ring-slate-200">{rows.length} shown</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading documents…</div>
        ) : rows.length === 0 ? (
          <div className="px-4 py-14 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-100 text-indigo-400 ring-1 ring-indigo-100"><FileText className="h-8 w-8" /></span>
            <p className="mt-3 text-sm font-black text-slate-800">No documents found</p>
            <p className="mt-1 text-xs text-slate-500">{mode === 'trash' ? 'Trash is empty.' : mode === 'archive' ? 'No archived documents.' : 'Upload the first document to get started.'}</p>
            {lookups?.access.canCreate && mode === 'all' ? <button type="button" onClick={openUpload} className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700">Upload Document</button> : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left text-xs">
              <thead className="bg-gradient-to-r from-slate-50 via-slate-50 to-indigo-50/30 text-[9px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-black">Document</th>
                  <th className="px-3 py-3 font-black">Category / Stage</th>
                  <th className="px-3 py-3 font-black">Folder / Tags</th>
                  <th className="px-3 py-3 font-black">Patient Link</th>
                  <th className="px-3 py-3 font-black">Files</th>
                  <th className="px-3 py-3 font-black">Created</th>
                  <th className="px-4 py-3 text-right font-black">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((document) => (
                  <tr key={document.id} className="group transition-colors hover:bg-indigo-50/30">
                    <td className="px-4 py-3">
                      <Link href={`/mrd/documents/${document.id}`} className="flex items-start gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-50 to-indigo-100 text-indigo-600 ring-1 ring-indigo-100 transition group-hover:from-indigo-500 group-hover:to-violet-600 group-hover:text-white">
                          <FileText className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-black text-slate-900 group-hover:text-indigo-700">{document.name}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[9px] font-semibold text-slate-400">
                            <span className="font-mono text-slate-500">{document.document_no}</span>
                            {document.restricted ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-1.5 py-0.5 text-[8px] font-black text-amber-700 ring-1 ring-amber-100"><ShieldAlert className="h-2.5 w-2.5" /> Restricted</span> : null}
                            {document.legal_hold ? <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[8px] font-black text-rose-600 ring-1 ring-rose-100">Legal hold</span> : null}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-700">{document.category ?? 'Uncategorised'}</p>
                      {document.stage ? <span className="mt-1 inline-flex rounded-full px-2 py-0.5 text-[9px] font-black text-white shadow-sm" style={{ backgroundColor: document.stage.color }}>{document.stage.title}</span> : <span className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-500">No stage</span>}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-700">{document.folder ?? 'No folder'}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {document.tagNames.slice(0, 3).map((name) => <span key={name} className="inline-flex items-center gap-0.5 rounded-md bg-violet-50 px-1.5 py-0.5 text-[9px] font-bold text-violet-700 ring-1 ring-violet-100"><Tag className="h-2.5 w-2.5" /> {name}</span>)}
                        {document.tagNames.length > 3 ? <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">+{document.tagNames.length - 3}</span> : null}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-mono text-[10px] font-bold text-slate-700">{document.patient_registration_id ?? '—'}</p>
                      {document.admission_id ? <p className="mt-0.5 text-[9px] text-slate-400">Adm {document.admission_id}</p> : null}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-1.5 py-0.5 font-bold text-sky-700 ring-1 ring-sky-100"><FileText className="h-2.5 w-2.5" /> {document._count.files}</span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-1.5 py-0.5 font-bold text-violet-700 ring-1 ring-violet-100"><Layers3 className="h-2.5 w-2.5" /> v{document.versions[0]?.version_no ?? 1}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <p className="flex items-center gap-1 font-semibold text-slate-600"><Clock3 className="h-3 w-3 text-slate-400" /> {new Date(document.created_at).toLocaleDateString('en-IN')}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[9px] text-slate-400">
                        <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 text-[6px] font-black text-white">{initialsOf(document.created_by_name)}</span>
                        {document.created_by_name ?? '—'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm">
                        <Link href={`/mrd/documents/${document.id}`} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-sky-500 hover:text-white" title="View"><Eye className="h-3.5 w-3.5" /></Link>
                        {document.deleted_at ? (
                          <>
                            {lookups?.access.canTrash ? <button type="button" onClick={() => void action(document, 'restore')} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-emerald-500 hover:text-white" title="Restore"><RotateCcw className="h-3.5 w-3.5" /></button> : null}
                            {lookups?.access.canDelete ? <button type="button" onClick={() => void trashDocument(document, true)} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-rose-500 hover:text-white" title="Delete permanently"><Trash2 className="h-3.5 w-3.5" /></button> : null}
                          </>
                        ) : (
                          <>
                            {lookups?.access.canManage || document.created_by === lookups?.access.userId ? <button type="button" onClick={() => void startEdit(document)} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-indigo-500 hover:text-white" title="Edit"><Pencil className="h-3.5 w-3.5" /></button> : null}
                            {lookups?.access.canArchive ? <button type="button" onClick={() => void action(document, document.archived ? 'unarchive' : 'archive')} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-amber-500 hover:text-white" title={document.archived ? 'Unarchive' : 'Archive'}><Archive className="h-3.5 w-3.5" /></button> : null}
                            {lookups?.access.canTrash ? <button type="button" onClick={() => void trashDocument(document)} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-rose-500 hover:text-white" title="Move to trash"><Trash2 className="h-3.5 w-3.5" /></button> : null}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-500 shadow-sm">
        <span className="font-semibold">Page <span className="font-black text-slate-800">{page}</span> of {totalPages} · {total} total</span>
        <div className="flex gap-1">
          <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"><ChevronLeft className="h-3.5 w-3.5" /> Previous</button>
          <button type="button" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={page >= totalPages} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40">Next <ChevronRight className="h-3.5 w-3.5" /></button>
        </div>
      </div>

      {showForm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-indigo-200 bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-4 text-white">
              <div><h2 className="text-sm font-black">{editing ? 'Edit Document' : 'Upload MRD Document'}</h2><p className="text-[10px] text-indigo-100">{editing ? editing.document_no : 'New record · files are stored privately with SHA-256 fingerprints'}</p></div>
              <button type="button" onClick={() => setShowForm(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={(event) => void saveDocument(event)} className="space-y-3 p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block sm:col-span-2"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Document Name *</span><input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required className={inputClass} placeholder="e.g. Discharge summary — Ramesh Kumar" /></label>
                <label className="block sm:col-span-2"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Description</span><textarea rows={2} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} className={textareaClass} placeholder="Optional notes about this record…" /></label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Category</span><select value={form.category_id} onChange={(event) => setForm((current) => ({ ...current, category_id: event.target.value, subcategory_id: '' }))} className={inputClass}><option value="">Uncategorised</option>{lookups?.categories.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Subcategory</span><select value={form.subcategory_id} onChange={(event) => setForm((current) => ({ ...current, subcategory_id: event.target.value }))} className={inputClass}><option value="">None</option>{subcategories.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Stage</span><select value={form.stage_id} onChange={(event) => setForm((current) => ({ ...current, stage_id: event.target.value }))} className={inputClass}><option value="">No stage</option>{lookups?.stages.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Folder</span><select value={form.folder_id} onChange={(event) => setForm((current) => ({ ...current, folder_id: event.target.value }))} className={inputClass}><option value="">No folder</option>{lookups?.folders.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Assign To</span><select value={form.assign_to} onChange={(event) => setForm((current) => ({ ...current, assign_to: event.target.value }))} className={inputClass}><option value="">Unassigned</option>{lookups?.users.map((user) => <option key={user.id} value={user.id}>{user.name} · {user.role}</option>)}</select></label>
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Expiry Date</span><input type="date" value={form.expires_at} onChange={(event) => setForm((current) => ({ ...current, expires_at: event.target.value }))} className={inputClass} /></label>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Patient Registration ID</span><input value={form.patient_registration_id} onChange={(event) => setForm((current) => ({ ...current, patient_registration_id: event.target.value }))} className={inputClass} placeholder="Optional" /></label>
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Admission ID</span><input value={form.admission_id} onChange={(event) => setForm((current) => ({ ...current, admission_id: event.target.value }))} className={inputClass} placeholder="Optional" /></label>
                <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Case ID</span><input value={form.case_id} onChange={(event) => setForm((current) => ({ ...current, case_id: event.target.value }))} className={inputClass} placeholder="Optional" /></label>
              </div>
              <div>
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Tags</span>
                <div className="flex flex-wrap gap-1.5">{lookups?.tags.map((item) => <button key={item.id} type="button" onClick={() => toggleTag(item.id)} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold ${form.tag_ids.includes(item.id) ? 'border-violet-300 bg-violet-100 text-violet-800' : 'border-slate-200 bg-slate-50 text-slate-600'}`}><Tag className="h-3 w-3" /> {item.title}</button>)}</div>
              </div>
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={form.restricted} onChange={(event) => setForm((current) => ({ ...current, restricted: event.target.checked }))} className="h-4 w-4 rounded border-slate-300 text-indigo-600" /> Restricted document (owner, creator, assignee and explicit shares only)</label>
              <label className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800"><input type="checkbox" checked={form.legal_hold} onChange={(event) => setForm((current) => ({ ...current, legal_hold: event.target.checked }))} className="h-4 w-4 rounded border-amber-300 text-amber-600" /> Legal hold (blocks trash, permanent delete and retention)</label>
              <label className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800"><input type="checkbox" checked={form.watermark_enabled} onChange={(event) => setForm((current) => ({ ...current, watermark_enabled: event.target.checked }))} className="h-4 w-4 rounded border-sky-300 text-sky-600" /> Watermark PDF downloads with the user, document number and date</label>
              {!editing ? (
                <label className="block rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/50 p-4 text-center">
                  <Upload className="mx-auto h-6 w-6 text-indigo-500" />
                  <span className="mt-1 block text-xs font-bold text-indigo-900">Choose files</span>
                  <span className="block text-[10px] text-indigo-600">PDF, images, Office files, CSV, TXT, ZIP · max 50 MB each</span>
                  <input type="file" multiple className="mt-2 block w-full text-xs text-slate-600" onChange={(event) => setForm((current) => ({ ...current, files: Array.from(event.target.files ?? []) }))} />
                  {form.files.length ? <p className="mt-1 text-[10px] font-bold text-indigo-700">{form.files.length} file(s) selected</p> : null}
                </label>
              ) : <p className="rounded-lg bg-slate-50 px-3 py-2 text-[10px] text-slate-500">File management for this version is not changed here. New-version upload is a later phase.</p>}
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button>
                <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-black text-white shadow disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {editing ? 'Save Changes' : 'Upload Document'}</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
