'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { FolderHeart, FolderTree, Layers, Loader2, Pencil, Plus, Search, SlidersHorizontal, Tag, Trash2, X } from 'lucide-react'

type Kind = 'categories' | 'subcategories' | 'tags' | 'stages' | 'folders'

type Row = {
  id: number
  title?: string
  name?: string
  color?: string
  category_id?: number
  parent_folder_id?: number | null
  restricted?: boolean
}

type Config = {
  title: string
  subtitle: string
  singular: string
  icon: typeof Layers
}

const configs: Record<Kind, Config> = {
  categories: { title: 'Document Categories', subtitle: 'Group medical records by record type.', singular: 'Category', icon: Layers },
  subcategories: { title: 'Document Subcategories', subtitle: 'Add a second level inside each category.', singular: 'Subcategory', icon: Layers },
  tags: { title: 'Document Tags', subtitle: 'Reusable labels for cross-cutting records.', singular: 'Tag', icon: Tag },
  stages: { title: 'Document Stages', subtitle: 'Workflow states such as Draft, In Review and Approved.', singular: 'Stage', icon: SlidersHorizontal },
  folders: { title: 'Document Folders', subtitle: 'Organise documents into a folder tree.', singular: 'Folder', icon: FolderHeart },
}

const inputClass = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'

