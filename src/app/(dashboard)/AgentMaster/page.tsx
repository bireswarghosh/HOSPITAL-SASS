'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Ban,
  CheckCircle2,
  Eye,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Trophy,
  UserCog,
  X,
} from 'lucide-react'

type Agent = {
  AgentId: number
  Agent: string | null
  ShortName: string | null
  Phone: string | null
  EmailId: string | null
  Add1: string | null
  Add2: string | null
  Add3: string | null
  Commission: string | null
  Active: number | null
}

type FormState = {
  Agent: string
  ShortName: string
  Phone: string
  EmailId: string
  Add1: string
  Add2: string
  Add3: string
  Commission: string
}

const EMPTY: FormState = {
  Agent: '',
  ShortName: '',
  Phone: '',
  EmailId: '',
  Add1: '',
  Add2: '',
  Add3: '',
  Commission: '',
}

type Summary = {
  counts: { total: number; active: number; inactive: number }
  topPerformers: {
    AgentId: number
    Agent: string | null
    Active: number | null
    cases: number
    gross: number
  }[]
}

const COMMISSION_CODES = ['C', 'G'] as const
const PAGE_SIZE = 20
const TOP_N = 5

export default function AgentMasterPage() {
  const [rows, setRows] = useState<Agent[]>([])
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [mode, setMode] = useState<'add' | 'edit' | 'view'>('add')
  const [editing, setEditing] = useState<Agent | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY)
  const [formError, setFormError] = useState<string | null>(null)

  const [confirmDelete, setConfirmDelete] = useState<Agent | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [summaryError, setSummaryError] = useState<string | null>(null)

  const load = useCallback(
    async (pageNum: number, q: string, inactive: boolean, signal?: AbortSignal) => {
      const params = new URLSearchParams({
        page: String(pageNum),
        limit: String(PAGE_SIZE),
        status: inactive ? 'inactive' : 'active',
      })
      if (q.trim()) params.set('search', q.trim())
      const r = await fetch(`/api/agents?${params}`, { signal }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to fetch agents')
      setRows(r.data ?? [])
      setPage(r.pagination?.page ?? pageNum)
      setTotalPages(r.pagination?.totalPages ?? 1)
      setTotal(r.pagination?.total ?? 0)
    },
    []
  )

  const loadSummary = useCallback(async (signal?: AbortSignal) => {
    const r = await fetch(`/api/agents/summary?limit=${TOP_N}`, { signal }).then((x) => x.json())
    if (!r.success) throw new Error(r.message || 'Failed to load summary')
    setSummary({ counts: r.counts, topPerformers: r.topPerformers ?? [] })
    setSummaryError(null)
  }, [])

  useEffect(() => {
    const ctrl = new AbortController()
    void (async () => {
      try {
        await loadSummary(ctrl.signal)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setSummaryError((e as Error).message)
      }
    })()
    return () => ctrl.abort()
  }, [loadSummary])

  useEffect(() => {
    const ctrl = new AbortController()
    void (async () => {
      setLoading(true)
      try {
        await load(page, search, showInactive, ctrl.signal)
        setError(null)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError((e as Error).message)
      } finally {
        setLoading(false)
      }
    })()
    return () => ctrl.abort()
  }, [load, page, search, showInactive])

  const handleSearch = () => {
    setPage(1)
    setSearch(searchInput.trim())
  }

  const handleClearSearch = () => {
    setSearchInput('')
    setSearch('')
    setPage(1)
  }

  const openDrawer = (type: 'add' | 'edit' | 'view', agent?: Agent) => {
    setMode(type)
    setEditing(agent ?? null)
    setForm(
      agent
        ? {
            Agent: agent.Agent ?? '',
            ShortName: agent.ShortName ?? '',
            Phone: agent.Phone ?? '',
            EmailId: agent.EmailId ?? '',
            Add1: agent.Add1 ?? '',
            Add2: agent.Add2 ?? '',
            Add3: agent.Add3 ?? '',
            Commission: agent.Commission ?? '',
          }
        : EMPTY
    )
    setFormError(null)
    setDrawerOpen(true)
  }

  const closeDrawer = () => {
    setDrawerOpen(false)
    setEditing(null)
    setFormError(null)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.Agent.trim()) {
      setFormError('Agent name is required')
      return
    }
    setBusy(true)
    setFormError(null)
    try {
      const payload = { ...form, Agent: form.Agent.trim() }
      const r =
        mode === 'edit' && editing
          ? await fetch(`/api/agents/${editing.AgentId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            }).then((x) => x.json())
          : await fetch('/api/agents', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            }).then((x) => x.json())

      if (r.success) {
        setNotice(r.message ?? 'Agent saved successfully')
        closeDrawer()
        await load(page, search, showInactive)
      } else {
        setFormError(r.message || r.error || 'Failed to save agent')
      }
    } catch {
      setFormError('Failed to save agent')
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    setBusy(true)
    setDeleteError(null)
    try {
      const r = await fetch(`/api/agents/${confirmDelete.AgentId}`, { method: 'DELETE' }).then((x) =>
        x.json()
      )
      if (r.success) {
        setNotice('Agent deleted successfully')
        setConfirmDelete(null)
        await load(page, search, showInactive)
      } else {
        setDeleteError(r.message || 'Failed to delete agent')
      }
    } catch {
      setDeleteError('Failed to delete agent')
    } finally {
      setBusy(false)
    }
  }

  const handleToggle = async (agent: Agent) => {
    setBusy(true)
    setError(null)
    try {
      const r = await fetch(`/api/agents/${agent.AgentId}/toggle-status`, { method: 'PATCH' }).then(
        (x) => x.json()
      )
      if (r.success) {
        setNotice(r.message)
        await load(page, search, showInactive)
      } else {
        setError(r.message || 'Failed to change status')
      }
    } catch {
      setError('Failed to change status')
    } finally {
      setBusy(false)
    }
  }

  const readOnly = mode === 'view'
  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  return (
    <div className="space-y-4" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <Banner tone="error" onClose={() => setError(null)}>
          {error}
        </Banner>
      )}
      {notice && (
        <Banner tone="ok" onClose={() => setNotice(null)}>
          {notice}
        </Banner>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Agents"
          value={summary?.counts.total}
          icon={<UserCog className="h-5 w-5" />}
          tone="indigo"
        />
        <StatCard
          label="Active"
          value={summary?.counts.active}
          icon={<CheckCircle2 className="h-5 w-5" />}
          tone="emerald"
          onClick={() => {
            setShowInactive(false)
            setPage(1)
          }}
          active={!showInactive}
        />
        <StatCard
          label="Inactive"
          value={summary?.counts.inactive}
          icon={<Ban className="h-5 w-5" />}
          tone="slate"
          onClick={() => {
            setShowInactive(true)
            setPage(1)
          }}
          active={showInactive}
        />
        <StatCard
          label="Top Performer Sales"
          value={summary?.topPerformers[0] ? compact(summary.topPerformers[0].gross) : undefined}
          hint={summary?.topPerformers[0]?.Agent?.trim() || undefined}
          icon={<Trophy className="h-5 w-5" />}
          tone="amber"
        />
      </div>

      {summaryError && (
        <Banner tone="error" onClose={() => setSummaryError(null)}>
          {summaryError}
        </Banner>
      )}

      {/* High performers */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-500" />
          <h2 className="text-sm font-black uppercase tracking-wide text-slate-600">
            High Performing Agents
          </h2>
          <span className="text-[11px] text-slate-400">top {TOP_N} by total gross sales</span>
        </div>

        {!summary ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {Array.from({ length: TOP_N }).map((_, i) => (
              <div key={i} className="h-[86px] animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : summary.topPerformers.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">
            No agent has recorded sales yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {summary.topPerformers.map((a, i) => (
              <button
                key={a.AgentId}
                onClick={() => {
                  setSearchInput(a.Agent?.trim() ?? '')
                  setSearch(a.Agent?.trim() ?? '')
                  setPage(1)
                }}
                title={`Show ${a.Agent}`}
                className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md"
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-black ${
                    i === 0
                      ? 'bg-amber-100 text-amber-700'
                      : i === 1
                        ? 'bg-slate-200 text-slate-600'
                        : i === 2
                          ? 'bg-orange-100 text-orange-700'
                          : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-slate-800 group-hover:text-amber-700">
                    {a.Agent?.trim() || `#${a.AgentId}`}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-400">
                    {a.cases.toLocaleString('en-IN')} case(s)
                    {a.Active === 1 ? '' : ' · inactive'}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-black text-emerald-600">
                    {compact(a.gross)}
                  </span>
                  <span className="block text-[10px] uppercase text-slate-400">gross</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Toolbar */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-indigo-100/70 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg">
              <UserCog className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight">👤 Agent Master</h1>
              <p className="text-xs text-slate-500">
                {loading ? 'Loading…' : `${total} ${showInactive ? 'inactive' : 'active'} agent(s)`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSearch()
                }}
                placeholder="Search Agent..."
                className="w-60 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <button
              onClick={handleSearch}
              title="Search"
              className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50"
            >
              <Search className="h-4 w-4" />
            </button>
            {search && (
              <button
                onClick={handleClearSearch}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Clear
              </button>
            )}
            <button
              onClick={() => {
                setShowInactive((v) => !v)
                setPage(1)
              }}
              className={`rounded-xl px-3 py-2 text-xs font-bold ${
                showInactive
                  ? 'border border-slate-300 bg-slate-100 text-slate-700'
                  : 'border border-amber-300 bg-amber-50 text-amber-700'
              }`}
            >
              {showInactive ? 'Show Active' : 'Show Inactive'}
            </button>
            <button
              onClick={() => {
                setError(null)
                setNotice(null)
                load(page, search, showInactive).catch(() => {})
              }}
              title="Refresh"
              disabled={loading || busy}
              className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50 disabled:opacity-40"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              onClick={() => openDrawer('add')}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="max-h-[60vh] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 z-10 bg-white">
              <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3 w-16">Sl</th>
                <th className="px-4 py-3">Agent Name</th>
                <th className="px-4 py-3">Short Name</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center w-[130px]">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    No data
                  </td>
                </tr>
              ) : (
                rows.map((a, i) => (
                  <tr key={a.AgentId} className="border-b border-slate-100 hover:bg-indigo-50/40">
                    <td className="px-4 py-3 text-slate-500">{(page - 1) * PAGE_SIZE + i + 1}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800">{a.Agent || '-'}</td>
                    <td className="px-4 py-3 text-slate-600">{a.ShortName || '-'}</td>
                    <td className="px-4 py-3 text-slate-600">{a.Phone || '-'}</td>
                    <td className="px-4 py-3 text-slate-600">{a.EmailId || '-'}</td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => handleToggle(a)}
                        disabled={busy}
                        title={a.Active === 1 ? 'Deactivate' : 'Activate'}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition disabled:opacity-40 ${
                          a.Active === 1 ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                            a.Active === 1 ? 'translate-x-5' : 'translate-x-0.5'
                          }`}
                        />
                        <span className="sr-only">{a.Active === 1 ? 'Active' : 'Inactive'}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <IconBtn
                          onClick={() => openDrawer('view', a)}
                          disabled={busy}
                          title="View"
                          className="border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </IconBtn>
                        <IconBtn
                          onClick={() => openDrawer('edit', a)}
                          disabled={busy}
                          title="Edit"
                          className="border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                        >
                          <PencilLine className="h-3.5 w-3.5" />
                        </IconBtn>
                        <IconBtn
                          onClick={() => {
                            setConfirmDelete(a)
                            setDeleteError(null)
                          }}
                          disabled={busy}
                          title="Delete"
                          className="border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </IconBtn>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <PagerBtn disabled={page === 1 || loading} onClick={() => setPage((p) => p - 1)}>
            Prev
          </PagerBtn>
          <span className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600">
            {page} / {totalPages}
          </span>
          <PagerBtn
            disabled={page === totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </PagerBtn>
        </div>
      )}

      {/* Add / edit / view drawer */}
      {drawerOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm" onClick={closeDrawer} />
          <div className="fixed right-0 top-0 z-50 flex h-full w-full max-w-[560px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">
                👤 {mode === 'add' ? 'Add Agent' : mode === 'edit' ? 'Edit Agent' : 'View Agent'}
              </h3>
              <button onClick={closeDrawer} className="rounded-lg p-1 text-white/70 hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-4 overflow-auto p-6">
                {formError && (
                  <Banner tone="error" onClose={() => setFormError(null)}>
                    {formError}
                  </Banner>
                )}

                <Field label="Agent Name" required>
                  <input value={form.Agent} onChange={set('Agent')} disabled={readOnly} autoFocus={!readOnly} />
                </Field>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Short Name">
                    <input value={form.ShortName} onChange={set('ShortName')} disabled={readOnly} />
                  </Field>
                  <Field label="Phone">
                    <input value={form.Phone} onChange={set('Phone')} disabled={readOnly} />
                  </Field>
                </div>

                <Field label="Email">
                  <input type="email" value={form.EmailId} onChange={set('EmailId')} disabled={readOnly} />
                </Field>

                <Field label="Address 1">
                  <input value={form.Add1} onChange={set('Add1')} disabled={readOnly} />
                </Field>
                <Field label="Address 2">
                  <input value={form.Add2} onChange={set('Add2')} disabled={readOnly} />
                </Field>
                <Field label="Address 3">
                  <input value={form.Add3} onChange={set('Add3')} disabled={readOnly} />
                </Field>

                <Field label="Commission">
                  <select value={form.Commission} onChange={set('Commission')} disabled={readOnly}>
                    <option value="">--none--</option>
                    {COMMISSION_CODES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              {!readOnly && (
                <div className="flex gap-3 border-t border-slate-200 p-4">
                  <button
                    type="button"
                    onClick={closeDrawer}
                    className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {busy ? 'Saving…' : 'Save'}
                  </button>
                </div>
              )}
            </form>
          </div>
        </>
      )}

      {/* Delete confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="absolute inset-0" onClick={() => !busy && setConfirmDelete(null)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-[#0a1735] px-5 py-3.5 text-white">
              <h3 className="text-base font-black">🗑️ Delete?</h3>
              <button
                onClick={() => !busy && setConfirmDelete(null)}
                className="rounded-lg p-1 text-white/70 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-center">
              <p className="text-sm text-slate-600">
                Are you sure you want to delete{' '}
                <span className="font-bold text-slate-900">“{confirmDelete.Agent}”</span>?
              </p>
              {deleteError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-left text-xs font-semibold text-red-600">
                  {deleteError}
                </div>
              )}
            </div>
            <div className="flex gap-3 border-t border-slate-200 p-4">
              <button
                onClick={() => !busy && setConfirmDelete(null)}
                disabled={busy}
                className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={busy}
                className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {busy ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      <p className="text-[11px] text-slate-400">
        Agents linked to sales or commission history cannot be deleted — deactivate them instead.
      </p>
    </div>
  )
}

/* ---------- small local pieces ---------- */

/** 2.2 Cr / 45.6 L / 12.3 K — Indian numbering, which is what the ledger uses. */
function compact(n: number): string {
  if (!Number.isFinite(n)) return '-'
  if (n >= 1e7) return `${(n / 1e7).toFixed(2)} Cr`
  if (n >= 1e5) return `${(n / 1e5).toFixed(1)} L`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)} K`
  return n.toLocaleString('en-IN')
}

const TONES = {
  indigo: 'from-indigo-500 to-violet-600',
  emerald: 'from-emerald-500 to-teal-600',
  slate: 'from-slate-400 to-slate-500',
  amber: 'from-amber-400 to-orange-500',
} as const

function StatCard({
  label,
  value,
  hint,
  icon,
  tone,
  onClick,
  active,
}: {
  label: string
  value: number | string | undefined
  hint?: string
  icon: React.ReactNode
  tone: keyof typeof TONES
  onClick?: () => void
  active?: boolean
}) {
  const body = (
    <>
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-white shadow ${TONES[tone]}`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
          {label}
        </span>
        {value === undefined ? (
          <span className="mt-1 block h-6 w-14 animate-pulse rounded bg-slate-100" />
        ) : (
          <span className="block truncate text-xl font-black leading-tight text-slate-800">
            {value}
          </span>
        )}
        {hint && <span className="block truncate text-[11px] text-slate-400">{hint}</span>}
      </span>
    </>
  )

  const cls = `flex w-full items-center gap-3 rounded-2xl border bg-white p-4 text-left shadow-sm transition ${
    onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md' : ''
  } ${active ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-slate-200'}`

  return onClick ? (
    <button onClick={onClick} className={cls}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  )
}

function Banner({
  tone,
  children,
  onClose,
}: {
  tone: 'error' | 'ok'
  children: React.ReactNode
  onClose: () => void
}) {
  const cls =
    tone === 'error'
      ? 'border-red-200 bg-red-50 text-red-600'
      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
  return (
    <div className={cls}>
      <div className="flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm font-semibold">
        <span>{children}</span>
        <button onClick={onClose} className="rounded-lg p-1 hover:bg-black/5">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

function Field({
  label,
  required,
  children,
}: {
  label: string
  required?: boolean
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
        {label} {required && <span className="text-red-500">*</span>}
      </span>
      <span className="mt-1 block [&_input]:w-full [&_input]:rounded-lg [&_input]:border [&_input]:border-slate-300 [&_input]:bg-white [&_input]:px-3 [&_input]:py-2 [&_input]:text-sm [&_input]:outline-none [&_input]:focus:border-indigo-400 [&_input]:focus:ring-2 [&_input]:focus:ring-indigo-100 [&_input]:disabled:bg-slate-100 [&_select]:w-full [&_select]:rounded-lg [&_select]:border [&_select]:border-slate-300 [&_select]:bg-white [&_select]:px-3 [&_select]:py-2 [&_select]:text-sm [&_select]:outline-none [&_select]:disabled:bg-slate-100">
        {children}
      </span>
    </label>
  )
}

function IconBtn({
  children,
  title,
  onClick,
  disabled,
  className,
}: {
  children: React.ReactNode
  title: string
  onClick: () => void
  disabled?: boolean
  className: string
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={`rounded-lg border p-1.5 disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  )
}

function PagerBtn({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
    >
      {children}
    </button>
  )
}
