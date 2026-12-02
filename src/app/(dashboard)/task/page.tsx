'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Crown,
  Eye,
  ListTodo,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { TASK_PRIORITIES, TASK_STATUSES } from '@/lib/task-constants'
import { swalConfirm, swalError } from '@/lib/swal'

type Task = {
  id: number
  title: string
  description: string | null
  status: string
  priority: string
  assigned_to: number | null
  assignee: string
  creator: string
  created_by: number | null
  assignedByOther: boolean
  assignedByAdmin: boolean
  start_date: string | null
  due_date: string | null
  created_at: string
  updated_at: string
}

type TeamMember = { id: number; name: string }
type Scope = 'all' | 'mine' | 'pending' | 'created'
type Mode = 'add' | 'edit' | 'view'

type FormState = {
  title: string
  description: string
  assignedTo: string
  status: string
  priority: string
  startDate: string
  dueDate: string
}

const EMPTY_FORM: FormState = {
  title: '',
  description: '',
  assignedTo: '',
  status: 'pending',
  priority: 'medium',
  startDate: '',
  dueDate: '',
}

const SCOPES: { id: Scope; label: string }[] = [
  { id: 'all', label: 'All Tasks' },
  { id: 'mine', label: 'My Tasks' },
  { id: 'pending', label: 'Pending' },
  { id: 'created', label: 'Created by Me' },
]

const STATUS_LABEL: Record<string, string> = {
  'not-started': 'Not Started',
  pending: 'Pending',
  'on-hold': 'On Hold',
  'in-progress': 'In Progress',
  completed: 'Completed',
}

const PRIORITY_LABEL: Record<string, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}

function statusPill(status: string): string {
  switch (status) {
    case 'completed':
      return 'bg-emerald-100 text-emerald-700'
    case 'in-progress':
      return 'bg-sky-100 text-sky-700'
    case 'on-hold':
      return 'bg-amber-100 text-amber-700'
    case 'pending':
      return 'bg-orange-100 text-orange-700'
    default:
      return 'bg-slate-200 text-slate-600'
  }
}

function priorityPill(priority: string): string {
  switch (priority) {
    case 'urgent':
      return 'bg-red-100 text-red-700'
    case 'high':
      return 'bg-orange-100 text-orange-700'
    case 'medium':
      return 'bg-sky-100 text-sky-700'
    default:
      return 'bg-slate-200 text-slate-600'
  }
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10)
}

function isOverdue(t: Task): boolean {
  return t.status !== 'completed' && Boolean(t.due_date) && (t.due_date as string) < todayStr()
}

