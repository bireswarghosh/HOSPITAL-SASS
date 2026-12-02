'use client'

import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, Share2, Trash2 } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type SocialLink = {
  id: number
  platform_name: string
  platform_url: string
  icon_name: string | null
  is_active: number | null
  sort_order: number | null
}

const EMPTY_FORM = { platform_name: '', platform_url: '', icon_name: '', is_active: 1, sort_order: 0 }

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'
const labelClass = 'mb-1 block text-[11px] font-bold tracking-wide text-slate-500 uppercase'

export default function SocialMediaSettings() {
  const [links, setLinks] = useState<SocialLink[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [showForm, setShowForm] = useState(false)
  const [editItem, setEditItem] = useState<SocialLink | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const r = await fetch('/api/social-media', { cache: 'no-store' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to load social links')
      setLinks((r.data ?? []) as SocialLink[])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load social links')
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
    setShowForm(true)
  }

  const openEdit = (l: SocialLink) => {
    setEditItem(l)
    setForm({
      platform_name: l.platform_name ?? '',
      platform_url: l.platform_url ?? '',
      icon_name: l.icon_name ?? '',
      is_active: l.is_active ?? 1,
      sort_order: l.sort_order ?? 0,
    })
    setShowForm(true)
  }

  const resetForm = () => {
    setForm(EMPTY_FORM)
    setShowForm(false)
    setEditItem(null)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const url = editItem ? `/api/social-media/${editItem.id}` : '/api/social-media'
      const r = await fetch(url, {
        method: editItem ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to save link')
      setNotice(editItem ? 'Social link updated successfully' : 'Social link added successfully')
      resetForm()
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save link')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (l: SocialLink) => {
    if (!(await swalConfirm(`Delete ${l.platform_name || 'this link'}?`))) return
    setError(null)
    setNotice(null)
    try {
      const r = await fetch(`/api/social-media/${l.id}`, { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to delete link')
      setNotice('Social link deleted successfully')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete link')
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
            <Share2 className="h-4 w-4" />
          </span>
          <h2 className="min-w-0 flex-1 text-[11px] font-black tracking-wider text-white uppercase">
            Social Media Links
            <span className="ml-2 rounded-md bg-white/20 px-1.5 py-0.5 text-[10px]">{links.length}</span>
          </h2>
          <button
            onClick={() => (showForm ? resetForm() : openAdd())}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 px-3 py-1.5 text-xs font-black text-white shadow transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <Plus className="h-3.5 w-3.5" /> {showForm ? 'Close Form' : 'Add New Link'}
          </button>
        </div>

        <div className="p-4">
          {showForm ? (
            <form onSubmit={save} className="mb-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
              <h3 className="text-[11px] font-black tracking-wider text-indigo-900 uppercase">
                {editItem ? 'Edit Social Link' : 'Add New Social Link'}
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className={labelClass}>Platform Name <span className="text-red-500">*</span></span>
                  <input
                    value={form.platform_name}
                    onChange={(e) => setForm({ ...form, platform_name: e.target.value })}
                    maxLength={100}
                    placeholder="e.g. Facebook, Instagram, YouTube"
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
                <span className={labelClass}>Platform URL <span className="text-red-500">*</span></span>
                <input
                  value={form.platform_url}
                  onChange={(e) => setForm({ ...form, platform_url: e.target.value })}
                  maxLength={500}
                  placeholder="https://..."
                  inputMode="url"
                  className={inputClass}
                />
              </label>
              <label className="mt-3 block">
                <span className={labelClass}>Icon Name (optional)</span>
                <input
                  value={form.icon_name}
                  onChange={(e) => setForm({ ...form, icon_name: e.target.value })}
                  maxLength={100}
                  placeholder="e.g. facebook, instagram, youtube"
                  className={inputClass}
                />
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
                  {saving ? (editItem ? 'Updating…' : 'Adding…') : editItem ? 'Update Link' : 'Add Link'}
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
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : links.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
              <p className="text-sm font-bold text-slate-600">No social links yet. Add your first one!</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
              {links.map((l) => (
                <li key={l.id} className="flex items-center gap-3 bg-white px-4 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Share2 className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-black text-slate-800">{l.platform_name}</span>
                    <span className="block truncate text-xs text-slate-400">{l.platform_url}</span>
                  </span>
                  <span className="hidden text-[11px] font-semibold text-slate-400 tabular-nums sm:block">
                    Order: {l.sort_order ?? 0}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${l.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    {l.is_active ? 'Active' : 'Inactive'}
                  </span>
                  <span className="flex gap-1.5">
                    <button
                      onClick={() => openEdit(l)}
                      title="Edit"
                      className="rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 p-1.5 text-white shadow transition-all hover:brightness-110"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => void remove(l)}
                      title="Delete"
                      className="rounded-lg bg-gradient-to-r from-red-500 to-rose-500 p-1.5 text-white shadow transition-all hover:brightness-110"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
