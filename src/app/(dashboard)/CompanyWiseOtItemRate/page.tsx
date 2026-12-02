'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, ArrowDown, ArrowUp, Building2, RefreshCw, Save, Search, Sparkles, Syringe, SlidersHorizontal, X } from 'lucide-react'
import { swalAlert, swalSuccess } from '@/lib/swal'

type Company = { CashlessId: number; Cashless: string }
type Category = { OtCategoryId: number; OtCategory: string }
type OtItem = { OtItemId: number; OtItem: string | null; OtCategoryId: number | null; OtCategory: string | null; Rate: number | null }
type SavedRate = {
  id: number; CashlessId: number | null; ot_item_id: number | null; rate: number | null; CreatedAt: string | null
  company_name: string | null; OtItem: string | null; ot_item_default_rate: number | null; OtCategory: string | null
}
type RateEntry = { rate: number | ''; id: number | null; defaultRate: number }

export default function CompanyWiseOtItemRatePage({ embedded = false }: { embedded?: boolean }) {
  const [companies, setCompanies] = useState<Company[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [otItems, setOtItems] = useState<OtItem[]>([])
  const [rates, setRates] = useState<Record<number, RateEntry>>({})
  const [selectedCompanyId, setSelectedCompanyId] = useState('')
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [searchItem, setSearchItem] = useState('')
  const [searchCompany, setSearchCompany] = useState('')
  const [loading, setLoading] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)
  const [changesCount, setChangesCount] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [filterOpen, setFilterOpen] = useState(false)

  const buildRates = useCallback((items: OtItem[]) => {
    const obj: Record<number, RateEntry> = {}
    items.forEach((item) => {
      const defaultRate = parseFloat(String(item.Rate ?? 0)) || 0
      obj[item.OtItemId] = { rate: defaultRate, id: null, defaultRate }
    })
    return obj
  }, [])

  useEffect(() => {
    Promise.all([
      fetch('/api/cashless').then((x) => x.json()),
      fetch('/api/ot-item/categories').then((x) => x.json()),
      fetch('/api/ot-item?status=all').then((x) => x.json()),
    ])
      .then(([comp, cats, items]) => {
        if (comp.success) setCompanies(comp.data)
        if (cats.success) setCategories(cats.data)
        if (items.success) {
          setOtItems(items.data)
          setRates(buildRates(items.data))
        }
      })
      .catch(() => {})
  }, [buildRates])

  const loadCompanyRates = useCallback(
    async (companyId: string) => {
      if (!companyId) return
      try {
        const res = await fetch(`/api/company-wise-ot-item-rate?cashlessId=${companyId}`).then((x) => x.json())
        if (!res.success) return
        const next = buildRates(otItems)
        res.data.forEach((r: SavedRate) => {
          const entry = next[r.ot_item_id ?? -1]
          if (entry) {
            entry.rate = parseFloat(String(r.rate)) || 0
            entry.id = r.id
          }
        })
        setRates(next)
        setHasChanges(res.data.length > 0)
        setChangesCount(res.data.length)
      } catch {
        setError('Failed to fetch company rates')
      }
    },
    [buildRates, otItems]
  )

  useEffect(() => {
    if (!selectedCompanyId) {
      setHasChanges(false)
      setChangesCount(0)
      setRates(buildRates(otItems))
    } else {
      setLoading(true)
      loadCompanyRates(selectedCompanyId).finally(() => setLoading(false))
    }
  }, [selectedCompanyId, loadCompanyRates, buildRates, otItems])

  const handleCompanySelect = (companyId: string) => {
    setSelectedCompanyId(companyId)
    setError(null)
  }

  const handleRateChange = (otItemId: number, value: string) => {
    const rateValue = value === '' ? ('' as const) : parseFloat(value)
    setRates((prev) => ({ ...prev, [otItemId]: { ...prev[otItemId], rate: rateValue } }))
  }

  const changedCount = useMemo(() => {
    let count = 0
    for (const d of Object.values(rates)) {
      const current = d.rate === '' ? null : parseFloat(String(d.rate))
      if (current != null && current !== d.defaultRate) count++
    }
    return count
  }, [rates])

  const handleSave = async () => {
    if (!selectedCompanyId) {
      swalAlert('Please select a company before saving.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const savePromises: { ok: boolean }[] = []
      let savedCount = 0
      for (const [otItemId, d] of Object.entries(rates)) {
        const currentRate = parseFloat(String(d.rate || 0))
        const defaultRate = parseFloat(String(d.defaultRate || 0))
        if (currentRate !== defaultRate && !Number.isNaN(currentRate)) {
          const payload = {
            cashlessId: parseInt(selectedCompanyId, 10),
            otItemId: parseInt(otItemId, 10),
            rate: currentRate,
          }
          const url = d.id ? `/api/company-wise-ot-item-rate/${d.id}` : '/api/company-wise-ot-item-rate'
          const method = d.id ? 'PUT' : 'POST'
          const res = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
          if (!res.ok) throw new Error('some saves failed')
          savePromises.push({ ok: true })
          savedCount++
        }
      }
      swalSuccess(`Successfully saved ${savedCount} rate change(s)!`)
      await loadCompanyRates(selectedCompanyId)
    } catch (e) {
      console.error('Error saving:', e)
      setError('Error saving data. Please check the console for details.')
    } finally {
      setLoading(false)
    }
  }

  const filteredCompanyCompanies = companies.filter((c) => c.Cashless?.toLowerCase().includes(searchCompany.toLowerCase()))
  const selectedCompany = companies.find((c) => c.CashlessId === parseInt(selectedCompanyId, 10))

  const filteredOtItems = useMemo(() => {
    const q = searchItem.toLowerCase()
    return otItems.filter((item) => {
      const matchesSearch =
        !q || item.OtItem?.toLowerCase().includes(q) || item.OtCategory?.toLowerCase().includes(q)
      const matchesCategory =
        !selectedCategoryId || item.OtCategoryId === parseInt(selectedCategoryId, 10)
      return matchesSearch && matchesCategory
    })
  }, [otItems, searchItem, selectedCategoryId])

  const fieldCls = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100'

  return (
    <div className={`${embedded ? 'relative flex min-h-0 flex-1 flex-col space-y-3' : 'relative flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3'}`} style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg p-1 hover:bg-red-100">✕</button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-700 via-indigo-600 to-blue-700 p-5 text-white shadow-lg">
        <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 right-1/3 h-40 w-40 rounded-full bg-indigo-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-white/15 p-3 backdrop-blur"><Syringe className="h-7 w-7" /></div>
            <div>
              <h1 className="text-xl font-black tracking-tight">Company Wise OT Item Rate</h1>
              <p className="flex items-center gap-1.5 text-sm text-indigo-50/90"><Sparkles className="h-3.5 w-3.5" /> Override OT item rates per insurance / TPA company</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden rounded-xl bg-white/10 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-[11px] uppercase tracking-wide text-indigo-100">OT Items</div>
              <div className="text-2xl font-black leading-none">{filteredOtItems.length}</div>
            </div>
            <div className={`hidden rounded-xl px-4 py-2 text-center backdrop-blur sm:block ${changedCount > 0 ? 'bg-amber-400/25' : 'bg-white/10'}`}>
              <div className="text-[11px] uppercase tracking-wide text-indigo-100">Changed</div>
              <div className={`text-2xl font-black leading-none ${changedCount > 0 ? 'text-amber-200' : ''}`}>{changedCount}</div>
            </div>
            <div className="flex w-full items-center gap-2 rounded-xl border border-white/20 bg-white/15 py-2 pl-3 pr-1 backdrop-blur transition focus-within:border-white/40 focus-within:bg-white/25 sm:w-52">
              <Search className="h-4 w-4 shrink-0 text-indigo-100" />
              <input
                type="text"
                placeholder="Search OT Item…"
                value={searchItem}
                onChange={(e) => setSearchItem(e.target.value)}
                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-indigo-100/70"
              />
            </div>
            <button
              onClick={handleSave}
              disabled={loading || !selectedCompanyId || changedCount === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-black text-violet-700 shadow-lg transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> {loading ? 'Saving…' : 'Save All'}
            </button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-black text-white"><Activity className="h-3.5 w-3.5" /> OT Item Rates</span>
            {selectedCompany && <span className="text-xs font-semibold text-slate-500">rates for <span className="text-violet-700">{selectedCompany.Cashless}</span></span>}
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="rounded-lg bg-slate-100 px-2 py-1 text-slate-600">{filteredOtItems.length} items</span>
            <span className={`rounded-lg px-2 py-1 ${changedCount > 0 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
              {changedCount > 0 ? `${changedCount} changed` : 'No changes'}
            </span>
            <button
              onClick={() => { setError(null); setRates(buildRates(otItems)); loadCompanyRates(selectedCompanyId) }}
              disabled={!selectedCompanyId}
              title="Refresh"
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="theme-scroll min-h-0 flex-1 overflow-auto">
          {loading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />)}
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 bg-white">
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3 w-[40px]">#</th>
                  <th className="px-4 py-3">OT Item</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Default Rate</th>
                  <th className="px-4 py-3 text-right">Company Rate</th>
                  <th className="px-4 py-3 text-center w-[110px]">Difference</th>
                </tr>
              </thead>
              <tbody>
                {filteredOtItems.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-400">No OT items found for the selected filters.</td></tr>
                ) : filteredOtItems.map((item, index) => {
                  const entry = rates[item.OtItemId]
                  const defaultRate = entry?.defaultRate ?? (parseFloat(String(item.Rate ?? 0)) || 0)
                  const rate = entry?.rate
                  const currentNum = rate === '' || rate == null ? null : parseFloat(String(rate))
                  const diff = currentNum != null ? currentNum - defaultRate : null
                  const changed = diff != null && Math.abs(diff) > 0.001
                  return (
                    <tr key={item.OtItemId} className={`border-b border-slate-100 transition-colors ${changed ? 'bg-amber-50/70 hover:bg-amber-50' : 'hover:bg-violet-50/40'}`}>
                      <td className="px-4 py-2.5 text-xs font-bold text-slate-300">{index + 1}</td>
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-2 font-semibold text-slate-700">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-[10px] font-black text-slate-500"><Syringe className="h-3 w-3" /></span>
                          {item.OtItem ?? '—'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        {item.OtCategory ? (
                          <span className="rounded-lg bg-violet-50 px-2 py-0.5 text-[11px] font-bold text-violet-700 ring-1 ring-violet-100">{item.OtCategory}</span>
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-400">₹{defaultRate.toFixed(2)}</td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number"
                          min="0"
                          value={entry?.rate ?? ''}
                          onChange={(e) => handleRateChange(item.OtItemId, e.target.value)}
                          placeholder={defaultRate.toFixed(2)}
                          disabled={!selectedCompanyId}
                          className={`w-full rounded-lg border px-3 py-1.5 text-right text-sm outline-none transition ${
                            changed ? 'border-amber-300 bg-white font-black text-amber-700 focus:border-amber-500 focus:ring-2 focus:ring-amber-100'
                            : 'border-slate-300 bg-white focus:border-violet-400 focus:ring-2 focus:ring-violet-100'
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
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-2 z-20 flex justify-end pr-4">
        {!filterOpen ? (
          <button
            onClick={() => setFilterOpen(true)}
            className="float-filter group pointer-events-auto inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-3 text-sm font-black text-white shadow-xl shadow-violet-500/40 ring-2 ring-white/70 transition hover:from-violet-500 hover:to-indigo-500"
          >
            <SlidersHorizontal className="h-4 w-4 transition-transform group-hover:rotate-12" />
            Filter
            {(selectedCompanyId || selectedCategoryId) && (
              <span className="rounded-full bg-white/25 px-2 py-0.5 text-[10px] font-bold">
                {selectedCompanyId ? '1' : '0'}
                {selectedCategoryId ? '+1' : ''}
              </span>
            )}
          </button>
        ) : (
          <div className="filter-pop-in pointer-events-auto flex max-h-[calc(100%-1rem)] w-[21rem] flex-col overflow-hidden rounded-2xl border border-violet-200 bg-white shadow-2xl shadow-violet-500/25">
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-3 text-white">
              <span className="flex items-center gap-2 text-sm font-black"><SlidersHorizontal className="h-4 w-4" /> Filters</span>
              <button onClick={() => setFilterOpen(false)} title="Close filters" className="rounded-lg p-1 transition hover:bg-white/20">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="theme-scroll min-h-0 flex-1 overflow-auto p-4">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                <Building2 className="h-3.5 w-3.5" /> Select Company {selectedCompanyId && <span className="text-violet-600">· selected</span>}
              </label>
              <div className="mb-2 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  value={searchCompany}
                  onChange={(e) => setSearchCompany(e.target.value)}
                  placeholder={`Search ${companies.length} companies…`}
                  className="w-full bg-transparent py-2 text-sm outline-none"
                />
              </div>
              <div className="theme-scroll max-h-44 overflow-auto rounded-xl border border-slate-100 p-1.5">
                {filteredCompanyCompanies.length === 0 && (
                  <div className="px-3 py-4 text-center text-xs text-slate-400">No companies found</div>
                )}
                {filteredCompanyCompanies.map((c) => (
                  <button
                    key={c.CashlessId}
                    onClick={() => handleCompanySelect(String(c.CashlessId))}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition ${
                      selectedCompanyId === String(c.CashlessId) ? 'bg-violet-600 font-bold text-white shadow' : 'text-slate-700 hover:bg-violet-50'
                    }`}
                  >
                    {c.Cashless}
                    {selectedCompanyId === String(c.CashlessId) && <span className="text-violet-100">✓</span>}
                  </button>
                ))}
              </div>
              {hasChanges && selectedCompanyId && (
                <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                  ✅ Previously changed <strong>{changesCount}</strong> OT item rate(s) for <strong>{selectedCompany?.Cashless}</strong>.
                </div>
              )}

              <div className="mt-4">
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500"><SlidersHorizontal className="h-3.5 w-3.5" /> Filter by Category</label>
                <select className={fieldCls} value={selectedCategoryId} onChange={(e) => setSelectedCategoryId(e.target.value)}>
                  <option value="">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat.OtCategoryId} value={cat.OtCategoryId}>{cat.OtCategory}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 border-t border-slate-100 p-3">
              <button
                onClick={() => { setSelectedCompanyId(''); setSelectedCategoryId(''); setSearchCompany(''); setHasChanges(false); setChangesCount(0); setRates(buildRates(otItems)); }}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-500 transition hover:bg-slate-50"
              >
                Reset
              </button>
              <button
                onClick={() => setFilterOpen(false)}
                className="flex-1 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3 py-2 text-xs font-black text-white shadow transition hover:from-violet-500 hover:to-indigo-500"
              >
                Apply Filters
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}