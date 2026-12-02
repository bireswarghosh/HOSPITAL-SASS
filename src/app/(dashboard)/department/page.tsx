'use client'

/**
 * Ported from legacy `components/indoor-master/SubDepartment.jsx`.
 *
 * Legacy mounted this same component at six paths - `/department`,
 * `/SubDepartment`, `/subdepartment`, `/sub-department`, `/DepartmentIndoor`
 * and `/department-indoor` (see `App.jsx`) - all backed by `GET
 * /departmentIndoor`, i.e. the `departmentindoor` table. This route is the one
 * the Doctor Section sidebar links to (`doctor_department`).
 *
 * Legacy shape kept: search over sub-department *or* group name, the table
 * (Sub Department Name, Department Group, Min Advance, Max Balance,
 * Referral %, Actions) and the right-hand slide-over form (Name, Department
 * Group, Min Advance, Max Balance, Referral, PSL, Rate Type). PSL and Rate Type
 * stay edit-only, exactly as in legacy - the table never showed them.
 *
 * The data layer already existed: `/api/subdepartments` is `departmentindoor`
 * and `/api/department_groups` is `depgroup`, so only the page was missing.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy's `handleEdit` did `dept.DepGroupId || departmentGroups[0].DepGroupId`,
 *    so opening a sub-department that had **no** group silently re-assigned it to
 *    the first group the moment you saved. Blank stays blank here.
 * 2. Legacy rendered a second, card-shaped copy of the list below `md`. The
 *    table scrolls horizontally instead, as everywhere else in this app.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'

import {
  Building2,
  Layers,
  Percent,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type SubDepartment = {
  DepartmentId: number
  Department: string | null
  DepGroupId: number | null
  MinAdv: number | null
  MaxBalance: number | null
  Referal: number | null
  PSL: number | null
  RateType: number | null
}

type DepGroup = {
  DepGroupId: number
  DepGroup: string | null
}

type FormState = {
  Department: string
  DepGroupId: string
  MinAdv: string
  MaxBalance: string
  Referal: string
  PSL: string
  RateType: string
}

const EMPTY_FORM: FormState = {
  Department: '',
  DepGroupId: '',
  MinAdv: '0',
  MaxBalance: '0',
  Referal: '0',
  PSL: '0',
  RateType: '0',
}

const money = (v: number | null | undefined) =>
  `₹${(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`

const NUMBER_FIELDS = [
  { key: 'MinAdv', label: 'Min Advance', step: '0.01' },
  { key: 'MaxBalance', label: 'Max Balance', step: '0.01' },
  { key: 'Referal', label: 'Referral (%)', step: '0.01' },
  { key: 'PSL', label: 'PSL', step: '1' },
  { key: 'RateType', label: 'Rate Type', step: '1' },
] as const

export default function DepartmentPage() {
  const [rows, setRows] = useState<SubDepartment[]>([])
  const [groups, setGroups] = useState<DepGroup[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [selected, setSelected] = useState<SubDepartment | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const fetchRows = useCallback(async () => {
    const res = await fetch('/api/subdepartments')
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.message || 'Failed to fetch sub departments')
    return (json.data ?? []) as SubDepartment[]
  }, [])

  const fetchGroups = useCallback(async () => {
    const res = await fetch('/api/department_groups')
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.message || 'Failed to fetch department groups')
    return (json.data ?? []) as DepGroup[]
  }, [])

  useEffect(() => {
    let cancelled = false
    // Both loads resolve through a promise so nothing sets state synchronously
    // inside the effect (React Compiler lint: cascading renders).
    Promise.all([fetchRows(), fetchGroups()])
      .then(([nextRows, nextGroups]) => {
        if (cancelled) return
        setRows(nextRows)
        setGroups(nextGroups)
      })
      .catch((e) => {
        if (cancelled) return
        console.error('Error fetching sub departments:', e)
        setError('Failed to fetch sub departments')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [fetchRows, fetchGroups])

  /** Legacy fell back to `Group #<id>` when the group row was missing. */
  const getGroupName = useCallback(
    (depGroupId: number | null) => {
      if (!depGroupId) return 'N/A'
      const group = groups.find((g) => Number(g.DepGroupId) === Number(depGroupId))
      return group?.DepGroup || `Group #${depGroupId}`
    },
    [groups]
  )

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    if (!term) return rows
    return rows.filter(
      (d) =>
        (d.Department || '').toLowerCase().includes(term) ||
        getGroupName(d.DepGroupId).toLowerCase().includes(term)
    )
  }, [rows, searchTerm, getGroupName])

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setRows(await fetchRows())
    } catch (e) {
      console.error('Error fetching sub departments:', e)
      setRows([])
      setError('Failed to fetch sub departments')
    } finally {
      setLoading(false)
    }
  }, [fetchRows])

  const handleAddNew = () => {
    // Legacy pre-selected the first group; kept so the common case is one click.
    setForm({
      ...EMPTY_FORM,
      DepGroupId: groups.length > 0 ? String(groups[0].DepGroupId) : '',
    })
    setSelected(null)
    setIsEditMode(false)
    setDrawerOpen(true)
  }

  const handleEdit = (dept: SubDepartment) => {
    setForm({
      Department: dept.Department || '',
      // Not `dept.DepGroupId || first` - see the note in the file header.
      DepGroupId: dept.DepGroupId ? String(dept.DepGroupId) : '',
      MinAdv: String(dept.MinAdv ?? 0),
      MaxBalance: String(dept.MaxBalance ?? 0),
      Referal: String(dept.Referal ?? 0),
      PSL: String(dept.PSL ?? 0),
      RateType: String(dept.RateType ?? 0),
    })
    setSelected(dept)
    setIsEditMode(true)
    setDrawerOpen(true)
  }

  const handleCloseDrawer = () => {
    setDrawerOpen(false)
    setSelected(null)
    setIsEditMode(false)
    setError(null)
  }

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!form.Department.trim()) {
      setError('Sub Department name is required')
      return
    }
    setSaving(true)
    setError(null)
    const editing = isEditMode && selected
    try {
      const payload = {
        Department: form.Department.trim(),
        DepGroupId: form.DepGroupId ? Number(form.DepGroupId) : null,
        MinAdv: Number(form.MinAdv) || 0,
        MaxBalance: Number(form.MaxBalance) || 0,
        Referal: Number(form.Referal) || 0,
        PSL: Number(form.PSL) || 0,
        RateType: Number(form.RateType) || 0,
      }
      const res = await fetch(
        editing ? `/api/subdepartments/${selected.DepartmentId}` : '/api/subdepartments',
        {
          method: editing ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      )
      const json = await res.json()
      if (!res.ok || !json.success) {
        setError(json.message || (editing ? 'Failed to update sub department' : 'Failed to create sub department'))
        return
      }
      handleCloseDrawer()
      await reload()
    } catch (e) {
      console.error('Error saving sub department:', e)
      setError('Failed to save sub department')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!await swalConfirm('Are you sure you want to delete this sub department?')) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/subdepartments/${id}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok || !json.success) {
        setError(json.message || 'Failed to delete sub department')
        return
      }
      setRows(await fetchRows())
    } catch (e) {
      console.error('Error deleting sub department:', e)
      setError('Failed to delete sub department')
    } finally {
      setLoading(false)
    }
  }

  const ungroupedCount = rows.filter((r) => !r.DepGroupId).length

  return (
    <div
      className="flex min-h-0 flex-col gap-3"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}
    >
      {/* ---------------------------------------------------------- hero */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-violet-950 via-purple-900 to-indigo-800 px-5 py-5 text-white shadow-lg">
        <div className="orb left-[6%] top-[-60%] h-[22rem] w-[22rem] bg-violet-400/25" aria-hidden />
        <div className="orb right-[-4%] bottom-[-80%] h-[24rem] w-[24rem] bg-indigo-500/30" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-70" aria-hidden />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner backdrop-blur">
              <Layers className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-black tracking-wide uppercase">Sub Department</h1>
              <p className="truncate text-[11px] font-semibold text-violet-100">
                Linked to a department group · rates and referral
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">{loading ? '…' : rows.length}</div>
              <div className="text-[9px] font-bold tracking-widest text-violet-200 uppercase">Total</div>
            </div>
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">{loading ? '…' : groups.length}</div>
              <div className="text-[9px] font-bold tracking-widest text-violet-200 uppercase">Groups</div>
            </div>
            {ungroupedCount > 0 && (
              <div className="hidden rounded-2xl bg-amber-500/25 px-4 py-2 text-center backdrop-blur sm:block">
                <div className="text-xl font-black text-amber-100 tabular-nums">{ungroupedCount}</div>
                <div className="text-[9px] font-bold tracking-widest text-amber-200 uppercase">Ungrouped</div>
              </div>
            )}
            <button
              type="button"
              onClick={reload}
              disabled={loading}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-4 text-[13px] font-black text-violet-950 shadow-lg transition hover:bg-violet-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Loading…' : 'Reload'}
            </button>
            <button
              type="button"
              onClick={handleAddNew}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-500 px-5 text-[13px] font-black text-white shadow-lg transition hover:brightness-110"
            >
              <Plus className="h-4 w-4" strokeWidth={3} />
              Add Sub Department
            </button>
          </div>
        </div>
      </div>

      {error && !drawerOpen && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-[11px] font-bold text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* ---------------------------------------------------------- search */}
      <section className="flex shrink-0 flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-violet-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-violet-100 sm:max-w-sm">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search sub department..."
            className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none placeholder:text-slate-400"
          />
          {searchTerm && (
            <button type="button" onClick={() => setSearchTerm('')} title="Clear search">
              <X className="h-4 w-4 text-slate-400 hover:text-slate-600" />
            </button>
          )}
        </label>
        <span className="text-[11px] font-bold text-slate-400 tabular-nums">
          {loading ? 'Loading…' : `${filtered.length} of ${rows.length} shown`}
        </span>
      </section>

      {/* ---------------------------------------------------------- table */}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[12px]">
            <thead>
              <tr className="bg-gradient-to-r from-violet-700 via-purple-700 to-indigo-700 text-[10.5px] tracking-wider text-white uppercase">
                <th className="px-4 py-2.5 text-left font-black">Sub Department Name</th>
                <th className="px-4 py-2.5 text-left font-black">Department Group</th>
                <th className="px-4 py-2.5 text-right font-black">Min Advance</th>
                <th className="px-4 py-2.5 text-right font-black">Max Balance</th>
                <th className="px-4 py-2.5 text-right font-black">Referral</th>
                <th className="px-4 py-2.5 text-center font-black">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [0, 1, 2, 3].map((i) => (
                  <tr key={i} className="border-b border-slate-50">
                    <td className="px-4 py-3">
                      <div className="h-4 w-40 animate-pulse rounded bg-slate-100" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-6 w-28 animate-pulse rounded-full bg-slate-100" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="ml-auto h-6 w-24 animate-pulse rounded-lg bg-slate-100" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="ml-auto h-6 w-24 animate-pulse rounded-lg bg-slate-100" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="ml-auto h-6 w-14 animate-pulse rounded-full bg-slate-100" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="mx-auto h-7 w-20 animate-pulse rounded-xl bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-14 text-center">
                    <Layers className="mx-auto h-7 w-7 text-slate-300" />
                    <p className="mt-2 text-[12px] font-bold text-slate-600">No sub departments found</p>
                    {searchTerm && (
                      <p className="mt-0.5 text-[11px] font-semibold text-slate-400">
                        Nothing matches &quot;{searchTerm}&quot;
                      </p>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((dept, i) => (
                  <tr
                    key={dept.DepartmentId}
                    className={`border-b border-slate-100 transition-colors hover:bg-violet-50/60 ${i % 2 ? 'bg-slate-50/60' : 'bg-white'}`}
                  >
                    <td className="px-4 py-2.5">
                      <span className="font-bold text-slate-800">{dept.Department}</span>
                      <span className="mt-0.5 block font-mono text-[10px] font-semibold text-slate-400 tabular-nums">
                        ID {dept.DepartmentId}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-[10.5px] font-black text-violet-700 ring-1 ring-violet-200">
                        <Building2 className="h-3 w-3" />
                        {getGroupName(dept.DepGroupId)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span className="inline-block rounded-lg bg-emerald-50 px-2.5 py-1 font-mono text-[11.5px] font-black text-emerald-700 ring-1 ring-emerald-100 tabular-nums">
                        {money(dept.MinAdv)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span className="inline-block rounded-lg bg-amber-50 px-2.5 py-1 font-mono text-[11.5px] font-black text-amber-700 ring-1 ring-amber-100 tabular-nums">
                        {money(dept.MaxBalance)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[10.5px] font-black text-sky-700 ring-1 ring-sky-100 tabular-nums">
                        <Percent className="h-3 w-3" />
                        {dept.Referal || 0}%
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEdit(dept)}
                          title="Edit"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-violet-100 hover:text-violet-700"
                        >
                          <PencilLine className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(dept.DepartmentId)}
                          title="Delete"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-100 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ---------------------------------------------------------- drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close panel"
            onClick={handleCloseDrawer}
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]"
          />
          <div className="relative flex h-full w-full max-w-md flex-col overflow-y-auto bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-violet-700 via-purple-700 to-indigo-700 px-5 py-4 text-white">
              <div>
                <h2 className="text-[15px] font-black tracking-wide uppercase">
                  {isEditMode ? 'Edit Sub Department' : 'Add Sub Department'}
                </h2>
                <p className="text-[10.5px] font-semibold text-violet-100">
                  {isEditMode
                    ? `ID ${selected?.DepartmentId} · ${selected?.Department || ''}`
                    : 'Name, group, rates and referral'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseDrawer}
                className="rounded-xl p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex flex-1 flex-col gap-4 p-5">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">
                  Sub Department Name <span className="text-red-500">*</span>
                </label>
                <input
                  value={form.Department}
                  onChange={(e) => setForm({ ...form, Department: e.target.value })}
                  placeholder="e.g. General Ward"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-violet-500 focus:bg-white focus:ring-2 focus:ring-violet-100"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">
                  Department Group
                </label>
                <select
                  value={form.DepGroupId}
                  onChange={(e) => setForm({ ...form, DepGroupId: e.target.value })}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-violet-500 focus:bg-white focus:ring-2 focus:ring-violet-100"
                >
                  <option value="">Ungrouped</option>
                  {groups.map((g) => (
                    <option key={g.DepGroupId} value={g.DepGroupId}>
                      {g.DepGroup || `Group #${g.DepGroupId}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {NUMBER_FIELDS.map(({ key, label, step }) => (
                  <div key={key} className="flex flex-col gap-1.5">
                    <label className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">
                      {label}
                    </label>
                    <input
                      type="number"
                      step={step}
                      value={form[key]}
                      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-mono font-bold text-slate-800 outline-none transition focus:border-violet-500 focus:bg-white focus:ring-2 focus:ring-violet-100"
                    />
                  </div>
                ))}
              </div>

              {error && (
                <div className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-[11px] font-bold text-red-700">
                  {error}
                </div>
              )}

              <div className="mt-auto flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 py-2.5 text-[12px] font-black text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
                >
                  {saving ? 'Saving…' : isEditMode ? 'Update Sub Department' : 'Add Sub Department'}
                </button>
                <button
                  type="button"
                  onClick={handleCloseDrawer}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-[12px] font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
