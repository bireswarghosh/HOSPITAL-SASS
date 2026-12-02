'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Search, Plus, Building2, Layers, Sparkles, X, IndianRupee, Percent } from 'lucide-react'

import { swalConfirm } from '@/lib/swal'
type Dept = { DepGroupId: number; DepGroup: string; Anst: number; Assi: number; Sour: number }
type SubDept = { DepartmentId: number; Department: string; DepGroupId: number | null; MinAdv: number; MaxBalance: number; Referal: number; PSL: number; RateType: number }

const AVATAR_GRADIENTS = [
  'from-blue-500 to-cyan-500',
  'from-indigo-500 to-violet-600',
  'from-sky-500 to-blue-600',
  'from-cyan-500 to-teal-500',
  'from-violet-500 to-purple-600',
  'from-slate-500 to-slate-700',
  'from-blue-600 to-indigo-600',
  'from-teal-500 to-emerald-600',
]

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '–'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function avatarFor(seed: number | string) {
  const n = typeof seed === 'number' ? seed : String(seed).length * 7 + String(seed).charCodeAt(0)
  return AVATAR_GRADIENTS[Math.abs(n) % AVATAR_GRADIENTS.length]
}

const money = (v: number | null | undefined) =>
  `₹${(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`

export default function DepartmentGroupPage() {
  const [activeTab, setActiveTab] = useState<'dept' | 'subdept'>('dept')
  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (p.get('tab') === 'subdept') setActiveTab('subdept')
  }, [])
  const [departments, setDepartments] = useState<Dept[]>([])
  const [subDepts, setSubDepts] = useState<SubDept[]>([])
  const [deptGroups, setDeptGroups] = useState<Dept[]>([])
  const [loading, setLoading] = useState(false)
  const [subLoading, setSubLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [subSearch, setSubSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [selected, setSelected] = useState<Dept | null>(null)
  const [formData, setFormData] = useState({ DepGroup: '', Anst: 0, Assi: 0, Sour: 0 })
  // subdept modal
  const [showSubModal, setShowSubModal] = useState(false)
  const [subEditMode, setSubEditMode] = useState(false)
  const [selectedSub, setSelectedSub] = useState<SubDept | null>(null)
  const [subForm, setSubForm] = useState({ Department: '', DepGroupId: '', MinAdv: 0, MaxBalance: 0, Referal: 0, PSL: 0, RateType: 0 })

  const fetchDepartments = useCallback(async () => {
    setLoading(true)
    try {
      const url = searchTerm ? `/api/department_groups/search?search=${encodeURIComponent(searchTerm)}` : '/api/department_groups'
      const res = await fetch(url).then(r=>r.json())
      if (res.success) setDepartments(res.data || [])
      else setError(res.message || 'Failed')
    } catch { setError('Failed to fetch') } finally { setLoading(false) }
  }, [searchTerm])

  const fetchSubDepts = useCallback(async () => {
    setSubLoading(true)
    try {
      const res = await fetch('/api/subdepartments').then(r=>r.json())
      if (res.success) setSubDepts(res.data || [])
    } catch {} finally { setSubLoading(false) }
  }, [])

  const fetchGroupsForSub = useCallback(async () => {
    try { const r = await fetch('/api/department_groups').then(x=>x.json()); if (r.success) setDeptGroups(r.data||[]) } catch {}
  }, [])

  // Initial loads only; refreshes are triggered by the actions below.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(()=>{ fetchDepartments() },[fetchDepartments])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(()=>{ fetchSubDepts(); fetchGroupsForSub() },[fetchSubDepts, fetchGroupsForSub])

  const handleAddNew = () => { setFormData({ DepGroup:'', Anst:0, Assi:0, Sour:0 }); setSelected(null); setIsEditMode(false); setShowModal(true) }
  const handleEdit = (d: Dept) => { setFormData({ DepGroup: d.DepGroup, Anst: d.Anst||0, Assi: d.Assi||0, Sour: d.Sour||0 }); setSelected(d); setIsEditMode(true); setShowModal(true) }
  const handleDelete = async (id:number) => {
    if (!await swalConfirm('Delete this department group?')) return
    await fetch(`/api/department_groups/${id}`, { method:'DELETE' }); fetchDepartments()
  }
  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!formData.DepGroup.trim()) { setError('Department Group name is required'); return }
    try {
      setLoading(true)
      if (isEditMode && selected) await fetch(`/api/department_groups/${selected.DepGroupId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(formData) })
      else await fetch('/api/department_groups', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(formData) })
      fetchDepartments(); setShowModal(false)
    } catch { setError('Failed to save') } finally { setLoading(false) }
  }

  const handleSubAdd = () => { setSubForm({ Department:'', DepGroupId: deptGroups[0]?.DepGroupId ? String(deptGroups[0].DepGroupId) : '', MinAdv:0, MaxBalance:0, Referal:0, PSL:0, RateType:0 }); setSelectedSub(null); setSubEditMode(false); setShowSubModal(true) }
  const handleSubEdit = (d: SubDept) => { setSubForm({ Department: d.Department, DepGroupId: String(d.DepGroupId||''), MinAdv: d.MinAdv||0, MaxBalance: d.MaxBalance||0, Referal: d.Referal||0, PSL: d.PSL||0, RateType: d.RateType||0 }); setSelectedSub(d); setSubEditMode(true); setShowSubModal(true) }
  const handleSubDelete = async (id:number) => { if (!await swalConfirm('Delete this sub department?')) return; await fetch(`/api/subdepartments/${id}`, { method:'DELETE' }); fetchSubDepts() }
  const handleSubSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const payload = { Department: subForm.Department.trim(), DepGroupId: subForm.DepGroupId ? Number(subForm.DepGroupId) : null, MinAdv: Number(subForm.MinAdv)||0, MaxBalance: Number(subForm.MaxBalance)||0, Referal: Number(subForm.Referal)||0, PSL: Number(subForm.PSL)||0, RateType: Number(subForm.RateType)||0 }
    if (!payload.Department) { setError('Sub Department name is required'); return }
    if (subEditMode && selectedSub) await fetch(`/api/subdepartments/${selectedSub.DepartmentId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) })
    else await fetch('/api/subdepartments', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) })
    fetchSubDepts(); setShowSubModal(false)
  }
  const getGroupName = (id:number|null) => {
    if (!id) return 'N/A'
    const g = deptGroups.find(x=> Number(x.DepGroupId)===Number(id))
    return g ? g.DepGroup : `Group #${id}`
  }

  void showSubModal; void subEditMode; void selectedSub; void subForm; void handleSubSave;

  const filteredSub = useMemo(() => {
    const q = subSearch.trim().toLowerCase()
    if (!q) return subDepts
    return subDepts.filter(d =>
      (d.Department || '').toLowerCase().includes(q) ||
      getGroupName(d.DepGroupId).toLowerCase().includes(q)
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subDepts, subSearch, deptGroups])

  const subCountByGroup = useMemo(() => {
    const m: Record<number, number> = {}
    for (const s of subDepts) {
      if (s.DepGroupId == null) continue
      const k = Number(s.DepGroupId)
      m[k] = (m[k] || 0) + 1
    }
    return m
  }, [subDepts])

  return (
    <div className="space-y-5">
      {/* ── Hero · tabs live on the search line ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-blue-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-indigo-600/50" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-violet-500/30" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-400 shadow-lg shadow-blue-500/40">
                <Building2 className="h-7 w-7 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-cyan-300 ring-4 ring-[#070a16]">
                <Sparkles className="h-2.5 w-2.5 text-cyan-950" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-sky-300">
                <Layers className="h-3.5 w-3.5" /> Clinical structure
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                Department{' '}
                <span className="bg-gradient-to-r from-sky-300 via-indigo-300 to-violet-300 bg-clip-text text-transparent">
                  Hierarchy
                </span>
              </h1>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-300">
                {activeTab === 'dept'
                  ? `${departments.length} groups · ${subDepts.length} sub departments mapped`
                  : `${filteredSub.length} of ${subDepts.length} sub departments · across ${departments.length} groups`}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:w-auto">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] p-1.5 backdrop-blur">
                <button
                  onClick={() => setActiveTab('dept')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition-all ${
                    activeTab === 'dept'
                      ? 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-md shadow-blue-500/30'
                      : 'text-slate-400 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Building2 className="h-3.5 w-3.5" /> Department
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${activeTab === 'dept' ? 'bg-white/20' : 'bg-white/10'}`}>
                    {departments.length}
                  </span>
                </button>
                <button
                  onClick={() => setActiveTab('subdept')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition-all ${
                    activeTab === 'subdept'
                      ? 'bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-md shadow-violet-500/30'
                      : 'text-slate-400 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" /> Sub Department
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${activeTab === 'subdept' ? 'bg-white/20' : 'bg-white/10'}`}>
                    {subDepts.length}
                  </span>
                </button>
              </div>
              <div className="relative min-w-[180px] flex-1 sm:w-52 sm:flex-none">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={activeTab === 'dept' ? searchTerm : subSearch}
                  onChange={e => activeTab === 'dept' ? setSearchTerm(e.target.value) : setSubSearch(e.target.value)}
                  placeholder={activeTab === 'dept' ? 'Search departments…' : 'Search sub departments…'}
                  className="w-full rounded-2xl border border-white/15 bg-white/[0.07] py-2.5 pl-10 pr-3 text-[13px] font-medium text-white shadow-inner outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:border-sky-300/60 focus:ring-4 focus:ring-sky-400/15"
                />
              </div>
              <button
                onClick={activeTab === 'dept' ? handleAddNew : handleSubAdd}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-blue-500 to-cyan-500 px-4 py-2.5 text-xs font-black text-white shadow-lg shadow-blue-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={3} /> {activeTab === 'dept' ? 'Add Department' : 'Add Sub Dept'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rise-in flex items-center gap-3 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white shadow-md shadow-red-500/30">
            <X className="h-4 w-4" />
          </span>
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} className="shrink-0 rounded-lg px-2 py-1 text-xs font-black text-red-500 hover:bg-red-100">
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'dept' ? (
        <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-700 text-[11px] uppercase tracking-[0.14em] text-white">
                  <th className="px-5 py-3.5 font-black">Department Group</th>
                  <th className="px-4 py-3.5 text-right font-black">Anaesthesia</th>
                  <th className="px-4 py-3.5 text-right font-black">Asst Surgeon</th>
                  <th className="px-4 py-3.5 text-right font-black">Surgeon OT</th>
                  <th className="px-4 py-3.5 text-center font-black">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  [0, 1, 2, 3].map((i) => (
                    <tr key={i} className="border-b border-slate-50 last:border-0">
                      <td className="px-5 py-3.5">
                        <div className="flex animate-pulse items-center gap-3">
                          <div className="h-10 w-10 rounded-2xl bg-slate-200" />
                          <div className="h-3.5 w-36 rounded bg-slate-200" />
                        </div>
                      </td>
                      <td className="px-4 py-3.5"><div className="ml-auto h-5 w-20 animate-pulse rounded-lg bg-slate-100" /></td>
                      <td className="px-4 py-3.5"><div className="ml-auto h-5 w-20 animate-pulse rounded-lg bg-slate-100" /></td>
                      <td className="px-4 py-3.5"><div className="ml-auto h-5 w-20 animate-pulse rounded-lg bg-slate-100" /></td>
                      <td className="px-4 py-3.5"><div className="mx-auto h-7 w-20 animate-pulse rounded-xl bg-slate-100" /></td>
                    </tr>
                  ))
                ) : departments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-14 text-center">
                      <Building2 className="mx-auto h-8 w-8 text-slate-300" />
                      <p className="mt-2 text-sm font-bold text-slate-600">No department groups found</p>
                      <p className="mt-0.5 text-xs text-slate-400">Add your first group or clear the search.</p>
                    </td>
                  </tr>
                ) : departments.map((d, di) => {
                  const count = subCountByGroup[d.DepGroupId] || 0
                  return (
                    <tr
                      key={d.DepGroupId}
                      className={`group border-b border-slate-50 transition-colors last:border-0 ${di % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-blue-50/60`}
                    >
                      <td className="px-5 py-3">
                        <span className="flex items-center gap-3">
                          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-[13px] font-black text-white shadow-md ${avatarFor(d.DepGroupId)}`}>
                            {initialsOf(d.DepGroup)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-slate-900">{d.DepGroup}</span>
                            <button
                              onClick={() => { setActiveTab('subdept'); setSubSearch(d.DepGroup) }}
                              title={`Show sub departments of ${d.DepGroup}`}
                              className="mt-0.5 text-[11px] font-bold text-blue-600 hover:text-blue-800 hover:underline"
                            >
                              {count === 0 ? 'No sub departments' : `${count} sub department${count === 1 ? '' : 's'} →`}
                            </button>
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="inline-block rounded-xl bg-sky-50 px-2.5 py-1 text-[13px] font-black text-sky-700 ring-1 ring-sky-100 tabular-nums">
                          {money(d.Anst)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="inline-block rounded-xl bg-indigo-50 px-2.5 py-1 text-[13px] font-black text-indigo-700 ring-1 ring-indigo-100 tabular-nums">
                          {money(d.Assi)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="inline-block rounded-xl bg-cyan-50 px-2.5 py-1 text-[13px] font-black text-cyan-700 ring-1 ring-cyan-100 tabular-nums">
                          {money(d.Sour)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/80 p-1 ring-1 ring-slate-200/60 transition-colors group-hover:bg-white group-hover:shadow-sm">
                          <button onClick={() => handleEdit(d)} title="Edit" className="rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-blue-600 hover:text-white hover:shadow-md hover:shadow-blue-500/30">
                            Edit
                          </button>
                          <button onClick={() => handleDelete(d.DepGroupId)} title="Delete" className="rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-red-500 hover:text-white hover:shadow-md hover:shadow-red-500/30">
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-gradient-to-r from-violet-600 via-purple-600 to-violet-600 text-[11px] uppercase tracking-[0.14em] text-white">
                  <th className="px-5 py-3.5 font-black">Sub Department</th>
                  <th className="px-4 py-3.5 font-black">Department Group</th>
                  <th className="px-4 py-3.5 text-right font-black">Min Advance</th>
                  <th className="px-4 py-3.5 text-right font-black">Max Balance</th>
                  <th className="px-4 py-3.5 text-right font-black">Referral</th>
                  <th className="px-4 py-3.5 text-center font-black">Actions</th>
                </tr>
              </thead>
              <tbody>
                {subLoading ? (
                  [0, 1, 2, 3].map((i) => (
                    <tr key={i} className="border-b border-slate-50 last:border-0">
                      <td className="px-5 py-3.5">
                        <div className="flex animate-pulse items-center gap-3">
                          <div className="h-10 w-10 rounded-2xl bg-slate-200" />
                          <div className="h-3.5 w-32 rounded bg-slate-200" />
                        </div>
                      </td>
                      <td className="px-4 py-3.5"><div className="h-5 w-24 animate-pulse rounded-full bg-slate-100" /></td>
                      <td className="px-4 py-3.5"><div className="ml-auto h-5 w-20 animate-pulse rounded-lg bg-slate-100" /></td>
                      <td className="px-4 py-3.5"><div className="ml-auto h-5 w-20 animate-pulse rounded-lg bg-slate-100" /></td>
                      <td className="px-4 py-3.5"><div className="ml-auto h-5 w-14 animate-pulse rounded-full bg-slate-100" /></td>
                      <td className="px-4 py-3.5"><div className="mx-auto h-7 w-20 animate-pulse rounded-xl bg-slate-100" /></td>
                    </tr>
                  ))
                ) : filteredSub.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-14 text-center">
                      <Layers className="mx-auto h-8 w-8 text-slate-300" />
                      <p className="mt-2 text-sm font-bold text-slate-600">No sub departments found</p>
                      <p className="mt-0.5 text-xs text-slate-400">Add your first entry or clear the search.</p>
                    </td>
                  </tr>
                ) : filteredSub.map((d, si) => (
                  <tr
                    key={d.DepartmentId}
                    className={`group border-b border-slate-50 transition-colors last:border-0 ${si % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-violet-50/60`}
                  >
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 text-[13px] font-black text-white shadow-md shadow-violet-500/25">
                          {initialsOf(d.Department)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-bold text-slate-900">{d.Department}</span>
                          <span className="block font-mono text-[11px] font-semibold text-slate-400 tabular-nums">
                            ID {d.DepartmentId}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => { setActiveTab('dept'); setSearchTerm(getGroupName(d.DepGroupId) === 'N/A' ? '' : getGroupName(d.DepGroupId)) }}
                        title="Show this group"
                        className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-700 ring-1 ring-violet-200 transition-all hover:bg-violet-600 hover:text-white hover:shadow-md hover:shadow-violet-500/30"
                      >
                        <Building2 className="h-3 w-3" />
                        {getGroupName(d.DepGroupId)}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-block rounded-xl bg-emerald-50 px-2.5 py-1 text-[13px] font-black text-emerald-700 ring-1 ring-emerald-100 tabular-nums">
                        {money(d.MinAdv)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-block rounded-xl bg-amber-50 px-2.5 py-1 text-[13px] font-black text-amber-700 ring-1 ring-amber-100 tabular-nums">
                        {money(d.MaxBalance)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-black text-sky-700 ring-1 ring-sky-100 tabular-nums">
                        <Percent className="h-3 w-3" />
                        {d.Referal || 0}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/80 p-1 ring-1 ring-slate-200/60 transition-colors group-hover:bg-white group-hover:shadow-sm">
                        <button onClick={() => handleSubEdit(d)} title="Edit" className="rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-violet-600 hover:text-white hover:shadow-md hover:shadow-violet-500/30">
                          Edit
                        </button>
                        <button onClick={() => handleSubDelete(d.DepartmentId)} title="Delete" className="rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-red-500 hover:text-white hover:shadow-md hover:shadow-red-500/30">
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fade-in absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setShowModal(false)} />
          <div className="slide-in-right relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 px-6 py-5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-blue-500/30 blur-3xl" />
              </div>
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 shadow-lg shadow-blue-500/30">
                    <Building2 className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black tracking-tight">{isEditMode ? 'Edit' : 'Add'} Department Group</h3>
                    <p className="text-xs text-slate-300">
                      {isEditMode ? `#${selected?.DepGroupId ?? '—'} · ${formData.DepGroup || '—'}` : 'Create a new department group.'}
                    </p>
                  </div>
                </div>
                <button onClick={() => setShowModal(false)} aria-label="Close" className="rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto p-6">
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Department Group Name *</span>
                <input
                  value={formData.DepGroup}
                  onChange={e => setFormData(s => ({ ...s, DepGroup: e.target.value }))}
                  placeholder="Enter department group name"
                  required
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-100"
                />
              </label>
              {[
                { k: 'Anst' as const, label: 'Anaesthesia', prefix: '₹' },
                { k: 'Assi' as const, label: 'Asst Surgeon', prefix: '₹' },
                { k: 'Sour' as const, label: 'Surgeon OT', prefix: '₹' },
              ].map((f) => (
                <label key={f.k} className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">{f.label} {f.prefix}</span>
                  <div className="relative mt-1.5">
                    <IndianRupee className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="number"
                      step="0.01"
                      value={formData[f.k]}
                      onChange={e => setFormData(s => ({ ...s, [f.k]: Number(e.target.value) }))}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm font-bold tabular-nums text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-100"
                    />
                  </div>
                </label>
              ))}
              {isEditMode && selected && (
                <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-xs font-semibold text-slate-500">
                  <span className="rounded-full bg-slate-900 px-2.5 py-1 font-mono text-[11px] font-black text-white tabular-nums">
                    #{selected.DepGroupId}
                  </span>
                  {subCountByGroup[selected.DepGroupId] || 0} sub department(s) under this group
                </div>
              )}
              <div className="flex gap-2.5 pt-1">
                <button type="button" onClick={() => setShowModal(false)} className="flex-1 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50">
                  Cancel
                </button>
                <button type="submit" className="flex-1 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 py-3 text-sm font-black text-white shadow-lg shadow-blue-500/30 transition-all hover:brightness-110 active:scale-[0.98]">
                  Save Group
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
