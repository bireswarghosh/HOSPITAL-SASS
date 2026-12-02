'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { PencilLine, Plus, ShieldCheck, UserX, X } from 'lucide-react'
import { Card } from '@/components/saas-admin/ui'
import { OPERATOR_ACCESS_SECTIONS } from '@/lib/operator-access'
import { swalConfirm } from '@/lib/swal'

type RoleRow = {
  id: number
  name: string
  permissions: string | null
  is_active: boolean
  holders: number
  protected?: boolean
}

function sectionKeys(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : []
  } catch {
    return []
  }
}

export default function OperatorRolesManager({ canManage }: { canManage: boolean }) {
  const [roles, setRoles] = useState<RoleRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)
  const [renamingId, setRenamingId] = useState<number | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [editing, setEditing] = useState<RoleRow | null>(null)
  const [draftSections, setDraftSections] = useState<string[]>([])
  const router = useRouter()

  const fetchRoles = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/saas-admin/roles').then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Failed to load roles')
      setRoles(res.data || [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load roles')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchRoles()
  }, [fetchRoles])

  const openSections = (role: RoleRow) => {
    setEditing(role)
    setDraftSections(sectionKeys(role.permissions))
    setError(null)
  }

  const toggleSection = (key: string) => {
    setDraftSections((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))
  }

  async function mutate(url: string, options: RequestInit, okMessage: string) {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch(url, options).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Request failed')
      setNotice(res.message || okMessage)
      await fetchRoles()
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }

  const handleCreate = () => {
    const name = newName.trim()
    if (!name || busy) return
    void mutate(
      '/api/saas-admin/roles',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) },
      'Role created'
    ).then(() => setNewName(''))
  }

  const handleRename = (role: RoleRow) => {
    const name = renameDraft.trim()
    if (!name || busy) return
    void mutate(
      `/api/saas-admin/roles/${role.id}`,
      { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) },
      'Role renamed'
    ).then(() => {
      setRenamingId(null)
      setRenameDraft('')
    })
  }

  const handleSaveSections = () => {
    if (!editing || busy) return
    void mutate(
      `/api/saas-admin/roles/${editing.id}`,
      { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ permissions: draftSections }) },
      'Access updated — every holder sees it immediately'
    ).then(() => setEditing(null))
  }

  const handleDelete = async (role: RoleRow) => {
    if (
      !(await swalConfirm(
        role.holders > 0
          ? `Delete role "${role.name}"? ${role.holders} operator${role.holders === 1 ? '' : 's'} holding it will keep their current access frozen.`
          : `Delete role "${role.name}"?`
      ))
    ) {
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch(`/api/saas-admin/roles/${role.id}`, { method: 'DELETE' }).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Failed to delete role')
      setNotice(res.message || 'Role deleted')
      await fetchRoles()
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete role')
    } finally {
      setBusy(false)
    }
  }

  const selectedCount = useMemo(() => draftSections.length, [draftSections])

  return (
    <Card
      title="Platform roles"
      icon={<ShieldCheck className="h-4 w-4" />}
      badge={`${roles.length} roles`}
    >
      {error ? <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{error}</p> : null}
      {notice && !error ? <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">{notice}</p> : null}

      {canManage ? (
        <div className="mb-3 flex gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                handleCreate()
              }
            }}
            placeholder="New role name, e.g. Billing auditor"
            maxLength={50}
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-[13px] font-medium text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
          />
          <button
            onClick={handleCreate}
            disabled={busy || !newName.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2 text-xs font-black text-white shadow-md transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
          >
            <Plus size={14} aria-hidden /> Add role
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : roles.length === 0 ? (
        <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-[13px] font-medium text-slate-500">
          No roles yet.
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {roles.map((r) => {
            const sections = sectionKeys(r.permissions)
            return (
              <div
                key={r.id}
                className="flex min-w-0 flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-3 transition-colors hover:border-indigo-200 hover:bg-indigo-50/40"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-xs font-black text-white shadow-sm">
                    {r.name.slice(0, 2).toUpperCase()}
                  </span>
                  {renamingId === r.id ? (
                    <input
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleRename(r)
                        }
                        if (e.key === 'Escape') {
                          setRenamingId(null)
                          setRenameDraft('')
                        }
                      }}
                      maxLength={50}
                      autoFocus
                      className="min-w-0 flex-1 rounded-lg border border-indigo-300 bg-white px-2 py-1 text-[13px] font-bold text-slate-900 outline-none focus:ring-4 focus:ring-indigo-100"
                    />
                  ) : (
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-black text-slate-900" title={r.name}>
                        {r.name}
                        {r.protected ? <span className="ml-1.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-black uppercase text-emerald-700">core</span> : null}
                      </span>
                      <span className="block text-[11px] font-semibold text-slate-400">
                        {r.holders} holder{r.holders === 1 ? '' : 's'} · {sections.length}/{OPERATOR_ACCESS_SECTIONS.length} sections
                      </span>
                    </span>
                  )}
                </div>
                {canManage && !r.protected ? (
                  renamingId === r.id ? (
                    <span className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleRename(r)}
                        disabled={busy || !renameDraft.trim()}
                        className="flex-1 rounded-lg bg-emerald-500 py-1.5 text-[11px] font-black text-white transition-all hover:brightness-110 disabled:opacity-60"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => {
                          setRenamingId(null)
                          setRenameDraft('')
                        }}
                        className="flex-1 rounded-lg bg-slate-200 py-1.5 text-[11px] font-black text-slate-600 transition-all hover:bg-slate-300"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <span className="flex flex-col gap-1.5">
                      <button
                        onClick={() => openSections(r)}
                        className="rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-500 py-1.5 text-[11px] font-black text-white shadow-sm transition-all hover:brightness-110"
                      >
                        Sidebar access ({sections.length})
                      </button>
                      <span className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            setRenamingId(r.id)
                            setRenameDraft(r.name)
                            setError(null)
                          }}
                          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-indigo-50 py-1.5 text-[11px] font-black text-indigo-500 transition-all hover:bg-indigo-600 hover:text-white"
                        >
                          <PencilLine size={13} aria-hidden /> Rename
                        </button>
                        <button
                          onClick={() => void handleDelete(r)}
                          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-red-50 py-1.5 text-[11px] font-black text-red-500 transition-all hover:bg-red-500 hover:text-white"
                        >
                          <UserX size={13} aria-hidden /> Delete
                        </button>
                      </span>
                    </span>
                  )
                ) : (
                  <span className="text-[11px] font-semibold text-slate-400">
                    {r.protected ? 'Full-access anchor — cannot be changed.' : 'Managed by a super admin.'}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      )}

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setEditing(null)} />
          <div className="relative flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-indigo-600 to-cyan-500 px-5 py-3">
              <h2 className="truncate text-sm font-black text-white">
                Sidebar access — “{editing.name}”
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-full p-1 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
                aria-label="Close"
              >
                <X size={16} aria-hidden />
              </button>
            </div>
            <p className="border-b border-slate-100 px-5 py-2.5 text-[11px] font-semibold text-slate-500">
              {selectedCount} of {OPERATOR_ACCESS_SECTIONS.length} sections · applies to every holder immediately on save.
            </p>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-5 py-3">
              {OPERATOR_ACCESS_SECTIONS.map((s) => {
                const checked = draftSections.includes(s.key)
                return (
                  <label
                    key={s.key}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-all ${
                      checked ? 'border-indigo-300 bg-indigo-50' : 'border-slate-100 bg-white hover:border-indigo-200 hover:bg-indigo-50/40'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSection(s.key)}
                      className="h-4 w-4 shrink-0 cursor-pointer accent-indigo-600"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-bold text-slate-900">{s.label}</span>
                      <span className="block truncate text-[11px] font-medium text-slate-400">{s.description}</span>
                    </span>
                  </label>
                )
              })}
            </div>
            <div className="flex gap-2 border-t border-slate-100 px-5 py-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-[13px] font-bold text-slate-600 transition-all hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSections}
                disabled={busy}
                className="flex-1 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 py-2.5 text-[13px] font-black text-white shadow-md transition-all hover:brightness-110 disabled:opacity-60"
              >
                {busy ? 'Saving…' : `Save (${selectedCount})`}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </Card>
  )
}
