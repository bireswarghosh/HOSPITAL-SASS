'use client'

import { useCallback, useEffect, useState } from 'react'
import { Package as PackageIcon, PencilLine, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react'

import { swalConfirm, swalError, swalSuccess } from '@/lib/swal'
type Pkg = {
  PackageId: number; Package: string | null; DescId: number | null; Rate: number | null; GSTAmt: number | null
  AcGenLedDesc?: string | null
}

type Inclusion = { IncludeId: number; PackageId: number; IncHead: string; IncHeadRate: number | null }

type Ledger = { DescId: number; Desc: string }

export default function IndoorPackageMasterPage({ embedded = false }: { embedded?: boolean }) {
  const [packagesData, setPackagesData] = useState<Pkg[]>([])
  const [acGenLeds, setAcGenLeds] = useState<Ledger[]>([])
  const [inclusions, setInclusions] = useState<Inclusion[]>([])
  const [loading, setLoading] = useState(true)
  const [inclusionsLoading, setInclusionsLoading] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [showSidebar, setShowSidebar] = useState(false)
  const [editingPackage, setEditingPackage] = useState<Pkg | null>(null)
  const [form, setForm] = useState({ Package: '', DescId: '', Rate: '', GSTAmt: '' })
  const [includeForm, setIncludeForm] = useState({ IncHead: '', IncHeadRate: '' })
  const [editingInclude, setEditingInclude] = useState<Inclusion | null>(null)

  const fetchPackages = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const r = await fetch('/api/packages').then(x=>x.json())
      if (r.success) setPackagesData(r.data); else setError(r.error || 'Failed to fetch packages')
    } catch { setError('Failed to fetch packages') }
    setLoading(false)
  }, [])

  const fetchAcGenLeds = useCallback(async () => {
    try {
      const r = await fetch('/api/packages/ledgers').then(x=>x.json())
      if (r.success) setAcGenLeds(r.data)
    } catch { /* ignore */ }
  }, [])

  const fetchInclusions = useCallback(async (packageId: number) => {
    setInclusionsLoading(true)
    try {
      const r = await fetch(`/api/includes/package/${packageId}/includes`).then(x=>x.json())
      if (r.success) setInclusions(r.data)
    } catch { /* ignore */ }
    setInclusionsLoading(false)
  }, [])

  useEffect(() => {
    fetchPackages()
    fetchAcGenLeds()
  }, [fetchPackages, fetchAcGenLeds])

  const getLedgerName = (descId: number | null) => {
    const ledger = acGenLeds.find((l) => l.DescId === descId)
    return ledger ? ledger.Desc : descId != null ? String(descId) : 'N/A'
  }

  const filtered = packagesData.filter(
    (pkg) =>
      pkg.Package?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      pkg.PackageId?.toString().includes(searchTerm)
  )

  const handleOpenAdd = () => {
    setEditingPackage(null)
    setForm({ Package: '', DescId: '', Rate: '', GSTAmt: '' })
    setInclusions([])
    setIncludeForm({ IncHead: '', IncHeadRate: '' })
    setEditingInclude(null)
    setShowSidebar(true)
  }

  const handleEdit = (pkg: Pkg) => {
    setEditingPackage(pkg)
    setForm({
      Package: pkg.Package || '',
      DescId: pkg.DescId != null ? String(pkg.DescId) : '',
      Rate: pkg.Rate != null ? String(pkg.Rate) : '',
      GSTAmt: pkg.GSTAmt != null ? String(pkg.GSTAmt) : '',
    })
    setIncludeForm({ IncHead: '', IncHeadRate: '' })
    setEditingInclude(null)
    fetchInclusions(pkg.PackageId)
    setShowSidebar(true)
  }

  const handleDelete = async (pkg: Pkg) => {
    if (!await swalConfirm(`Are you sure you want to delete the package "${pkg.Package}"?`)) return
    setLoading(true); setError(null)
    try {
      const r = await fetch(`/api/packages/${pkg.PackageId}`, { method: 'DELETE' }).then(x=>x.json())
      if (r.success) { swalSuccess('Package deleted successfully!'); fetchPackages() } else { setError(r.error || 'Failed to delete'); setLoading(false) }
    } catch { setError('Failed to delete'); setLoading(false) }
  }

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.Package.trim()) return
    setLoading(true); setError(null)
    const dataToSend = {
      Package: form.Package.trim(),
      DescId: form.DescId ? parseInt(form.DescId, 10) : null,
      Rate: form.Rate !== '' ? parseFloat(form.Rate) : null,
      GSTAmt: form.GSTAmt !== '' ? parseFloat(form.GSTAmt) : null,
    }
    try {
      const r = editingPackage
        ? await fetch(`/api/packages/${editingPackage.PackageId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dataToSend) }).then(x=>x.json())
        : await fetch('/api/packages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dataToSend) }).then(x=>x.json())
      if (!r.success) { setError(r.error || 'Failed to save'); setLoading(false); return }
      if (editingPackage) {
        swalSuccess('Package updated successfully!')
        setShowSidebar(false)
        fetchPackages()
      } else if (r.data) {
        swalSuccess('Package created successfully!')
        const newPkg: Pkg = r.data
        setEditingPackage(newPkg)
        setForm({ Package: newPkg.Package || '', DescId: newPkg.DescId != null ? String(newPkg.DescId) : '', Rate: newPkg.Rate != null ? String(newPkg.Rate) : '', GSTAmt: newPkg.GSTAmt != null ? String(newPkg.GSTAmt) : '' })
        fetchInclusions(newPkg.PackageId)
      } else {
        setShowSidebar(false)
      }
      fetchPackages()
    } catch { setError('Failed to save'); setLoading(false) }
  }

  const handleSaveInclusion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingPackage || !includeForm.IncHead.trim()) return
    const dataToSend = {
      PackageId: editingPackage.PackageId,
      IncHead: includeForm.IncHead.trim(),
      IncHeadRate: includeForm.IncHeadRate !== '' ? parseFloat(includeForm.IncHeadRate) : null,
    }
    try {
      const r = editingInclude
        ? await fetch(`/api/includes/package/${editingPackage.PackageId}/include/${editingInclude.IncludeId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dataToSend) }).then(x=>x.json())
        : await fetch('/api/includes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dataToSend) }).then(x=>x.json())
      if (!r.success) { swalError('Failed to save inclusion: ' + (r.error || 'unknown error')); return }
      setIncludeForm({ IncHead: '', IncHeadRate: '' })
      setEditingInclude(null)
      fetchInclusions(editingPackage.PackageId)
    } catch { swalError('Failed to save inclusion') }
  }

  const handleEditInclusion = (inc: Inclusion) => {
    setEditingInclude(inc)
    setIncludeForm({ IncHead: inc.IncHead || '', IncHeadRate: inc.IncHeadRate != null ? String(inc.IncHeadRate) : '' })
  }

  const handleDeleteInclusion = async (inc: Inclusion) => {
    if (!editingPackage) return
    if (!await swalConfirm(`Delete inclusion "${inc.IncHead}"?`)) return
    try {
      const r = await fetch(`/api/includes/package/${editingPackage.PackageId}/include/${inc.IncludeId}`, { method: 'DELETE' }).then(x=>x.json())
      if (!r.success) { swalError('Failed to delete inclusion: ' + (r.error || 'unknown error')); return }
      fetchInclusions(editingPackage.PackageId)
    } catch { swalError('Failed to delete inclusion') }
  }

  const handleCancelIncludeEdit = () => {
    setEditingInclude(null)
    setIncludeForm({ IncHead: '', IncHeadRate: '' })
  }

  const fieldCls = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-fuchsia-400 focus:ring-2 focus:ring-fuchsia-100'

  return (
    <div className={`${embedded ? 'flex min-h-0 flex-1 flex-col space-y-3' : 'flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3'}`} style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={()=>setError(null)} className="rounded-lg p-1 hover:bg-red-100"><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-fuchsia-100/80 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-600 to-purple-600 text-white shadow-lg"><PackageIcon className="h-5 w-5" /></div>
            <div>
              <h1 className="text-lg font-black tracking-tight">Indoor Package Master</h1>
              <p className="text-xs text-slate-500">{loading ? 'Loading…' : `${filtered.length} package${filtered.length === 1 ? '' : 's'}`}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} placeholder="Search package..." className="w-52 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-fuchsia-400 focus:ring-2 focus:ring-fuchsia-100" />
              {searchTerm && <button onClick={()=>setSearchTerm('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-red-500">✕</button>}
            </div>
            <button onClick={()=>{ fetchPackages(); setShowSidebar(false) }} title="Refresh" className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50"><RefreshCw className="h-4 w-4" /></button>
            <button onClick={handleOpenAdd} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"><Plus className="h-4 w-4" /> Add Package</button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-white">
            <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3 w-[70px]">ID</th>
              <th className="px-4 py-3">Package Name</th>
              <th className="px-4 py-3">Account Ledger</th>
              <th className="px-4 py-3 text-right">Rate (₹)</th>
              <th className="px-4 py-3 text-right">GST (₹)</th>
              <th className="px-4 py-3 w-[140px]">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-fuchsia-500 border-t-transparent" />
              </td></tr>
            ) : filtered.length===0 ? (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">No data found</td></tr>
            ) : filtered.map((pkg) => (
              <tr key={pkg.PackageId} className="border-b border-slate-100 hover:bg-fuchsia-50/40">
                <td className="px-4 py-3 font-mono font-bold text-slate-400">{pkg.PackageId}</td>
                <td className="px-4 py-3 font-semibold text-slate-800">{pkg.Package || '-'}</td>
                <td className="px-4 py-3 text-slate-600">{pkg.AcGenLedDesc || getLedgerName(pkg.DescId)}</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-800">₹{Number(pkg.Rate || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-800">₹{Number(pkg.GSTAmt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                <td className="px-4 py-3 text-center">
                  <div className="flex items-center justify-start gap-2">
                    <button onClick={()=>handleEdit(pkg)} title="Edit / Manage Includes" className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"><PencilLine className="h-3 w-3" /> Edit</button>
                    <button onClick={()=>handleDelete(pkg)} title="Delete" className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-100"><Trash2 className="h-3 w-3" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      {showSidebar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={()=>setShowSidebar(false)} />
          <div className="relative flex max-h-[92vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">{editingPackage ? `✏️ Edit Package (${editingPackage.PackageId})` : '➕ Add Indoor Package'}</h3>
              <button onClick={()=>setShowSidebar(false)} className="rounded-lg p-1 text-white/70 hover:bg-white/10">✕</button>
            </div>
            <div className="overflow-y-auto p-6">
              <form onSubmit={handleSavePackage} className="space-y-4">
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">📦 Package Name *</span>
                  <input type="text" value={form.Package} onChange={e=>setForm({...form, Package: e.target.value})} required autoFocus className={fieldCls} />
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">🏦 Account Ledger *</span>
                  <select value={form.DescId} onChange={e=>setForm({...form, DescId: e.target.value})} required className={fieldCls}>
                    <option value="">Select Ledger</option>
                    {acGenLeds.map((item) => <option key={item.DescId} value={item.DescId}>{item.Desc}</option>)}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">💰 Rate (₹) *</span>
                    <input type="number" step="0.01" value={form.Rate} onChange={e=>setForm({...form, Rate: e.target.value})} required className={fieldCls} />
                  </label>
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">📊 GST Amount (₹)</span>
                    <input type="number" step="0.01" value={form.GSTAmt} onChange={e=>setForm({...form, GSTAmt: e.target.value})} className={fieldCls} />
                  </label>
                </div>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={()=>setShowSidebar(false)} disabled={loading} className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold">Cancel</button>
                  <button type="submit" disabled={loading} className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white disabled:opacity-60">{loading ? 'Saving…' : editingPackage ? 'Update Package' : 'Save & Continue'}</button>
                </div>
              </form>

              {editingPackage && (
                <div className="mt-6 border-t border-slate-200 pt-5">
                  <h6 className="mb-3 text-sm font-black text-slate-800">📋 Package Inclusions / Exclusions</h6>

                  <form onSubmit={handleSaveInclusion} className="mb-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="text-sm font-black text-slate-700">{editingInclude ? '✏️ Edit Inclusion' : '➕ Add Inclusion'}</div>
                    <label className="block">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Inclusion Head *</span>
                      <input type="text" placeholder="e.g. DIALYSIS CHARGES, CONSULTANT FEES" value={includeForm.IncHead} onChange={e=>setIncludeForm({...includeForm, IncHead: e.target.value})} required className={fieldCls} />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Rate (₹) (Optional - 0 for completely covered)</span>
                      <input type="number" step="0.01" placeholder="0.00" value={includeForm.IncHeadRate} onChange={e=>setIncludeForm({...includeForm, IncHeadRate: e.target.value})} className={fieldCls} />
                    </label>
                    <div className="flex gap-2 pt-1">
                      {editingInclude && (
                        <button type="button" onClick={handleCancelIncludeEdit} className="flex-1 rounded-xl border border-slate-300 bg-white py-2 text-xs font-bold text-slate-600">Cancel Edit</button>
                      )}
                      <button type="submit" className="w-full rounded-xl bg-fuchsia-600 py-2 text-xs font-bold text-white hover:bg-fuchsia-700">{editingInclude ? 'Update Inclusion' : 'Add Inclusion'}</button>
                    </div>
                  </form>

                  {inclusionsLoading ? (
                    <div className="flex justify-center py-6"><div className="h-6 w-6 animate-spin rounded-full border-2 border-fuchsia-500 border-t-transparent" /></div>
                  ) : inclusions.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-400">No inclusions added to this package yet.</div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                          <th className="px-3 py-2">Inc Head</th>
                          <th className="px-3 py-2 text-right">Rate (₹)</th>
                          <th className="px-3 py-2 text-center w-[90px]">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inclusions.map((inc) => (
                          <tr key={inc.IncludeId} className="border-b border-slate-100">
                            <td className="px-3 py-2 font-semibold text-slate-700">{inc.IncHead}</td>
                            <td className="px-3 py-2 text-right text-slate-700">₹{Number(inc.IncHeadRate || 0).toFixed(2)}</td>
                            <td className="px-3 py-2 text-center">
                              <div className="flex justify-center gap-2">
                                <button type="button" onClick={()=>handleEditInclusion(inc)} title="Edit" className="text-blue-600 hover:text-blue-800"><PencilLine className="h-3.5 w-3.5" /></button>
                                <button type="button" onClick={()=>handleDeleteInclusion(inc)} title="Delete" className="text-red-600 hover:text-red-800"><Trash2 className="h-3.5 w-3.5" /></button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}