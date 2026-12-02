'use client'

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, Globe2, Search, Save, Sparkles, TestTubes, Building2, Layers, RefreshCw, Check, X, ChevronRight, ChevronsDown, ChevronsUp } from 'lucide-react'
import { swalAlert, swalSuccess } from '@/lib/swal'

type Referal = { ReferalId: number; Referal: string | null }
type Test = { TestId: number; Test: string | null; SubDepartmentId: number | null; Rate: number | null }
type Department = { DepartmentId: number; Department: string | null }
type SubDepartment = { SubDepartmentId: number; SubDepartment: string | null; DepartmentId: number | null }
type SavedRate = {
  id: number; ReferalId: number | null; test_id: number | null
  percent: number | null; rate: number | null; CreatedAt: string | null
  referal_name: string | null; Test: string | null; test_default_rate: number | null
  Department: string | null; SubDepartment: string | null
}
type RateEntry = { percent: number | ''; rate: number | ''; id: number | null; defaultRate: number }

function num(v: unknown): number {
  return parseFloat(String(v ?? 0)) || 0
}

export default function CompanyTestRatePage({ embedded = false }: { embedded?: boolean }) {
  const [referals, setReferals] = useState<Referal[]>([])
  const [tests, setTests] = useState<Test[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [subDepartments, setSubDepartments] = useState<SubDepartment[]>([])
  const [testRates, setTestRates] = useState<Record<number, RateEntry>>({})
  const [modified, setModified] = useState<Set<string>>(new Set())
  const [selectedReferalId, setSelectedReferalId] = useState('')
  const [selectedReferalName, setSelectedReferalName] = useState('')
  const [mode, setMode] = useState<'global' | 'dept' | 'subdept' | null>(null)
  const [globalPercent, setGlobalPercent] = useState('')
  const [deptPercent, setDeptPercent] = useState('')
  const [deptRate, setDeptRate] = useState('')
  const [selectedDepartment, setSelectedDepartment] = useState('')
  const [subDeptPercent, setSubDeptPercent] = useState('')
  const [selectedSubDepartment, setSelectedSubDepartment] = useState('')
  const [searchItem, setSearchItem] = useState('')
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastSaved, setLastSaved] = useState(0)

  const buildRates = useCallback((items: Test[]) => {
    const obj: Record<number, RateEntry> = {}
    items.forEach((t) => {
      obj[t.TestId] = { percent: 0, rate: num(t.Rate), id: null, defaultRate: num(t.Rate) }
    })
    return obj
  }, [])

  useEffect(() => {
    Promise.all([
      fetch('/api/company-test-rate/referals').then((x) => x.json()),
      fetch('/api/company-test-rate/tests').then((x) => x.json()),
      fetch('/api/company-test-rate/departments').then((x) => x.json()),
    ])
      .then(([r, t, d]) => {
        if (r.success) setReferals(r.data)
        if (t.success) {
          setTests(t.data)
          setTestRates(buildRates(t.data))
        }
        if (d.success) {
          setDepartments(d.data.departments)
          setSubDepartments(d.data.subDepartments)
        }
      })
      .catch(() => setError('Failed to load data'))
  }, [buildRates])

  const loadReferalData = useCallback(
    async (referalId: string) => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/company-test-rate?referalId=${referalId}`).then((x) => x.json())
        if (!res.success) return
        const next = buildRates(tests)
        res.data.forEach((r: SavedRate) => {
          const entry = next[r.test_id ?? -1]
          if (entry) {
            entry.percent = r.percent ?? entry.percent
            entry.rate = r.rate ?? entry.rate
            entry.id = r.id
          }
        })
        setTestRates(next)
        setModified(new Set())
      } catch {
        setError('Error loading referal specific rates.')
      } finally {
        setLoading(false)
      }
    },
    [buildRates, tests]
  )

  const handleReferalSelect = (referalId: string) => {
    const ref = referals.find((r) => r.ReferalId === parseInt(referalId, 10))
    setSelectedReferalId(referalId)
    setSelectedReferalName(ref?.Referal ?? '')
    if (referalId) loadReferalData(referalId)
    else {
      setTestRates(buildRates(tests))
      setModified(new Set())
    }
  }

  const [presetApplied, setPresetApplied] = useState(false)
  useEffect(() => {
    if (presetApplied || referals.length === 0 || tests.length === 0) return
    const params = new URLSearchParams(window.location.search)
    const rid = params.get('referalId')
    if (rid && referals.some((r) => r.ReferalId === parseInt(rid, 10))) {
      setSelectedReferalId(rid)
      setSelectedReferalName(params.get('referalName') ?? '')
      loadReferalData(rid)
    }
    setPresetApplied(true)
  }, [referals, tests, presetApplied, loadReferalData])

  const setField = (testId: number, field: 'percent' | 'rate', value: string) => {
    const v = value === '' ? ('' as const) : parseFloat(value)
    setTestRates((prev) => ({ ...prev, [testId]: { ...prev[testId], [field]: v } }))
    setModified((prev) => new Set(prev).add(String(testId)))
  }

  const applyGlobalPercent = () => {
    if (mode !== 'global') { swalAlert('Please select Global % mode first'); return }
    if (!globalPercent) { swalAlert('Please enter percent value'); return }
    const upd: Record<number, RateEntry> = {}
    const mod = new Set<string>()
    tests.forEach((t) => {
      upd[t.TestId] = { ...testRates[t.TestId], percent: parseFloat(globalPercent) || 0 }
      mod.add(String(t.TestId))
    })
    setTestRates((prev) => ({ ...prev, ...upd }))
    setModified(mod)
    swalSuccess(`Applied ${globalPercent}% to all tests!`)
  }

  const applyDeptPercent = () => {
    if (mode !== 'dept') { swalAlert('Please select Department Wise mode first'); return }
    if (!selectedDepartment) { swalAlert('Please select a department'); return }
    if (!deptPercent && !deptRate) { swalAlert('Please enter percent or rate value'); return }
    const deptId = parseInt(selectedDepartment, 10)
    const upd: Record<number, RateEntry> = {}
    const mod = new Set(modified)
    tests.forEach((t) => {
      const sd = subDepartments.find((s) => s.SubDepartmentId === t.SubDepartmentId)
      if (sd?.DepartmentId === deptId) {
        upd[t.TestId] = {
          ...testRates[t.TestId],
          percent: deptPercent ? parseFloat(deptPercent) || 0 : testRates[t.TestId]?.percent || 0,
          rate: deptRate ? parseFloat(deptRate) || 0 : testRates[t.TestId]?.rate ?? t.Rate ?? 0,
        }
        mod.add(String(t.TestId))
      }
    })
    setTestRates((prev) => ({ ...prev, ...upd }))
    setModified(mod)
    const deptName = departments.find((d) => d.DepartmentId === deptId)?.Department ?? 'department'
    swalSuccess(`Applied to ${deptName}!`)
  }

  const applySubDeptPercent = () => {
    if (mode !== 'subdept') { swalAlert('Please select SubDep. Wise mode first'); return }
    if (!selectedSubDepartment) { swalAlert('Please select a subdepartment'); return }
    if (!subDeptPercent) { swalAlert('Please enter percent value'); return }
    const subId = parseInt(selectedSubDepartment, 10)
    const upd: Record<number, RateEntry> = {}
    const mod = new Set(modified)
    tests.forEach((t) => {
      if (t.SubDepartmentId === subId) {
        upd[t.TestId] = { ...testRates[t.TestId], percent: parseFloat(subDeptPercent) || 0 }
        mod.add(String(t.TestId))
      }
    })
    setTestRates((prev) => ({ ...prev, ...upd }))
    setModified(mod)
    const sdName = subDepartments.find((s) => s.SubDepartmentId === subId)?.SubDepartment ?? 'subdepartment'
    swalSuccess(`Applied to ${sdName}!`)
  }

  const handleSave = async () => {
    if (!selectedReferalId) { swalAlert('Please select a referal'); return }
    const dataToSave: { referalId: string; testId: number; percent: number; rate: number }[] = []
    tests.forEach((t) => {
      const id = String(t.TestId)
      const d = testRates[t.TestId]
      if (!d) return
      if (modified.has(id) || d.id != null) {
        dataToSave.push({
          referalId: selectedReferalId,
          testId: t.TestId,
          percent: d.percent === '' ? 0 : parseFloat(String(d.percent)) || 0,
          rate: d.rate === '' ? 0 : parseFloat(String(d.rate)) || 0,
        })
      }
    })
    if (dataToSave.length === 0) { swalAlert('No changes to save'); return }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/company-test-rate/bulk-save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: dataToSave }),
      })
      const j = await res.json()
      if (!j.success) throw new Error(j.message || 'save failed')
      setLastSaved(dataToSave.length)
      setModified(new Set())
      await loadReferalData(selectedReferalId)
      swalSuccess(`Saved ${dataToSave.length} test(s) successfully!`)
    } catch (e) {
      console.error('Error saving:', e)
      setError('Error saving data')
    } finally {
      setSaving(false)
    }
  }

  const grouped = useMemo(() => {
    const groups = new Map<string, Test[]>()
    tests.forEach((t) => {
      const sd = subDepartments.find((s) => s.SubDepartmentId === t.SubDepartmentId)
      const dept = departments.find((d) => d.DepartmentId === sd?.DepartmentId)
      const deptName = dept?.Department ?? 'Others'
      const subDeptName = sd?.SubDepartment ?? 'Others'
      const key = `${deptName}|${subDeptName}`
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(t)
    })
    return [...groups.entries()]
  }, [tests, departments, subDepartments])

  const filteredGroups = useMemo(() => {
    const q = searchItem.toLowerCase()
    if (!q) return grouped
    return grouped
      .map(([key, items]) => [key, items.filter((t) => (t.Test ?? '').toLowerCase().includes(q) || t.TestId.toString().includes(q))] as [string, Test[]])
      .filter(([, items]) => items.length > 0)
  }, [grouped, searchItem])

  const displayedCount = useMemo(() => filteredGroups.reduce((a, [, g]) => a + g.length, 0), [filteredGroups])
  const changedCount = modified.size
  const searching = searchItem.trim().length > 0
  const openCount = useMemo(
    () => (searching ? filteredGroups.length : filteredGroups.filter(([key]) => openGroups.has(key)).length),
    [filteredGroups, openGroups, searching]
  )

  const toggleGroup = useCallback((key: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  const expandAll = useCallback(() => setOpenGroups(new Set(filteredGroups.map(([key]) => key))), [filteredGroups])
  const collapseAll = useCallback(() => setOpenGroups(new Set()), [])

  const fieldCls = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100'
  const pillCls = (active: boolean) =>
    `inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-black transition ${
      active ? 'bg-cyan-600 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
    }`

  return (
    <div className={`${embedded ? 'relative flex min-h-0 flex-1 flex-col space-y-3' : 'relative flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3'}`} style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg p-1 hover:bg-red-100">✕</button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-cyan-600 via-sky-600 to-blue-700 p-5 text-white shadow-lg">
        <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 right-1/3 h-40 w-40 rounded-full bg-sky-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-white/15 p-3 backdrop-blur"><TestTubes className="h-7 w-7" /></div>
            <div>
              <h1 className="text-xl font-black tracking-tight">Company Test Rate</h1>
              <p className="flex items-center gap-1.5 text-sm text-sky-50/90">
                <Sparkles className="h-3.5 w-3.5" />
                Company / referral test rates · {selectedReferalName ? <strong className="text-white">{selectedReferalName}</strong> : 'select a referral'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="hidden rounded-xl bg-white/10 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-[11px] uppercase tracking-wide text-sky-100">Tests</div>
              <div className="text-2xl font-black leading-none">{displayedCount}</div>
            </div>
            <div className={`hidden rounded-xl px-4 py-2 text-center backdrop-blur sm:block ${changedCount > 0 ? 'bg-amber-400/30' : 'bg-white/10'}`}>
              <div className="text-[11px] uppercase tracking-wide text-sky-100">Changed</div>
              <div className={`text-2xl font-black leading-none ${changedCount > 0 ? 'text-amber-100' : ''}`}>{changedCount}</div>
            </div>
            <div className="flex w-full items-center gap-2 rounded-xl border border-white/20 bg-white/15 py-2 pl-3 pr-1 backdrop-blur transition focus-within:border-white/40 focus-within:bg-white/25 sm:w-52">
              <Search className="h-4 w-4 shrink-0 text-sky-100" />
              <input
                type="text"
                placeholder="Search test…"
                value={searchItem}
                onChange={(e) => setSearchItem(e.target.value)}
                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-sky-100/70"
              />
            </div>
            <button
              onClick={handleSave}
              disabled={saving || !selectedReferalId || changedCount === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-black text-cyan-700 shadow-lg transition hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
          <div className="w-full sm:w-64">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500"><Building2 className="h-3.5 w-3.5" /> Referal Name</label>
            <select className={fieldCls} value={selectedReferalId} onChange={(e) => handleReferalSelect(e.target.value)} disabled={loading}>
              <option value="">Select Referral</option>
              {referals.map((r) => (
                <option key={r.ReferalId} value={r.ReferalId}>{r.Referal}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-1 flex-wrap items-end gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">Apply mode</label>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setMode(mode === 'global' ? null : 'global')} className={pillCls(mode === 'global')}><Globe2 className="h-3.5 w-3.5" /> Global %</button>
                <button type="button" onClick={() => setMode(mode === 'dept' ? null : 'dept')} className={pillCls(mode === 'dept')}><Building2 className="h-3.5 w-3.5" /> Department Wise</button>
                <button type="button" onClick={() => setMode(mode === 'subdept' ? null : 'subdept')} className={pillCls(mode === 'subdept')}><Layers className="h-3.5 w-3.5" /> SubDep. Wise</button>
              </div>
            </div>

            {mode === 'global' && (
              <div className="flex items-end gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">Percent</label>
                  <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-cyan-400 focus-within:ring-2 focus-within:ring-cyan-100">
                    <input type="number" className="w-20 px-3 py-2 text-sm outline-none" placeholder="0" value={globalPercent} onChange={(e) => setGlobalPercent(e.target.value)} />
                    <span className="px-2 text-xs font-bold text-slate-400">%</span>
                  </div>
                </div>
                <button type="button" onClick={applyGlobalPercent} disabled={loading} className="rounded-xl bg-cyan-600 px-4 py-2 text-xs font-black text-white transition hover:bg-cyan-500 disabled:opacity-50"><Check className="mr-1 inline h-3.5 w-3.5" />Apply</button>
              </div>
            )}

            {mode === 'dept' && (
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">Department</label>
                  <select className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-sm outline-none focus:border-cyan-400" value={selectedDepartment} onChange={(e) => setSelectedDepartment(e.target.value)}>
                    <option value="">Select Department</option>
                    {departments.map((d) => (
                      <option key={d.DepartmentId} value={d.DepartmentId}>{d.Department}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">Percent</label>
                  <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-cyan-400">
                    <input type="number" className="w-16 px-3 py-2 text-sm outline-none" placeholder="0" value={deptPercent} onChange={(e) => setDeptPercent(e.target.value)} />
                    <span className="px-2 text-xs font-bold text-slate-400">%</span>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">Rate</label>
                  <input type="number" className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-400" placeholder="0" value={deptRate} onChange={(e) => setDeptRate(e.target.value)} />
                </div>
                <button type="button" onClick={applyDeptPercent} disabled={loading} className="rounded-xl bg-cyan-600 px-4 py-2 text-xs font-black text-white transition hover:bg-cyan-500 disabled:opacity-50"><Check className="mr-1 inline h-3.5 w-3.5" />Apply</button>
              </div>
            )}

            {mode === 'subdept' && (
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">Sub Department</label>
                  <select className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-sm outline-none focus:border-cyan-400" value={selectedSubDepartment} onChange={(e) => setSelectedSubDepartment(e.target.value)}>
                    <option value="">Select SubDepartment</option>
                    {subDepartments.map((sd) => (
                      <option key={sd.SubDepartmentId} value={sd.SubDepartmentId}>{sd.SubDepartment}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">Percent</label>
                  <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-cyan-400">
                    <input type="number" className="w-16 px-3 py-2 text-sm outline-none" placeholder="0" value={subDeptPercent} onChange={(e) => setSubDeptPercent(e.target.value)} />
                    <span className="px-2 text-xs font-bold text-slate-400">%</span>
                  </div>
                </div>
                <button type="button" onClick={applySubDeptPercent} disabled={loading} className="rounded-xl bg-cyan-600 px-4 py-2 text-xs font-black text-white transition hover:bg-cyan-500 disabled:opacity-50"><Check className="mr-1 inline h-3.5 w-3.5" />Apply</button>
              </div>
            )}
          </div>
        </div>
        {lastSaved > 0 && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700">
            <span>✔ Last save: {lastSaved} test(s)</span>
            <button onClick={() => setLastSaved(0)} className="rounded-lg p-0.5 hover:bg-emerald-100"><X className="h-3.5 w-3.5" /></button>
          </div>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-black text-white"><Activity className="h-3.5 w-3.5" /> Test Rates List</span>
            {selectedReferalName && <span className="text-xs font-semibold text-slate-500">for <span className="text-sky-700">{selectedReferalName}</span></span>}
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="rounded-lg bg-slate-100 px-2 py-1 text-slate-600">{displayedCount} tests</span>
            <span className={`rounded-lg px-2 py-1 ${changedCount > 0 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
              {changedCount > 0 ? `${changedCount} changed` : 'No changes'}
            </span>
            {(openCount > 0 && openCount < filteredGroups.length) && (
              <span className="hidden rounded-lg bg-slate-100 px-2 py-1 text-slate-500 md:inline">{openCount}/{filteredGroups.length} groups open</span>
            )}
            <button onClick={openCount === filteredGroups.length ? collapseAll : expandAll} title={openCount === filteredGroups.length ? 'Collapse all groups' : 'Expand all groups'} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-500 hover:bg-slate-100">
              {openCount === filteredGroups.length ? <ChevronsUp className="h-3.5 w-3.5" /> : <ChevronsDown className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{openCount === filteredGroups.length ? 'Collapse all' : 'Expand all'}</span>
            </button>
            <button onClick={() => { if (selectedReferalId) loadReferalData(selectedReferalId) }} disabled={!selectedReferalId} title="Refresh" className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-40">
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="theme-scroll min-h-0 flex-1 overflow-auto">
          {loading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />)}
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="px-4 py-16 text-center text-slate-400">
              <TestTubes className="mx-auto mb-3 h-10 w-10 text-slate-300" />
              No tests found{selectedReferalId ? '' : ' — select a referral to edit its test rates'}
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 bg-white">
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3 w-[50px]">Sl.No</th>
                  <th className="px-4 py-3">Test Name</th>
                  <th className="px-4 py-3 text-right w-[130px]">Percent[%]</th>
                  <th className="px-4 py-3 text-right w-[150px]">Rate[₹]</th>
                </tr>
              </thead>
              <tbody>
                {filteredGroups.map(([key, items]) => {
                  const [deptName, subDeptName] = key.split('|')
                  const isOpen = searching || openGroups.has(key)
                  let sl = 0
                  return (
                    <Fragment key={key}>
                      <tr>
                        <td colSpan={4} className="px-1.5 py-1.5">
                          <button
                            type="button"
                            onClick={() => toggleGroup(key)}
                            className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left shadow-sm transition-all duration-200 ${
                              isOpen
                                ? 'border-sky-500 bg-gradient-to-r from-sky-600 via-sky-600 to-cyan-600 text-white shadow-md'
                                : 'border-slate-200 bg-gradient-to-r from-sky-50 to-cyan-50 text-slate-700 hover:border-sky-300 hover:shadow'
                            }`}
                          >
                            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-all duration-200 ${
                                isOpen ? 'bg-white/20 text-white' : 'bg-white text-sky-600 shadow-sm'
                              }`}>
                                <ChevronRight className={`h-4 w-4 transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`} />
                              </span>
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-2 py-0.5 text-[11px] font-black text-white shadow-sm">
                                <Building2 className="h-3 w-3" /> {deptName}
                              </span>
                              <span className={`text-xs font-bold ${isOpen ? 'text-sky-100' : 'text-slate-300'}`}>›</span>
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-2 py-0.5 text-[11px] font-black text-white shadow-sm">
                                <Layers className="h-3 w-3" /> {subDeptName}
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-2">
                              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${isOpen ? 'bg-white/20 text-white' : 'bg-white text-cyan-700 shadow-sm'}`}>{items.length}</span>
                              <span className={`hidden text-[10px] font-semibold md:inline ${isOpen ? 'text-sky-100/80' : 'text-slate-400'}`}>
                                {isOpen ? 'click to close' : 'click to open'}
                              </span>
                            </span>
                          </button>
                        </td>
                      </tr>
                      {isOpen && items.map((t) => {
                        sl++
                        const e = testRates[t.TestId]
                        const isMod = modified.has(String(t.TestId))
                        const percentVal = e?.percent ?? 0
                        const rateVal = e?.rate ?? num(t.Rate)
                        const percentChanged = e && percentVal !== '' && parseFloat(String(percentVal)) !== 0
                        return (
                          <tr key={t.TestId} className={`border-b border-slate-100 transition-colors ${isMod ? 'bg-amber-50/70 hover:bg-amber-50' : 'hover:bg-sky-50/40'}`}>
                            <td className="px-4 py-2 text-xs font-bold text-slate-300">{sl}</td>
                            <td className="px-4 py-2">
                              <span className="flex items-center gap-2 font-semibold text-slate-700">
                                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-[10px] font-black text-slate-500"><TestTubes className="h-3 w-3" /></span>
                                {t.Test ?? '—'}
                                <span className="text-[10px] font-normal text-slate-400">#{t.TestId}</span>
                              </span>
                            </td>
                            <td className="px-4 py-2">
                              <input
                                type="number"
                                className={`w-full rounded-lg border px-3 py-1.5 text-right text-sm outline-none transition ${
                                  percentChanged && isMod
                                    ? 'border-amber-300 bg-white font-black text-amber-700 focus:border-amber-500 focus:ring-2 focus:ring-amber-100'
                                    : 'border-slate-300 bg-white focus:border-sky-400 focus:ring-2 focus:ring-sky-100'
                                } disabled:bg-slate-100`}
                                value={percentVal}
                                onChange={(e) => e ? setField(t.TestId, 'percent', e.target.value) : null}
                                disabled={!selectedReferalId}
                                min={0}
                              />
                            </td>
                            <td className="px-4 py-2">
                              <input
                                type="number"
                                className={`w-full rounded-lg border px-3 py-1.5 text-right text-sm outline-none transition ${
                                  isMod
                                    ? 'border-amber-300 bg-white font-black text-amber-700 focus:border-amber-500 focus:ring-2 focus:ring-amber-100'
                                    : 'border-slate-300 bg-white focus:border-sky-400 focus:ring-2 focus:ring-sky-100'
                                } disabled:bg-slate-100`}
                                value={rateVal}
                                onChange={(e) => e ? setField(t.TestId, 'rate', e.target.value) : null}
                                disabled={!selectedReferalId}
                                min={0}
                              />
                            </td>
                          </tr>
                        )
                      })}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}