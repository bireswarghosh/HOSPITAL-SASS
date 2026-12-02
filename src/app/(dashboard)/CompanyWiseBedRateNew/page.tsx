'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, ArrowDown, ArrowUp, BedDouble, Building2, RefreshCw, Save, Search, Sparkles } from 'lucide-react'
import { swalAlert, swalSuccess } from '@/lib/swal'

type Company = { CashlessId: number; Cashless: string }
type Department = { DepartmentId: number; Department: string }
type Bed = { BedId: number; Bed: string; DepartmentId: number | null; TotalCh: number | null }
type SavedRate = {
  id: number; CashlessId: number | null; department_id: number | null; bed_id: number | null
  rate: number | null; CreatedAt: string | null
  company_name: string | null; Department: string | null; Bed: string | null; bed_default_rate: number | null
}
type BedRateEntry = { rate: number | ''; id: number | null; defaultRate: number }

export default function CompanyWiseBedRateNewPage({ embedded = false }: { embedded?: boolean }) {
  const [companies, setCompanies] = useState<Company[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [allBeds, setAllBeds] = useState<Bed[]>([])
  const [selectedDepartment, setSelectedDepartment] = useState<Department | null>(null)
  const [beds, setBeds] = useState<Bed[]>([])
  const [bedRates, setBedRates] = useState<Record<number, BedRateEntry>>({})
  const [selectedCompanyId, setSelectedCompanyId] = useState('')
  const [loading, setLoading] = useState(false)
  const [searchDept, setSearchDept] = useState('')
  const [searchCompany, setSearchCompany] = useState('')
  const [hasChanges, setHasChanges] = useState(false)
  const [changesCount, setChangesCount] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const fetchCompanies = useCallback(async () => {
    try {
      const r = await fetch('/api/cashless').then(x=>x.json())
      if (r.success) setCompanies(r.data)
    } catch { /* ignore */ }
  }, [])

  const fetchDepartments = useCallback(async () => {
    try {
      const r = await fetch('/api/company-wise-bed-rate/departments').then(x=>x.json())
      if (r.success) setDepartments(r.data)
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    fetchCompanies()
    fetchDepartments()
    fetch('/api/company-wise-bed-rate/beds').then(r=>r.json()).then(r => { if (r.success) setAllBeds(r.data) }).catch(() => {})
  }, [fetchCompanies, fetchDepartments])

  const fetchBedRates = useCallback(async (companyId: string, department: Department) => {
    setLoading(true); setError(null)
    setBeds([])
    try {
      const filteredBeds = allBeds.filter((b) => b.DepartmentId === department.DepartmentId)
      setBeds(filteredBeds)

      const ratesObj: Record<number, BedRateEntry> = {}
      filteredBeds.forEach((bed) => {
        const defaultRate = parseFloat(String(bed.TotalCh ?? 0)) || 0
        ratesObj[bed.BedId] = { rate: defaultRate, id: null, defaultRate }
      })

      if (companyId) {
        const ratesRes = await fetch(`/api/company-wise-bed-rate?cashlessId=${companyId}`).then(x=>x.json())
        if (ratesRes.success) {
          ratesRes.data.forEach((r: SavedRate) => {
            if (r.department_id === department.DepartmentId && ratesObj[r.bed_id ?? -1]) {
              ratesObj[r.bed_id ?? -1].rate = parseFloat(String(r.rate)) || 0
              ratesObj[r.bed_id ?? -1].id = r.id
            }
          })
        }
      }
      setBedRates(ratesObj)
    } catch {
      setError('Failed to fetch bed rates')
    } finally {
      setLoading(false)
    }
  }, [allBeds])

  useEffect(() => {
    if (selectedDepartment) {
      fetchBedRates(selectedCompanyId, selectedDepartment)
    } else {
      setBeds([])
      setBedRates({})
    }
  }, [selectedCompanyId, selectedDepartment, fetchBedRates])

  const handleCompanySelect = async (companyId: string) => {
    setSelectedCompanyId(companyId)
    setHasChanges(false)
    setChangesCount(0)
    if (companyId) {
      try {
        const res = await fetch(`/api/company-wise-bed-rate?cashlessId=${companyId}`).then(x=>x.json())
        if (res.success && res.data.length > 0) {
          setHasChanges(true)
          setChangesCount(res.data.length)
        }
      } catch { /* ignore */ }
    }
  }

  const handleRateChange = (bedId: number, value: string) => {
    const rateValue = value === '' ? ('' as const) : parseFloat(value)
    setBedRates((prev) => ({
      ...prev,
      [bedId]: { ...prev[bedId], rate: rateValue },
    }))
  }

  const changedCount = useMemo(() => {
    let count = 0
    for (const data of Object.values(bedRates)) {
      const current = data.rate === '' ? null : parseFloat(String(data.rate))
      if (current != null && current !== data.defaultRate) count++
    }
    return count
  }, [bedRates])

  const handleSave = async () => {
    if (!selectedCompanyId || !selectedDepartment) {
      swalAlert('Please select a company and a department before saving.')
      return
    }
    setLoading(true); setError(null)
    try {
      const savePromises: Promise<{ ok: boolean; json: () => Promise<{ success: boolean }> }>[] = []
      let savedCount = 0
      for (const [bedId, data] of Object.entries(bedRates)) {
        const currentRate = parseFloat(String(data.rate || 0))
        const defaultRate = parseFloat(String(data.defaultRate || 0))
        if (currentRate !== defaultRate && !Number.isNaN(currentRate)) {
          const payload = {
            cashlessId: parseInt(selectedCompanyId, 10),
            departmentId: selectedDepartment.DepartmentId,
            bedId: parseInt(bedId, 10),
            rate: currentRate,
          }
          const url = data.id ? `/api/company-wise-bed-rate/${data.id}` : '/api/company-wise-bed-rate'
          const method = data.id ? 'PUT' : 'POST'
          savePromises.push(fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }))
          savedCount++
        }
      }
      const results = await Promise.all(savePromises)
      const allOk = results.every((r) => r.ok)
      if (!allOk) throw new Error('some saves failed')
      swalSuccess(`Successfully saved ${savedCount} rate change(s)!`)
      fetchBedRates(selectedCompanyId, selectedDepartment)
      await handleCompanySelect(selectedCompanyId)
    } catch (e) {
      console.error('Error saving:', e)
      setError('Error saving data. Please check the console for details.')
    } finally {
      setLoading(false)
    }
  }

  const filteredDepartments = useMemo(
    () => departments.filter((d) => d.Department?.toLowerCase().includes(searchDept.toLowerCase())),
    [departments, searchDept]
  )

  const bedCountByDept = useMemo(() => {
    const map: Record<number, number> = {}
    allBeds.forEach((b) => { if (b.DepartmentId != null) map[b.DepartmentId] = (map[b.DepartmentId] ?? 0) + 1 })
    return map
  }, [allBeds])

  const filteredCompanies = companies.filter((c) => c.Cashless?.toLowerCase().includes(searchCompany.toLowerCase()))
  const selectedCompany = companies.find((c) => c.CashlessId === parseInt(selectedCompanyId, 10))

  const fieldCls = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100'

  return (
    <div className={`${embedded ? 'flex min-h-0 flex-1 flex-col space-y-3' : 'flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3'}`} style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={()=>setError(null)} className="rounded-lg p-1 hover:bg-red-100">✕</button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-teal-600 via-emerald-600 to-cyan-700 p-5 text-white shadow-lg">
        <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 right-1/3 h-40 w-40 rounded-full bg-cyan-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-white/15 p-3 backdrop-blur"><BedDouble className="h-7 w-7" /></div>
            <div>
              <h1 className="text-xl font-black tracking-tight">Company Wise Bed Rate</h1>
              <p className="flex items-center gap-1.5 text-sm text-teal-50/90"><Sparkles className="h-3.5 w-3.5" /> Override bed rates per insurance / TPA company</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden rounded-xl bg-white/10 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-[11px] uppercase tracking-wide text-teal-100">Beds</div>
              <div className="text-2xl font-black leading-none">{beds.length}</div>
            </div>
            <div className={`hidden rounded-xl px-4 py-2 text-center backdrop-blur sm:block ${changedCount > 0 ? 'bg-amber-400/25' : 'bg-white/10'}`}>
              <div className="text-[11px] uppercase tracking-wide text-teal-100">Changed</div>
              <div className={`text-2xl font-black leading-none ${changedCount > 0 ? 'text-amber-200' : ''}`}>{changedCount}</div>
            </div>
            <button
              onClick={handleSave}
              disabled={loading || !selectedCompanyId || !selectedDepartment || changedCount === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-black text-teal-700 shadow-lg transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> {loading ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="relative col-span-3 lg:col-span-1">
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500"><Building2 className="h-3.5 w-3.5" /> Select Company {selectedCompanyId && <span className="text-teal-600">· selected</span>}</label>
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 px-3">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input value={searchCompany} onChange={e=>setSearchCompany(e.target.value)} placeholder={`Search ${companies.length} companies…`} className="w-full bg-transparent py-2.5 text-sm outline-none" />
            </div>
            <div className="theme-scroll max-h-36 overflow-auto p-1.5">
              {filteredCompanies.length === 0 && (
                <div className="px-3 py-4 text-center text-xs text-slate-400">No companies found</div>
              )}
              {filteredCompanies.map((c) => (
                <button
                  key={c.CashlessId}
                  onClick={()=>handleCompanySelect(String(c.CashlessId))}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition ${
                    selectedCompanyId === String(c.CashlessId) ? 'bg-teal-600 font-bold text-white shadow' : 'text-slate-700 hover:bg-teal-50'
                  }`}
                >
                  {c.Cashless}
                  {selectedCompanyId === String(c.CashlessId) && <span className="text-teal-100">✓</span>}
                </button>
              ))}
            </div>
            {hasChanges && (
              <div className="mx-2 mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                ✅ You previously changed <strong>{changesCount}</strong> bed rate(s) for <strong>{selectedCompany?.Cashless}</strong>.
              </div>
            )}
          </div>
        </div>

        <div
          className={`relative col-span-3 lg:col-span-2 rounded-2xl border shadow-sm transition-all ${
            selectedCompanyId
              ? 'border-teal-200 bg-teal-50/40 ring-1 ring-teal-100'
              : 'border-slate-200 bg-slate-50/60'
          }`}
        >
          <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500"><Activity className="h-3.5 w-3.5" /> Department List</label>
              {!selectedCompanyId && <p className="text-xs text-amber-600">Select a company first, then pick a department.</p>}
            </div>
            <span className="rounded-lg bg-slate-700 px-2.5 py-1 text-xs font-black text-white">{filteredDepartments.length}</span>
          </div>
          <div className="theme-scroll max-h-44 overflow-auto px-4 pb-4 lg:max-h-52">
            {filteredDepartments.map((dept) => {
              const active = selectedDepartment?.DepartmentId === dept.DepartmentId
              const count = bedCountByDept[dept.DepartmentId] ?? 0
              return (
                <button
                  key={dept.DepartmentId}
                  onClick={()=>setSelectedDepartment(dept)}
                  disabled={!selectedCompanyId}
                  className={`mb-1 flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition ${
                    active ? 'bg-teal-600 font-bold text-white shadow' : count > 0 ? 'text-slate-700 hover:bg-teal-50' : 'text-slate-400'
                  } ${!selectedCompanyId ? 'cursor-not-allowed opacity-60' : ''}`}
                >
                  <span className="flex items-center gap-2">
                    {active && <Activity className="h-3.5 w-3.5" />}
                    {dept.Department}
                  </span>
                  <span className={`rounded-lg px-1.5 py-0.5 text-[11px] font-black ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>{count}</span>
                </button>
              )
            })}
            {filteredDepartments.length === 0 && <div className="py-4 text-center text-xs text-slate-400">No departments match your search</div>}
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {selectedDepartment ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-2.5 py-1 text-xs font-black text-white"><BedDouble className="h-3.5 w-3.5" /> {selectedDepartment.Department}</span>
                {selectedCompany && <span className="text-xs font-semibold text-slate-500">rates for <span className="text-teal-700">{selectedCompany.Cashless}</span></span>}
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className="rounded-lg bg-slate-100 px-2 py-1 text-slate-600">{beds.length} beds</span>
                <span className={`rounded-lg px-2 py-1 ${changedCount > 0 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                  {changedCount > 0 ? `${changedCount} changed` : 'No changes'}
                </span>
                <button onClick={()=>{ if (selectedDepartment) fetchBedRates(selectedCompanyId, selectedDepartment) }} title="Refresh" className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-500 hover:bg-slate-100"><RefreshCw className="h-3.5 w-3.5" /></button>
              </div>
            </div>
            <div className="theme-scroll min-h-0 flex-1 overflow-auto">
              {loading ? (
                <div className="space-y-2 p-4">
                  {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />)}
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-white">
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-3 w-[40px]">#</th>
                      <th className="px-4 py-3">Bed No</th>
                      <th className="px-4 py-3 text-right">Default Rate</th>
                      <th className="px-4 py-3 text-right">Company Rate</th>
                      <th className="px-4 py-3 text-center w-[110px]">Difference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {beds.length === 0 ? (
                      <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-400">No beds found for this department.</td></tr>
                    ) : beds.map((bed, index) => {
                      const entry = bedRates[bed.BedId]
                      const defaultRate = entry?.defaultRate ?? 0
                      const rate = entry?.rate
                      const currentNum = rate === '' || rate == null ? null : parseFloat(String(rate))
                      const diff = currentNum != null ? currentNum - defaultRate : null
                      const changed = diff != null && Math.abs(diff) > 0.001
                      return (
                        <tr key={bed.BedId} className={`border-b border-slate-100 transition-colors ${changed ? 'bg-amber-50/70 hover:bg-amber-50' : 'hover:bg-teal-50/40'}`}>
                          <td className="px-4 py-2.5 text-xs font-bold text-slate-300">{index + 1}</td>
                          <td className="px-4 py-2.5">
                            <span className="flex items-center gap-2 font-semibold text-slate-700">
                              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-[10px] font-black text-slate-500"><BedDouble className="h-3 w-3" /></span>
                              {bed.Bed}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-slate-400">₹{defaultRate.toFixed(2)}</td>
                          <td className="px-4 py-2.5">
                            <input
                              type="number"
                              value={entry?.rate ?? ''}
                              onChange={(e)=>handleRateChange(bed.BedId, e.target.value)}
                              placeholder={defaultRate.toFixed(2)}
                              disabled={!selectedCompanyId}
                              className={`w-full rounded-lg border px-3 py-1.5 text-right text-sm outline-none transition ${
                                changed ? 'border-amber-300 bg-white font-black text-amber-700 focus:border-amber-500 focus:ring-2 focus:ring-amber-100'
                                : 'border-slate-300 bg-white focus:border-teal-400 focus:ring-2 focus:ring-teal-100'
                              } disabled:bg-slate-100 disabled:text-slate-400`}
                            />
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            {changed ? (
                              <span className={`inline-flex items-center gap-0.5 rounded-lg px-2 py-0.5 text-[11px] font-black ${
                                diff! > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'
                              }`}>
                                {diff! > 0 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
                                ₹{Math.abs(diff!).toFixed(2)}
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-slate-300">—</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-teal-500"><BedDouble className="h-8 w-8" /></div>
            <div className="text-base font-black text-slate-700">Let&apos;s set up bed rates</div>
            <p className="max-w-md text-sm text-slate-500">
              <strong>1.</strong> Pick an insurance / TPA company from the selector above · <strong>2.</strong> Choose a department · <strong>3.</strong> Enter the company&apos;s rate per bed and hit <strong>Save Changes</strong>.
            </p>
            {!selectedCompanyId && <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-700">👆 Start by selecting a company</div>}
          </div>
        )}
      </div>
    </div>
  )
}