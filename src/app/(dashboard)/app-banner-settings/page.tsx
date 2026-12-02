'use client'

import { useCallback, useEffect, useState } from 'react'
import { Image as ImageIcon, Pencil, Plus, Trash2 } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Banner = {
  id: number
  title: string | null
  description: string | null
  image_url: string | null
  is_active: number | null
  sort_order: number | null
}

const EMPTY_FORM = { title: '', description: '', is_active: 1, sort_order: 0 }

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'
const labelClass = 'mb-1 block text-[11px] font-bold tracking-wide text-slate-500 uppercase'

export default function AppBannerSettingsPage() {
  const [banners, setBanners] = useState<Banner[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [showForm, setShowForm] = useState(false)
  const [editItem, setEditItem] = useState<Banner | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const r = await fetch('/api/app-banners', { cache: 'no-store' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to load banners')
      setBanners((r.data ?? []) as Banner[])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load banners')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const openAdd = () => {
    setEditItem(null)
    setForm(EMPTY_FORM)
    setFile(null)
    setShowForm(true)
  }

  const openEdit = (b: Banner) => {
    setEditItem(b)
    setForm({
      title: b.title ?? '',
      description: b.description ?? '',
      is_active: b.is_active ?? 1,
      sort_order: b.sort_order ?? 0,
    })
    setFile(null)
    setShowForm(true)
  }

  const resetForm = () => {
    setForm(EMPTY_FORM)
    setFile(null)
    setShowForm(false)
    setEditItem(null)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editItem && !file) {
      setError('Please select a banner image')
      return
    }
    if (saving) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const fd = new FormData()
      fd.append('title', form.title)
      fd.append('description', form.description)
      fd.append('is_active', String(form.is_active))
      fd.append('sort_order', String(form.sort_order))
      if (file) fd.append('banner_image', file)
      const url = editItem ? `/api/app-banners/${editItem.id}` : '/api/app-banners'
      const r = await fetch(url, { method: editItem ? 'PUT' : 'POST', body: fd }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to save banner')
      setNotice(editItem ? 'Banner updated successfully' : 'Banner uploaded successfully')
      resetForm()
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save banner')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (b: Banner) => {
    if (!(await swalConfirm('Are you sure you want to delete this banner?'))) return
    setError(null)
    setNotice(null)
    try {
      const r = await fetch(`/api/app-banners/${b.id}`, { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to delete banner')
      setNotice('Banner deleted successfully')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete banner')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg px-2 hover:bg-red-100">✕</button>
        </div>
      ) : null}
      {notice ? (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">
          {notice}
          <button onClick={() => setNotice(null)} className="rounded-lg px-2 hover:bg-emerald-100">✕</button>
        </div>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 bg-gradient-to-r from-slate-800 to-slate-700 px-4 py-3">
          <span className="rounded-lg bg-white/20 p-1.5 text-white">
            <ImageIcon className="h-4 w-4" />
          </span>
          <h1 className="min-w-0 flex-1 text-[11px] font-black tracking-wider text-white uppercase">
            App Banner / Slider Management
            <span className="ml-2 rounded-md bg-white/20 px-1.5 py-0.5 text-[10px]">{banners.length}</span>
          </h1>
          <button
            onClick={() => (showForm ? resetForm() : openAdd())}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 px-3 py-1.5 text-xs font-black text-white shadow transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <Plus className="h-3.5 w-3.5" /> {showForm ? 'Close Form' : 'Add New Banner'}
          </button>
        </div>

        <div className="p-4">
          {showForm ? (
            <form onSubmit={save} className="mb-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
              <h2 className="text-[11px] font-black tracking-wider text-indigo-900 uppercase">
                {editItem ? 'Edit Banner' : 'Add New Banner'}
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className={labelClass}>Title</span>
                  <input
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    maxLength={255}
                    placeholder="Banner title"
                    className={inputClass}
                  />
                </label>
                <label className="block">
                  <span className={labelClass}>Sort Order</span>
                  <input
                    type="number"
                    min={0}
                    value={form.sort_order}
                    onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })}
                    className={inputClass}
                  />
                </label>
              </div>
              <label className="mt-3 block">
                <span className={labelClass}>Description</span>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={3}
                  placeholder="Banner description"
                  className={`${inputClass} resize-y`}
                />
              </label>
              <label className="mt-3 block">
                <span className={labelClass}>Banner Image {!editItem ? <span className="text-red-500">*</span> : '(leave empty to keep current)'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-indigo-600 hover:file:bg-indigo-100"
                />
                <span className="mt-1 block text-[11px] font-semibold text-slate-400">Recommended size: 1200x400px, Max size: 5MB</span>
              </label>
              <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-600">
                <input
                  type="checkbox"
                  checked={form.is_active === 1}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked ? 1 : 0 })}
                  className="h-4 w-4 accent-indigo-600"
                />
                Active
              </label>
              <div className="mt-3 flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-4 py-2.5 text-sm font-black text-white shadow-md transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
                >
                  {saving ? (editItem ? 'Updating…' : 'Uploading…') : editItem ? 'Update Banner' : 'Upload Banner'}
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : null}

          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-64 animate-pulse rounded-2xl bg-slate-100" />
              ))}
            </div>
          ) : banners.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
              <p className="text-sm font-bold text-slate-600">No banners found. Add your first banner!</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {banners.map((b) => (
                <article key={b.id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
                  {b.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={b.image_url} alt={b.title ?? 'Banner'} className="h-48 w-full object-cover" />
                  ) : (
                    <div className="flex h-48 w-full items-center justify-center bg-slate-100 text-slate-300">
                      <ImageIcon className="h-10 w-10" />
                    </div>
                  )}
                  <div className="p-3.5">
                    <h3 className="truncate text-sm font-black text-slate-800">{b.title || 'Untitled'}</h3>
                    {b.description ? (
                      <p className="mt-0.5 line-clamp-2 min-h-8 text-xs text-slate-500">{b.description}</p>
                    ) : null}
                    <div className="mt-2.5 flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                        Order: {b.sort_order ?? 0}{' '}
                        <span className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${b.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                          {b.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </span>
                      <span className="flex gap-1.5">
                        <button
                          onClick={() => openEdit(b)}
                          title="Edit"
                          className="rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 p-1.5 text-white shadow transition-all hover:brightness-110"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => void remove(b)}
                          title="Delete"
                          className="rounded-lg bg-gradient-to-r from-red-500 to-rose-500 p-1.5 text-white shadow transition-all hover:brightness-110"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