function fmtDate(iso: string | null): string {
  if (!iso) return '-'
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function TaskboardPage() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [team, setTeam] = useState<TeamMember[]>([])
  const [currentUserId, setCurrentUserId] = useState<number | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [summary, setSummary] = useState({ total: 0, open: 0, completed: 0, overdue: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [scope, setScope] = useState<Scope>('all')
  const [statusFilter, setStatusFilter] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<number>>(new Set())

  const [mode, setMode] = useState<Mode | null>(null)
  const [editing, setEditing] = useState<Task | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Debounce the search box so every keystroke is not a request.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 350)
    return () => clearTimeout(t)
  }, [searchInput])

  const loadTeam = useCallback(async () => {
    try {
      const r = await fetch('/api/tasks/team').then((x) => x.json())
      if (r.success) {
        setTeam(r.data ?? [])
        setCurrentUserId(r.currentUserId ?? null)
        setIsAdmin(Boolean(r.isAdmin))
      }
    } catch {
      /* team picker stays empty; server still validates */
    }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ scope })
      if (statusFilter) params.set('status', statusFilter)
      if (search) params.set('q', search)
      const r = await fetch(`/api/tasks?${params}`).then((x) => x.json())
      if (!r.success) throw new Error(r.message || r.error || 'Failed to fetch tasks')
      setTasks(r.data ?? [])
      setSummary(r.summary ?? { total: 0, open: 0, completed: 0, overdue: 0 })
      setSelected(new Set())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [scope, statusFilter, search])

  useEffect(() => {
    // Initial loads only; later refreshes come from the actions below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadTeam()
  }, [loadTeam])

  useEffect(() => {
    // Filter/scope changes refetch; see the note above.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const openModal = (next: Mode, row?: Task) => {
    setMode(next)
    setEditing(row ?? null)
    setFormError(null)
    if (row) {
      setForm({
        title: row.title,
        description: row.description ?? '',
        assignedTo: row.assigned_to ? String(row.assigned_to) : '',
        status: row.status,
        priority: row.priority,
        startDate: (row.start_date ?? '').slice(0, 10),
        dueDate: (row.due_date ?? '').slice(0, 10),
      })
    } else {
      setForm({ ...EMPTY_FORM, assignedTo: currentUserId ? String(currentUserId) : '' })
    }
  }

  const closeModal = () => {
    setMode(null)
    setEditing(null)
    setFormError(null)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) {
      setFormError('Task title is required')
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        assignedTo: form.assignedTo === '' ? (mode === 'add' ? currentUserId : null) : Number(form.assignedTo),
        status: form.status,
        priority: form.priority,
        startDate: form.startDate || null,
        dueDate: form.dueDate || null,
      }
      const url = mode === 'edit' && editing ? `/api/tasks/${editing.id}` : '/api/tasks'
      const r = await fetch(url, {
        method: mode === 'edit' ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.error || r.message || 'Failed to save task')
      closeModal()
      await load()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save task')
    } finally {
      setSaving(false)
    }
  }

  const inlineUpdate = async (row: Task, patch: Partial<{ status: string; priority: string }>) => {
    setBusy(true)
    try {
      const r = await fetch(`/api/tasks/${row.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.error || r.message || 'Failed to update task')
      setTasks((prev) => prev.map((t) => (t.id === row.id ? { ...t, ...patch } : t)))
    } catch (err) {
      swalError(err instanceof Error ? err.message : 'Failed to update task')
    } finally {
      setBusy(false)
    }
  }

  const removeOne = async (row: Task): Promise<boolean> => {
    const r = await fetch(`/api/tasks/${row.id}`, { method: 'DELETE' }).then((x) => x.json())
    if (r.success) return true
    swalError(r.error || r.message || 'Failed to delete task')
    return false
  }

  const handleDelete = async (row: Task) => {
    if (!(await swalConfirm(`Delete task "${row.title}"?`))) return
    setBusy(true)
    try {
      if (await removeOne(row)) await load()
    } finally {
      setBusy(false)
    }
  }

  const handleBulkDelete = async () => {
    const chosen = tasks.filter((t) => selected.has(t.id))
    if (chosen.length === 0) return
    if (!(await swalConfirm(`Delete ${chosen.length} task(s)?`))) return
    setBusy(true)
    try {
      let removed = 0
      for (const row of chosen) {
        if (await removeOne(row)) removed++
      }
      if (removed > 0) await load()
    } finally {
      setBusy(false)
    }
  }

  const toggleRow = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const allChecked = tasks.length > 0 && tasks.every((t) => selected.has(t.id))
  const readOnly = mode === 'view'
  const teamById = useMemo(() => new Map(team.map((m) => [m.id, m.name])), [team])

  const statCards = [
    { label: 'Total Tasks', value: summary.total, icon: ListTodo, tone: 'from-sky-500 to-cyan-500' },
    { label: 'Open / Pending', value: summary.open, icon: Clock3, tone: 'from-amber-500 to-orange-500' },
    { label: 'Completed', value: summary.completed, icon: CheckCircle2, tone: 'from-emerald-500 to-teal-500' },
    { label: 'Overdue', value: summary.overdue, icon: AlertTriangle, tone: 'from-red-500 to-rose-500' },
  ]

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
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-sky-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-indigo-600/50" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 via-blue-500 to-cyan-400 shadow-lg shadow-sky-500/40">
              <ClipboardCheck className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.28em] text-cyan-300">Taskboard</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">
                Team{' '}
                <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-indigo-300 bg-clip-text text-transparent">
                  Tasks
                </span>
              </h1>
              <p className="mt-1 text-[13px] text-slate-300">
                {loading ? 'Loading…' : `${summary.total} task(s) · ${summary.open} open · ${summary.overdue} overdue`}
                {isAdmin ? ' · assigning as administrator' : ''}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selected.size > 0 && (
              <button
                onClick={handleBulkDelete}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-2xl border border-red-400/30 bg-red-500/15 px-4 py-2.5 text-[13px] font-bold text-red-200 hover:bg-red-500/25 disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" /> Delete ({selected.size})
              </button>
            )}
            <button
              onClick={() => openModal('add')}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-500 px-5 py-3 text-[13px] font-black text-white shadow-lg shadow-sky-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" /> Add Task
            </button>
          </div>
        </div>
        <div className="relative mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {statCards.map((c) => (
            <div key={c.label} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 backdrop-blur">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md ${c.tone}`}>
                <c.icon className="h-5 w-5" />
              </span>
              <span className="leading-none">
                <span className="block text-lg font-black tabular-nums">{c.value}</span>
                <span className="mt-0.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400">{c.label}</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-3xl border border-white bg-white px-5 py-4 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <div className="flex items-center rounded-2xl border border-slate-200 bg-slate-50/60 p-1">
          {SCOPES.map((s) => (
            <button
              key={s.id}
              onClick={() => setScope(s.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-black transition-all ${
                scope === s.id ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="cursor-pointer rounded-2xl border border-slate-200 bg-white px-3 py-2 text-[13px] font-bold text-slate-600 outline-none focus:border-sky-400"
        >
          <option value="">All statuses</option>
          {TASK_STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_LABEL[s]}</option>
          ))}
        </select>
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search title, description or person..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-[13px] font-medium shadow-sm outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
          />
        </div>
        <button
          onClick={load}
          title="Refresh"
          disabled={loading || busy}
          className="rounded-2xl border border-slate-200 bg-white p-2.5 text-slate-500 hover:bg-slate-50 disabled:opacity-40"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] uppercase tracking-[0.14em] text-slate-400">
                <th className="w-10 px-4 py-3.5">
                  <input
                    type="checkbox"
                    checked={allChecked}
                    onChange={() => setSelected(allChecked ? new Set() : new Set(tasks.map((t) => t.id)))}
                    className="h-4 w-4 cursor-pointer rounded border-slate-300"
                  />
                </th>
                <th className="px-4 py-3.5 font-black">Task</th>
                <th className="px-4 py-3.5 font-black">Status</th>
                <th className="px-4 py-3.5 font-black">Start</th>
                <th className="px-4 py-3.5 font-black">Due</th>
                <th className="px-4 py-3.5 font-black">Assigned To</th>
                <th className="px-4 py-3.5 font-black">Priority</th>
                <th className="px-4 py-3.5 text-center font-black">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [0, 1, 2, 3].map((i) => (
                  <tr key={i} className="border-b border-slate-50">
                    <td colSpan={8} className="px-5 py-4"><div className="h-4 animate-pulse rounded bg-slate-100" /></td>
                  </tr>
                ))
              ) : tasks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center">
                    <ClipboardCheck className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-bold text-slate-600">No tasks here yet</p>
                    <p className="mt-0.5 text-xs text-slate-400">Create the first one with Add Task.</p>
                  </td>
                </tr>
              ) : (
                tasks.map((t) => (
                  <tr key={t.id} className={`border-b border-slate-50 transition-colors last:border-0 hover:bg-sky-50/50 ${selected.has(t.id) ? 'bg-sky-50/60' : ''}`}>
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selected.has(t.id)}
                        onChange={() => toggleRow(t.id)}
                        className="h-4 w-4 cursor-pointer rounded border-slate-300"
                      />
                    </td>
                    <td className="max-w-[280px] px-4 py-3">
                      <button onClick={() => openModal('view', t)} className="block min-w-0 text-left">
                        <span className={`block truncate font-bold text-slate-900 underline decoration-slate-300 underline-offset-2 hover:text-sky-700 ${t.status === 'completed' ? 'line-through opacity-60' : ''}`}>
                          {t.title}
                        </span>
                        {t.assignedByOther ? (
                          <span className={`mt-1 inline-flex max-w-full items-center gap-1 truncate rounded-full px-2 py-0.5 text-[11px] font-black ${
                            t.assignedByAdmin ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-700'
                          }`}>
                            {t.assignedByAdmin && <Crown className="h-3 w-3 shrink-0" />}
                            <span className="truncate">
                              {t.assignedByAdmin ? 'Assigned by admin' : 'Assigned by'} {t.creator}
                            </span>
                          </span>
                        ) : (
                          <span className="mt-0.5 block truncate text-xs text-slate-400">
                            {t.created_by !== null && t.created_by === currentUserId ? 'Created by you' : `by ${t.creator}`}
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={t.status}
                        disabled={busy}
                        onChange={(e) => void inlineUpdate(t, { status: e.target.value })}
                        className={`cursor-pointer rounded-full px-2.5 py-1.5 text-xs font-black outline-none disabled:opacity-60 ${statusPill(t.status)}`}
                      >
                        {TASK_STATUSES.map((s) => (
                          <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                        ))}
                      </select>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[13px] text-slate-600">{fmtDate(t.start_date)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-[13px]">
                      <span className={`inline-flex items-center gap-1 font-semibold ${isOverdue(t) ? 'text-red-600' : 'text-slate-600'}`}>
                        {isOverdue(t) && <AlertTriangle className="h-3.5 w-3.5" />}
                        {fmtDate(t.due_date)}
                      </span>
                      {isOverdue(t) && (
                        <span className="ml-1.5 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-black uppercase text-red-700">Overdue</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex max-w-[160px] items-center gap-1.5 truncate rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                        <UserRound className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{t.assignee}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={t.priority}
                        disabled={busy}
                        onChange={(e) => void inlineUpdate(t, { priority: e.target.value })}
                        className={`cursor-pointer rounded-full px-2.5 py-1.5 text-xs font-black outline-none disabled:opacity-60 ${priorityPill(t.priority)}`}
                      >
                        {TASK_PRIORITIES.map((p) => (
                          <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button onClick={() => openModal('view', t)} title="View" className="rounded-xl bg-slate-100 p-2 text-slate-500 hover:bg-slate-200">
                          <Eye className="h-4 w-4" />
                        </button>
                        <button onClick={() => openModal('edit', t)} title="Edit" className="rounded-xl bg-indigo-50 p-2 text-indigo-500 hover:bg-indigo-600 hover:text-white">
                          <PencilLine className="h-4 w-4" />
                        </button>
                        <button onClick={() => void handleDelete(t)} title="Delete" disabled={busy} className="rounded-xl bg-red-50 p-2 text-red-500 hover:bg-red-500 hover:text-white disabled:opacity-40">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {tasks.length > 0 && (
          <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-[13px] text-slate-500">
            {scope === 'mine' && 'Work assigned to you, including tasks your administrator assigned. '}
            {scope === 'pending' && 'All open work across the team (completed tasks hidden). '}
            {scope === 'created' && 'Tasks you handed out or kept for yourself. '}
            <Link href="/activity-log" className="font-semibold text-sky-600 hover:underline">Activity Log</Link>
            {' '}records every task create, update and delete for this hospital.
          </div>
        )}
      </div>

      {/* Drawer */}
      {mode && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={closeModal} />
          <div className="relative flex h-full w-full max-w-[520px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">
                {mode === 'add' ? 'Add Task' : mode === 'edit' ? 'Edit Task' : 'Task Details'}
              </h3>
              <button onClick={closeModal} className="rounded-lg p-1 text-white/70 hover:bg-white/10">✕</button>
            </div>
            {readOnly && editing ? (
              <div className="min-h-0 flex-1 space-y-4 overflow-auto p-6">
                <div>
                  <p className={`inline-flex rounded-full px-2.5 py-1 text-xs font-black ${statusPill(editing.status)}`}>
                    {STATUS_LABEL[editing.status] ?? editing.status}
                  </p>{' '}
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-black ${priorityPill(editing.priority)}`}>
                    {PRIORITY_LABEL[editing.priority] ?? editing.priority} priority
                  </span>
                </div>
                <h4 className="text-lg font-bold text-slate-900">{editing.title}</h4>
                {editing.assignedByOther && (
                  <p className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-[13px] font-bold ${
                    editing.assignedByAdmin ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' : 'bg-sky-50 text-sky-800 ring-1 ring-sky-200'
                  }`}>
                    <Crown className="h-4 w-4 shrink-0" />
                    {editing.assignedByAdmin
                      ? `Assigned to ${editing.assignee} by administrator ${editing.creator}`
                      : `Assigned to ${editing.assignee} by ${editing.creator}`}
                  </p>
                )}
                {editing.description ? (
                  <p className="whitespace-pre-wrap rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600">{editing.description}</p>
                ) : (
                  <p className="text-sm italic text-slate-400">No description.</p>
                )}
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  {[
                    ['Assigned To', editing.assignee],
                    ['Created By', editing.creator],
                    ['Start Date', fmtDate(editing.start_date)],
                    ['Due Date', fmtDate(editing.due_date)],
                    ['Created', fmtDate(editing.created_at)],
                    ['Updated', fmtDate(editing.updated_at)],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-2xl bg-slate-50 px-4 py-2.5">
                      <dt className="text-[11px] font-black uppercase tracking-wider text-slate-400">{k}</dt>
                      <dd className="mt-0.5 truncate font-bold text-slate-800">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="flex gap-3 pt-2">
                  <button onClick={closeModal} className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold hover:bg-slate-50">Close</button>
                  <button
                    onClick={() => editing && openModal('edit', editing)}
                    className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
                  >
                    Edit Task
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 space-y-4 overflow-auto p-6">
                  {formError && (
                    <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                      {formError}
                      <button type="button" onClick={() => setFormError(null)}>✕</button>
                    </div>
                  )}
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Task Title <span className="text-red-500">*</span></span>
                    <input
                      value={form.title}
                      onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                      maxLength={200}
                      placeholder="e.g. Verify IPD discharge summaries"
                      autoFocus
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Description</span>
                    <textarea
                      value={form.description}
                      onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                      rows={3}
                      maxLength={2000}
                      placeholder="What needs to be done…"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-4">
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Assign To</span>
                      {isAdmin ? (
                        <select
                          value={form.assignedTo}
                          onChange={(e) => setForm((f) => ({ ...f, assignedTo: e.target.value }))}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                        >
                          {team.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} {m.id === currentUserId ? '(you)' : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="mt-1 flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-500">
                          <UserRound className="h-4 w-4" />
                          {teamById.get(currentUserId ?? -1) ?? 'Yourself'}
                        </span>
                      )}
                      {!isAdmin && (
                        <span className="mt-1 block text-[11px] text-slate-400">Only administrators can assign to teammates.</span>
                      )}
                    </label>
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Priority</span>
                      <select
                        value={form.priority}
                        onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                      >
                        {TASK_PRIORITIES.map((p) => (
                          <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Status</span>
                      <select
                        value={form.status}
                        onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                      >
                        {TASK_STATUSES.map((s) => (
                          <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                        ))}
                      </select>
                    </label>
                    <div />
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Start Date</span>
                      <input
                        type="date"
                        value={form.startDate}
                        onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                      />
                    </label>
                    <label className="block">
                      <span className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-slate-500">
                        <CalendarDays className="h-3.5 w-3.5" /> Due Date
                      </span>
                      <input
                        type="date"
                        value={form.dueDate}
                        min={form.startDate || undefined}
                        onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                      />
                    </label>
                  </div>
                </div>
                <div className="flex gap-3 border-t border-slate-200 p-4">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold hover:bg-slate-50"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {saving ? 'Saving…' : mode === 'edit' ? 'Update' : 'Save'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
