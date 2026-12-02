'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, Building2, RefreshCw, Save, Search, Sparkles, HandCoins, SlidersHorizontal, X } from 'lucide-react'
import { swalAlert, swalSuccess } from '@/lib/swal'

type Company = { CashlessId: number; Cashless: string }
type OtherCharge = {
  OtherChargesId: number; OtherCharges: string | null
  Rate: number | null; ICU: number | null; CAB: number | null; SUIT: number | null
}
type SavedRate = {
  id: number; CashlessId: number | null; other_charges_id: number | null
  rate: number | null; icu: number | null; cab: number | null; suit: number | null; CreatedAt: string | null
  company_name: string | null; OtherCharges: string | null
  other_charges_default_rate: number | null; default_icu: number | null; default_cab: number | null; default_suit: number | null
}
type RateEntry = {
  rate: number | ''; icu: number | ''; cab: number | ''; suit: number | ''
  id: number | null; dr: number; di: number; dc: number; ds: number
}

function num(v: number | null | undefined): number {
  return parseFloat(String(v ?? 0)) || 0
}

export default function CompanyWiseOtherChargesRatePage({ embedded = false }: { embedded?: boolean }) {
  const [companies, setCompanies] = useState<Company[]>([])
  const [charges, setCharges] = useState<OtherCharge[]>([])
  const [rates, setRates] = useState<Record<number, RateEntry>>({})
  const [selectedCompanyId, setSelectedCompanyId] = useState('')
  const [searchItem, setSearchItem] = useState('')
  const [searchCompany, setSearchCompany] = useState('')
  const [loading, setLoading] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)
  const [changesCount, setChangesCount] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [filterOpen, setFilterOpen] = useState(false)

  const buildRates = useCallback((items: OtherCharge[]) => {
    const obj: Record<number, RateEntry> = {}
    items.forEach((item) => {
      obj[item.OtherChargesId] = {
        rate: num(item.Rate), icu: num(item.ICU), cab: num(item.CAB), suit: num(item.SUIT),
        id: null, dr: num(item.Rate), di: num(item.ICU), dc: num(item.CAB), ds: num(item.SUIT),
      }
    })
    return obj
  }, [])

  useEffect(() => {
    Promise.all([
      fetch('/api/cashless').then((x) => x.json()),
      fetch('/api/other-charges').then((x) => x.json()),
    ])
      .then(([comp, chargesRes]) => {
        if (comp.success) setCompanies(comp.data)
        if (chargesRes.success) {
          setCharges(chargesRes.data)
          setRates(buildRates(chargesRes.data))
        }
      })
      .catch(() => {})
  }, [buildRates])

  const loadCompanyRates = useCallback(
    async (companyId: string) => {
      if (!companyId) return
      try {
        const res = await fetch(`/api/company-wise-other-charges?cashlessId=${companyId}`).then((x) => x.json())
        if (!res.success) return
        const next = buildRates(charges)
        res.data.forEach((r: SavedRate) => {
          const entry = next[r.other_charges_id ?? -1]
          if (entry) {
            entry.rate = r.rate ?? entry.rate
            entry.icu = r.icu ?? entry.icu
            entry.cab = r.cab ?? entry.cab
            entry.suit = r.suit ?? entry.suit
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
    [buildRates, charges]
  )

  useEffect(() => {
    if (!selectedCompanyId) {
      setHasChanges(false)
      setChangesCount(0)
      setRates(buildRates(charges))
    } else {
      setLoading(true)
      loadCompanyRates(selectedCompanyId).finally(() => setLoading(false))
    }
  }, [selectedCompanyId, loadCompanyRates, buildRates, charges])

  const handleCompanySelect = (companyId: string) => {
    setSelectedCompanyId(companyId)
    setError(null)
  }

  const handleRateChange = (otherChargesId: number, field: 'rate' | 'icu' | 'cab' | 'suit', value: string) => {
    const rateValue = value === '' ? ('' as const) : parseFloat(value)
    setRates((prev) => ({ ...prev, [otherChargesId]: { ...prev[otherChargesId], [field]: rateValue } }))
  }

  const changedCount = useMemo(() => {
    let count = 0
    for (const d of Object.values(rates)) {
      if (
        (d.rate !== '' && d.rate !== d.dr) ||
        (d.icu !== '' && d.icu !== d.di) ||
        (d.cab !== '' && d.cab !== d.dc) ||
        (d.suit !== '' && d.suit !== d.ds)
      ) count++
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
      let savedCount = 0
      for (const [otherChargesId, d] of Object.entries(rates)) {
        const rate = d.rate === '' ? Number.NaN : parseFloat(String(d.rate))
        const icu = d.icu === '' ? Number.NaN : parseFloat(String(d.icu))
        const cab = d.cab === '' ? Number.NaN : parseFloat(String(d.cab))
        const suit = d.suit === '' ? Number.NaN : parseFloat(String(d.suit))
        if (
          (rate !== d.dr) || (icu !== d.di) || (cab !== d.dc) || (suit !== d.ds)
        ) {
          const payload = {
            cashlessId: parseInt(selectedCompanyId, 10),
            otherChargesId: parseInt(otherChargesId, 10),
            rate: Number.isNaN(rate) ? d.dr : rate,
            icu: Number.isNaN(icu) ? d.di : icu,
            cab: Number.isNaN(cab) ? d.dc : cab,
            suit: Number.isNaN(suit) ? d.ds : suit,
          }
          const url = d.id ? `/api/company-wise-other-charges/${d.id}` : '/api/company-wise-other-charges'
          const method = d.id ? 'PUT' : 'POST'
          const res = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
          if (!res.ok) throw new Error('some saves failed')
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

  const filteredCharges = useMemo(() => {
    const q = searchItem.toLowerCase()
    return charges.filter((item) => !q || item.OtherCharges?.toLowerCase().includes(q))
  }, [charges, searchItem])

  const fieldCls = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100'

  const rateFieldCls = (changed: boolean) =>
    `w-full rounded-lg border px-3 py-1.5 text-right text-sm outline-none transition ${
      changed ? 'border-amber-300 bg-white font-black text-amber-700 focus:border-amber-500 focus:ring-2 focus:ring-amber-100'
      : 'border-slate-300 bg-white focus:border-violet-400 focus:ring-2 focus:ring-violet-100'
    } disabled:bg-slate-100 disabled:text-slate-400`

  const rowChanged = (entry?: RateEntry) => {
    if (!entry) return false
    return (
      (entry.rate !== '' && entry.rate !== entry.dr) ||
      (entry.icu !== '' && entry.icu !== entry.di) ||
      (entry.cab !== '' && entry.cab !== entry.dc) ||
      (entry.suit !== '' && entry.suit !== entry.ds)
    )
  }

  return (
    <div className={`${embedded ? 'relative flex min-h-0 flex-1 flex-col space-y-3' : 'relative flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3'}`} style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg p-1 hover:bg-red-100">✕</button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-600 via-orange-600 to-rose-600 p-5 text-white shadow-lg">
        <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 right-1/3 h-40 w-40 rounded-full bg-orange-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-white/15 p-3 backdrop-blur"><HandCoins className="h-7 w-7" /></div>
            <div>
              <h1 className="text-xl font-black tracking-tight">Company Wise Other Charges Rate</h1>
              <p className="flex items-center gap-1.5 text-sm text-orange-50/90"><Sparkles className="h-3.5 w-3.5" /> Override other charges per insurance / TPA company</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="hidden rounded-xl bg-white/10 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-[11px] uppercase tracking-wide text-orange-100">Charges</div>
              <div className="text-2xl font-black leading-none">{filteredCharges.length}</div>
            </div>
            <div className={`hidden rounded-xl px-4 py-2 text-center backdrop-blur sm:block ${changedCount > 0 ? 'bg-amber-400/30' : 'bg-white/10'}`}>
              <div className="text-[11px] uppercase tracking-wide text-orange-100">Changed</div>
              <div className={`text-2xl font-black leading-none ${changedCount > 0 ? 'text-amber-100' : ''}`}>{changedCount}</div>
            </div>
            <div className="flex w-full items-center gap-2 rounded-xl border border-white/20 bg-white/15 py-2 pl-3 pr-1 backdrop-blur transition focus-within:border-white/40 focus-within:bg-white/25 sm:w-52">
              <Search className="h-4 w-4 shrink-0 text-orange-100" />
              <input
                type="text"
                placeholder="Search Other Charges…"
                value={searchItem}
                onChange={(e) => setSearchItem(e.target.value)}
                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-orange-100/70"
              />
            </div>
            <button
              onClick={handleSave}
              disabled={loading || !selectedCompanyId || changedCount === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-black text-orange-700 shadow-lg transition hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> {loading ? 'Saving…' : 'Save All'}
            </button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-2.5 py-1 text-xs font-black text-white"><Activity className="h-3.5 w-3.5" /> Other Charges</span>
            {selectedCompany && <span className="text-xs font-semibold text-slate-500">rates for <span className="text-orange-700">{selectedCompany.Cashless}</span></span>}
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="rounded-lg bg-slate-100 px-2 py-1 text-slate-600">{filteredCharges.length} charges</span>
            <span className={`rounded-lg px-2 py-1 ${changedCount > 0 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
              {changedCount > 0 ? `${changedCount} changed` : 'No changes'}
            </span>
            <button
              onClick={() => { setError(null); setRates(buildRates(charges)); loadCompanyRates(selectedCompanyId) }}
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
                  <th className="px-4 py-3">Other Charges</th>
                  <th className="px-4 py-3 text-right">General Rate</th>
                  <th className="px-4 py-3 text-right">ICU Rate</th>
                  <th className="px-4 py-3 text-right">Cabin Rate</th>
                  <th className="px-4 py-3 text-right">Suite Rate</th>
                  <th className="px-4 py-3 text-center w-[90px]">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredCharges.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">No other charges found for the selected filters.</td></tr>
                ) : filteredCharges.map((item, index) => {
                  const entry = rates[item.OtherChargesId]
                  const changed = rowChanged(entry)
                  return (
                    <tr key={item.OtherChargesId} className={`border-b border-slate-100 transition-colors ${changed ? 'bg-amber-50/70 hover:bg-amber-50' : 'hover:bg-orange-50/40'}`}>
                      <td className="px-4 py-2 text-xs font-bold text-slate-300">{index + 1}</td>
                      <td className="px-4 py-2">
                        <span className="flex items-center gap-2 font-semibold text-slate-700">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-[10px] font-black text-slate-500"><HandCoins className="h-3 w-3" /></span>
                          {item.OtherCharges ?? '—'}
                        </span>
                      </td>
                      {(['rate', 'icu', 'cab', 'suit'] as const).map((f) => {
                        const val = entry?.[f]
                        const defaultVal = entry
                          ? {
                              rate: entry.dr, icu: entry.di, cab: entry.dc, suit: entry.ds,
                            }[f]
                          : num(item[f === 'rate' ? 'Rate' : f === 'icu' ? 'ICU' : f === 'cab' ? 'CAB' : 'SUIT'])
                        const currentNum = val === '' || val == null ? null : parseFloat(String(val))
                        const changedField = currentNum != null && currentNum !== defaultVal
                        return (
                          <td key={f} className="px-2 py-2 first:px-4">
                            <input
                              type="number"
                              min="0"
                              value={entry?.[f] ?? ''}
                              onChange={(e) => handleRateChange(item.OtherChargesId, f, e.target.value)}
                              placeholder={defaultVal.toFixed(2)}
                              disabled={!selectedCompanyId}
                              className={rateFieldCls(changedField)}
                            />
                          </td>
                        )
                      })}
                      <td className="px-4 py-2 text-center">
                        {changed ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-700">Updated</span>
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
            className="float-filter group pointer-events-auto inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-orange-600 to-rose-600 px-4 py-3 text-sm font-black text-white shadow-xl shadow-orange-500/40 ring-2 ring-white/70 transition hover:from-orange-500 hover:to-rose-500"
          >
            <SlidersHorizontal className="h-4 w-4 transition-transform group-hover:rotate-12" />
            Filter
            {selectedCompanyId && (
              <span className="rounded-full bg-white/25 px-2 py-0.5 text-[10px] font-bold">1</span>
            )}
          </button>
        ) : (
          <div className="filter-pop-in pointer-events-auto flex max-h-[calc(100%-1rem)] w-[21rem] flex-col overflow-hidden rounded-2xl border border-orange-200 bg-white shadow-2xl shadow-orange-500/25">
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-orange-600 to-rose-600 px-4 py-3 text-white">
              <span className="flex items-center gap-2 text-sm font-black"><SlidersHorizontal className="h-4 w-4" /> Filters</span>
              <button onClick={() => setFilterOpen(false)} title="Close filters" className="rounded-lg p-1 transition hover:bg-white/20">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="theme-scroll min-h-0 flex-1 overflow-auto p-4">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                <Building2 className="h-3.5 w-3.5" /> Select Company {selectedCompanyId && <span className="text-orange-600">· selected</span>}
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
                      selectedCompanyId === String(c.CashlessId) ? 'bg-orange-600 font-bold text-white shadow' : 'text-slate-700 hover:bg-orange-50'
                    }`}
                  >
                    {c.Cashless}
                    {selectedCompanyId === String(c.CashlessId) && <span className="text-orange-100">✓</span>}
                  </button>
                ))}
              </div>
              {hasChanges && selectedCompanyId && (
                <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                  ✅ Previously changed <strong>{changesCount}</strong> other charge rate(s) for <strong>{selectedCompany?.Cashless}</strong>.
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 border-t border-slate-100 p-3">
              <button
                onClick={() => { setSelectedCompanyId(''); setSearchCompany(''); setHasChanges(false); setChangesCount(0); setRates(buildRates(charges)); }}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-500 transition hover:bg-slate-50"
              >
                Reset
              </button>
              <button
                onClick={() => setFilterOpen(false)}
                className="flex-1 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 px-3 py-2 text-xs font-black text-white shadow transition hover:from-orange-500 hover:to-rose-500"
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