export default function MrdTaxonomyPage({ kind, embedded = false }: { kind: Kind; embedded?: boolean }) {
  const config = configs[kind]
  const Icon = config.icon
  const [rows, setRows] = useState<Row[]>([])
  const [categories, setCategories] = useState<Row[]>([])
  const [folders, setFolders] = useState<Row[]>([])
  const [canManage, setCanManage] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Row | null>(null)
  const [name, setName] = useState('')
  const [color, setColor] = useState('#6366f1')
  const [categoryId, setCategoryId] = useState('')
  const [parentFolderId, setParentFolderId] = useState('')
  const [restricted, setRestricted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState('')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/mrd/taxonomy/${kind}`, { cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not load data')
      setRows(json.data)
      setCanManage(Boolean(json.canManage))
      if (kind === 'subcategories') {
        const categoryResponse = await fetch('/api/mrd/taxonomy/categories', { cache: 'no-store' })
        const categoryJson = await categoryResponse.json()
        if (categoryJson.success) setCategories(categoryJson.data)
      }
      if (kind === 'folders') setFolders(json.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load data')
    } finally {
      setLoading(false)
    }
  }, [kind])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const displayName = (row: Row) => row.title ?? row.name ?? 'Untitled'
  const categoryName = useMemo(() => new Map(categories.map((row) => [row.id, row.title ?? row.name ?? ''])), [categories])
  const folderName = useMemo(() => new Map(folders.map((row) => [row.id, row.name ?? ''])), [folders])

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return rows.filter((row) => {
      if (categoryFilter && String(row.category_id ?? '') !== categoryFilter) return false
      if (term && !displayName(row).toLowerCase().includes(term)) return false
      return true
    })
  }, [rows, search, categoryFilter])

  const stats = useMemo(
    () => ({
      total: rows.length,
      visible: filteredRows.length,
      categoriesUsed: new Set(rows.map((row) => row.category_id).filter(Boolean)).size,
      emptyCategories: Math.max(0, categories.length - new Set(rows.map((row) => row.category_id).filter(Boolean)).size),
    }),
    [rows, filteredRows, categories]
  )

  const openAdd = (presetCategoryId = '') => {
    setEditing(null)
    setName('')
    setColor('#6366f1')
    setCategoryId(presetCategoryId)
    setParentFolderId('')
    setRestricted(false)
    setShowForm(true)
  }

  const openEdit = (row: Row) => {
    setEditing(row)
    setName(displayName(row))
    setColor(row.color ?? '#6366f1')
    setCategoryId(row.category_id ? String(row.category_id) : '')
    setParentFolderId(row.parent_folder_id ? String(row.parent_folder_id) : '')
    setRestricted(Boolean(row.restricted))
    setShowForm(true)
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    setError('')
    try {
      const payload: Record<string, unknown> = {}
      if (kind === 'folders') payload.name = name
      else payload.title = name
      if (kind === 'stages') payload.color = color
      if (kind === 'subcategories') payload.category_id = categoryId
      if (kind === 'folders') {
        payload.parent_folder_id = parentFolderId || null
        payload.restricted = restricted
      }
      const response = await fetch(`/api/mrd/taxonomy/${kind}${editing ? `/${editing.id}` : ''}`, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not save')
      setShowForm(false)
      setToast(`${config.singular} ${editing ? 'updated' : 'created'}.`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (row: Row) => {
    if (!window.confirm(`Delete this ${config.singular.toLowerCase()}?`)) return
    const response = await fetch(`/api/mrd/taxonomy/${kind}/${row.id}`, { method: 'DELETE' })
    const json = await response.json()
    if (!response.ok || !json.success) {
      setError(json.message ?? 'Could not delete')
      return
    }
    setToast(`${config.singular} deleted.`)
    await load()
  }

  return (
    <div className="space-y-4">
      {toast ? <div className="fixed right-4 top-4 z-50 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">{toast}</div> : null}

      {!embedded ? (
        <div className="relative overflow-hidden rounded-3xl bg-[#0b1026] p-5 text-white shadow-xl shadow-indigo-950/25 sm:p-6">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
            <div className="absolute right-[-4rem] top-[-5rem] h-64 w-64 rounded-full bg-indigo-500/30 blur-3xl" />
            <div className="absolute bottom-[-6rem] left-[30%] h-56 w-56 rounded-full bg-cyan-500/20 blur-3xl" />
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
          </div>

          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3.5">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-blue-600 to-cyan-400 shadow-lg shadow-indigo-500/40">
                <Icon className="h-7 w-7" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-[0.28em] text-cyan-300">MRD Taxonomy</p>
                <h1 className="mt-1 text-2xl font-black tracking-tight">{config.title}</h1>
                <p className="mt-1 text-xs text-slate-300">{config.subtitle}</p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-white ring-1 ring-white/15">{stats.total} {config.singular.toLowerCase()}{stats.total === 1 ? '' : 's'}</span>
                  {kind === 'subcategories' ? <span className="rounded-full bg-white/5 px-2.5 py-1 text-slate-300 ring-1 ring-white/10">{stats.categoriesUsed} categories used</span> : null}
                  <span className="rounded-full bg-white/5 px-2.5 py-1 text-slate-300 ring-1 ring-white/10">{canManage ? 'Manage access' : 'Read only'}</span>
                </div>
              </div>
            </div>
            {canManage ? <button type="button" onClick={() => openAdd()} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-black text-indigo-900 shadow-lg shadow-black/20 transition hover:bg-cyan-50"><Plus className="h-4 w-4" /> Add {config.singular}</button> : null}
          </div>

          <div className={`relative mt-5 grid grid-cols-2 gap-2 ${kind === 'subcategories' ? 'sm:grid-cols-4' : 'sm:grid-cols-2'}`}>
            {(kind === 'subcategories'
              ? [
                  { label: 'Total subcategories', value: stats.total, icon: Layers, tone: 'from-sky-500 to-blue-500' },
                  { label: 'Visible now', value: stats.visible, icon: Search, tone: 'from-indigo-500 to-violet-500' },
                  { label: 'Categories used', value: stats.categoriesUsed, icon: FolderTree, tone: 'from-violet-500 to-fuchsia-500' },
                  { label: 'Empty categories', value: stats.emptyCategories, icon: FolderHeart, tone: 'from-amber-500 to-orange-500' },
                ]
              : [
                  { label: `Total ${config.singular.toLowerCase()}s`, value: stats.total, icon: Icon, tone: 'from-sky-500 to-blue-500' },
                  { label: 'Visible now', value: stats.visible, icon: Search, tone: 'from-indigo-500 to-violet-500' },
                ]
            ).map((stat) => (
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

      ) : null}

      {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div> : null}

      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50/70 p-3 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${config.singular.toLowerCase()}s…`} className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" />
          </div>
          {kind === 'subcategories' ? (
            <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 outline-none focus:border-indigo-400">
              <option value="">All Categories</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{displayName(category)}</option>)}
            </select>
          ) : null}
          {search || categoryFilter ? <button type="button" onClick={() => { setSearch(''); setCategoryFilter('') }} className="inline-flex h-10 items-center gap-1 rounded-xl bg-slate-100 px-3 text-xs font-bold text-slate-600 hover:bg-slate-200"><X className="h-3.5 w-3.5" /> Clear</button> : null}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-indigo-50/40 px-4 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/20">
            <Layers className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-black text-slate-900">{config.title}</h2>
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Alphabetical register
            </p>
          </div>
          <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-black text-slate-600 ring-1 ring-slate-200">{filteredRows.length} shown</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading…</div>
        ) : filteredRows.length === 0 ? (
          <div className="px-4 py-14 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-100 text-indigo-400 ring-1 ring-indigo-100"><Icon className="h-8 w-8" /></span>
            <p className="mt-3 text-sm font-black text-slate-800">No {config.title.toLowerCase()} found</p>
            <p className="mt-1 text-xs text-slate-500">{search || categoryFilter ? 'Try clearing the search or category filter.' : `Add the first ${config.singular.toLowerCase()} to get started.`}</p>
            {canManage ? <button type="button" onClick={() => openAdd()} className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700">Add {config.singular}</button> : null}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredRows.map((row) => (
              <div key={row.id} className="group flex flex-wrap items-center gap-3 px-3.5 py-2.5 transition hover:bg-indigo-50/30">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-violet-100 text-indigo-600 ring-1 ring-indigo-100"><Icon className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black text-slate-900">{displayName(row)}</p>
                  <div className="flex flex-wrap gap-2 text-[10px] text-slate-500">
                    {kind === 'subcategories' ? <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-1.5 py-0.5 font-bold text-sky-700 ring-1 ring-sky-100"><FolderTree className="h-2.5 w-2.5" /> {row.category_id ? categoryName.get(row.category_id) ?? 'Uncategorised' : 'Uncategorised'}</span> : null}
                    {kind === 'stages' ? <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: row.color ?? '#6366f1' }} /> {row.color ?? '#6366f1'}</span> : null}
                    {kind === 'folders' ? <span>Parent: {row.parent_folder_id ? folderName.get(row.parent_folder_id) ?? '—' : 'Root'}{row.restricted ? ' · Restricted' : ''}</span> : null}
                    {kind !== 'stages' && kind !== 'folders' && kind !== 'subcategories' ? <span className="text-slate-400">{config.subtitle}</span> : null}
                  </div>
                </div>
                {canManage ? (
                  <div className="flex gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm">
                    <button type="button" onClick={() => openEdit(row)} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-indigo-500 hover:text-white" title="Edit"><Pencil className="h-3.5 w-3.5" /></button>
                    <button type="button" onClick={() => void remove(row)} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-rose-500 hover:text-white" title="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      {showForm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-indigo-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-4 text-white">
              <h2 className="text-sm font-black">{editing ? `Edit ${config.singular}` : `Add ${config.singular}`}</h2>
              <button type="button" onClick={() => setShowForm(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={(event) => void save(event)} className="space-y-3 p-5">
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Name *</span><input value={name} onChange={(event) => setName(event.target.value)} required className={inputClass} /></label>
              {kind === 'subcategories' ? <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Category *</span><select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} required className={inputClass}><option value="">Select category</option>{categories.map((category) => <option key={category.id} value={category.id}>{displayName(category)}</option>)}</select></label> : null}
              {kind === 'stages' ? <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Colour</span><div className="flex items-center gap-2"><input type="color" value={color} onChange={(event) => setColor(event.target.value)} className="h-9 w-14 rounded border border-slate-200 bg-white p-1" /><input value={color} onChange={(event) => setColor(event.target.value)} className={inputClass} /></div></label> : null}
              {kind === 'folders' ? <><label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Parent Folder</span><select value={parentFolderId} onChange={(event) => setParentFolderId(event.target.value)} className={inputClass}><option value="">Root folder</option>{folders.filter((folder) => folder.id !== editing?.id).map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select></label><label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={restricted} onChange={(event) => setRestricted(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-600" /> Restricted folder</label></> : null}
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button><button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-black text-white shadow disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Save</button></div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
