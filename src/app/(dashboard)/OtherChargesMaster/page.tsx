'use client'

import { useCallback, useEffect, useState } from 'react'
import { HandCoins, PencilLine, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react'
import { swalConfirm, swalSuccess } from '@/lib/swal'

type OtherCharge = {
  OtherChargesId: number; OtherCharges: string | null; Code: string | null; Unit: string | null
  Rate: number | null; ICU: number | null; IPYN: string | null; Active: number | null
  DepGroupId: number | null; BillPrintHeadId: number | null
  ServiceCh: string | null; ShowInFinal: string | null; ConcYN: string | null; QtyReq: string | null
  CSTP: number | null; SGST: number | null; vatp: number | null; CAB: number | null; SUIT: number | null
  corporateyn: string | null
  departmentGroupName?: string | null
}

type Dropdowns = { depGroups: { DepGroupId: number; DepGroup: string }[]; billPrintHeads: { BillPrintHeadId: number; BillPrintHead: string }[] }

type FormState = {
  OtherCharges: string; DepGroupId: string | number; Rate: number; Unit: string; ServiceCh: string
  ShowInFinal: string; BillPrintHeadId: string | number; ConcYN: string; QtyReq: string; Code: string
  CSTP: number; SGST: number; vatp: number; ICU: number; CAB: number; SUIT: number; IPYN: string; corporateyn: string
}

const emptyForm: FormState = {
  OtherCharges: '', DepGroupId: '', Rate: 0, Unit: '', ServiceCh: 'N', ShowInFinal: 'Y',
  BillPrintHeadId: '', ConcYN: 'N', QtyReq: 'N', Code: '', CSTP: 0, SGST: 0, vatp: 0,
  ICU: 0, CAB: 0, SUIT: 0, IPYN: 'Y', corporateyn: 'N',
}

export default function OtherChargesMasterPage({ embedded = false }: { embedded?: boolean }) {
  const [charges, setCharges] = useState<OtherCharge[]>([])
  const [dropdowns, setDropdowns] = useState<Dropdowns>({ depGroups: [], billPrintHeads: [] })
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [showInactive, setShowInactive] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [selectedCharge, setSelectedCharge] = useState<OtherCharge | null>(null)
  const [form, setForm] = useState(emptyForm)

  const fetchCharges = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const status = showInactive ? 'inactive' : 'active'
      const r = await fetch(`/api/other-charges?status=${status}`).then(x=>x.json())
      if (r.success) setCharges(r.data); else setError(r.error || 'Error loading other charges')
    } catch { setError('Failed to fetch other charges') }
    setLoading(false)
  }, [showInactive])

  useEffect(() => {
    fetchCharges()
    fetch('/api/other-charges/dropdown-data').then(x=>x.json()).then(r => { if (r.success) setDropdowns(r.data) }).catch(() => {})
  }, [fetchCharges])

  const filtered = charges.filter(
    (c) =>
      c.OtherCharges?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.Code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.departmentGroupName?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const handleAddNew = () => { setSelectedCharge(null); setForm(emptyForm); setShowModal(true) }

  const handleEdit = (c: OtherCharge) => {
    setSelectedCharge(c)
    setForm({
      OtherCharges: c.OtherCharges || '', DepGroupId: c.DepGroupId || '', Rate: c.Rate || 0,
      Unit: c.Unit || '', ServiceCh: c.ServiceCh || 'N', ShowInFinal: c.ShowInFinal || 'Y',
      BillPrintHeadId: c.BillPrintHeadId || '', ConcYN: c.ConcYN || 'N', QtyReq: c.QtyReq || 'N',
      Code: c.Code || '', CSTP: c.CSTP || 0, SGST: c.SGST || 0, vatp: c.vatp || 0,
      ICU: c.ICU || 0, CAB: c.CAB || 0, SUIT: c.SUIT || 0, IPYN: c.IPYN || 'Y', corporateyn: c.corporateyn || 'N',
    })
    setShowModal(true)
  }

  const handleDelete = async (id: number) => {
    if (!(await swalConfirm('Delete this other charge?'))) return
    setLoading(true); setError(null)
    try {
      const r = await fetch(`/api/other-charges/${id}`, { method: 'DELETE' }).then(x=>x.json())
      if (r.success) { swalSuccess('Deleted successfully!'); fetchCharges() } else { setError(r.error || 'Failed to delete'); setLoading(false) }
    } catch { setError('Failed to delete'); setLoading(false) }
  }

  const handleToggleStatus = async (id: number) => {
    setLoading(true); setError(null)
    try {
      const r = await fetch(`/api/other-charges/${id}/toggle-status`, { method: 'PATCH' }).then(x=>x.json())
      if (r.success) fetchCharges(); else { setError(r.error || 'Failed to toggle'); setLoading(false) }
    } catch { setError('Failed to toggle'); setLoading(false) }
  }

  const setField = (field: keyof FormState, value: string | number) => setForm((prev) => ({ ...prev, [field]: value }))

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.OtherCharges.trim()) return
    setLoading(true); setError(null)
    const payload = { ...form, Rate: Number(form.Rate), CSTP: Number(form.CSTP), SGST: Number(form.SGST), vatp: Number(form.vatp), ICU: Number(form.ICU), CAB: Number(form.CAB), SUIT: Number(form.SUIT) }
    try {
      const r = selectedCharge
        ? await fetch(`/api/other-charges/${selectedCharge.OtherChargesId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(x=>x.json())
        : await fetch('/api/other-charges', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(x=>x.json())
      if (r.success) { setShowModal(false); swalSuccess(selectedCharge ? 'Updated successfully!' : 'Created successfully!'); fetchCharges() } else { setError(r.error || 'Failed to save'); setLoading(false) }
    } catch { setError('Failed to save'); setLoading(false) }
  }

  const Switch = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
    <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      <button type="button" onClick={() => onChange(value === 'Y' ? 'N' : 'Y')} className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${value === 'Y' ? 'bg-blue-600' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${value === 'Y' ? 'left-4' : 'left-0.5'}`} />
      </button>
    </label>
  )

  const fieldCls = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100'

  return (
    <div className={`${embedded ? 'flex min-h-0 flex-1 flex-col space-y-3' : 'flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3'}`} style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={()=>setError(null)} className="rounded-lg p-1 hover:bg-red-100"><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-orange-100/80 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-red-500 text-white shadow-lg"><HandCoins className="h-5 w-5" /></div>
            <div>
              <h1 className="text-lg font-black tracking-tight">Other Charges Master</h1>
              <p className="text-xs text-slate-500">{loading ? 'Loading…' : `${filtered.length} charge${filtered.length === 1 ? '' : 's'}`}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} placeholder="Search..." className="w-52 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100" />
              {searchTerm && <button onClick={()=>setSearchTerm('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-red-500">✕</button>}
            </div>
            <button onClick={fetchCharges} title="Refresh" className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50"><RefreshCw className="h-4 w-4" /></button>
            <button onClick={()=>setShowInactive(!showInactive)} className={`rounded-xl border px-3 py-2 text-sm font-bold ${showInactive ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100' : 'border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100'}`}>
              {showInactive ? 'Show Active' : 'Show Inactive'}
            </button>
            <button onClick={handleAddNew} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"><Plus className="h-4 w-4" /> Add New</button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-white">
            <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3 text-center w-[40px]"><input type="checkbox" readOnly /></th>
              <th className="px-4 py-3 w-[70px]">ID</th>
              <th className="px-4 py-3">Other Charges</th>
              <th className="px-4 py-3 w-[110px]">Code</th>
              <th className="px-4 py-3 w-[100px]">Unit</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3 text-right w-[110px]">Rate</th>
              <th className="px-4 py-3 text-right w-[110px]">ICU</th>
              <th className="px-4 py-3 text-center w-[80px]">IPYN</th>
              <th className="px-4 py-3 text-center w-[110px]">Status</th>
              <th className="px-4 py-3 w-[140px]">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={11} className="px-4 py-12 text-center text-slate-400">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
              </td></tr>
            ) : filtered.length===0 ? (
              <tr><td colSpan={11} className="px-4 py-12 text-center text-slate-500">No data found</td></tr>
            ) : filtered.map((c) => (
              <tr key={c.OtherChargesId} className="border-b border-slate-100 hover:bg-orange-50/40">
                <td className="px-4 py-3 text-center"><input type="checkbox" readOnly /></td>
                <td className="px-4 py-3 font-mono font-bold text-slate-400">{c.OtherChargesId}</td>
                <td className="px-4 py-3 font-semibold text-slate-800">{c.OtherCharges || '-'}</td>
                <td className="px-4 py-3 text-slate-600">{c.Code || '-'}</td>
                <td className="px-4 py-3 text-slate-600">{c.Unit || '-'}</td>
                <td className="px-4 py-3 text-slate-600">{c.departmentGroupName || '-'}</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-800">₹{(c.Rate || 0).toLocaleString('en-IN')}</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-800">₹{(c.ICU || 0).toLocaleString('en-IN')}</td>
                <td className="px-4 py-3 text-center">
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-bold ${c.IPYN === 'Y' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'}`}>{c.IPYN === 'Y' ? '✅' : '❌'}</span>
                </td>
                <td className="px-4 py-3 text-center">
                  <button onClick={()=>handleToggleStatus(c.OtherChargesId)} title={c.Active === 1 ? 'Active' : 'Inactive'} className={`relative h-5 w-9 rounded-full transition-colors ${c.Active === 1 ? 'bg-emerald-500' : 'bg-slate-300'}`}>
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${c.Active === 1 ? 'left-4' : 'left-0.5'}`} />
                  </button>
                </td>
                <td className="px-4 py-3 text-center">
                  <div className="flex items-center justify-start gap-2">
                    <button onClick={()=>handleEdit(c)} title="Edit" className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"><PencilLine className="h-3 w-3" /></button>
                    <button onClick={()=>handleDelete(c.OtherChargesId)} title="Delete" className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-100"><Trash2 className="h-3 w-3" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={()=>setShowModal(false)} />
          <div className="relative flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">{selectedCharge ? '✏️ Edit Other Charge' : '➕ Add Other Charge'}</h3>
              <button onClick={()=>setShowModal(false)} className="rounded-lg p-1 text-white/70 hover:bg-white/10">✕</button>
            </div>
            <form onSubmit={handleSave} className="space-y-4 overflow-y-auto p-6">
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">🏷️ Other Charges Name *</span>
                <input type="text" value={form.OtherCharges} onChange={e=>setField('OtherCharges', e.target.value)} required autoFocus className={fieldCls} />
              </label>
              <div className="grid grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">🏢 Department Group *</span>
                  <select value={form.DepGroupId} onChange={e=>setField('DepGroupId', e.target.value)} required className={fieldCls}>
                    <option value="">Select Department Group</option>
                    {dropdowns.depGroups.map(d => <option key={d.DepGroupId} value={d.DepGroupId}>{d.DepGroup}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">📋 Bill Print Head</span>
                  <select value={form.BillPrintHeadId} onChange={e=>setField('BillPrintHeadId', e.target.value)} className={fieldCls}>
                    <option value="">Select Bill Print Head</option>
                    {dropdowns.billPrintHeads.map(h => <option key={h.BillPrintHeadId} value={h.BillPrintHeadId}>{h.BillPrintHead}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">🔢 Code</span>
                  <input type="text" value={form.Code} onChange={e=>setField('Code', e.target.value)} className={fieldCls} />
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">📎 Unit</span>
                  <input type="text" value={form.Unit} onChange={e=>setField('Unit', e.target.value)} className={fieldCls} />
                </label>
              </div>

              <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-3">
                <h6 className="mb-3 text-sm font-black text-orange-700">💰 Rate Structure</h6>
                <div className="grid grid-cols-4 gap-3">
                  {([['General Rate','Rate'],['ICU Rate','ICU'],['Cabin Rate','CAB'],['Suite Rate','SUIT']] as const).map(([label, key]) => (
                    <label key={key} className="block">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{label}</span>
                      <input type="number" value={form[key]} onChange={e=>setField(key, e.target.value)} className={fieldCls} required={key==='Rate'} />
                    </label>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <h6 className="mb-3 text-sm font-black text-slate-700">📈 Taxation (%)</h6>
                <div className="grid grid-cols-3 gap-3">
                  {([['CGST %','CSTP'],['SGST %','SGST'],['VAT %','vatp']] as const).map(([label, key]) => (
                    <label key={key} className="block">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{label}</span>
                      <input type="number" value={form[key]} onChange={e=>setField(key, e.target.value)} className={fieldCls} />
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <h6 className="mb-3 text-sm font-black text-slate-700">⚙️ Options</h6>
                <div className="grid grid-cols-3 gap-2">
                  <Switch label="🏥 IP Applicable" value={form.IPYN} onChange={v=>setField('IPYN', v)} />
                  <Switch label="💼 Service Charges" value={form.ServiceCh} onChange={v=>setField('ServiceCh', v)} />
                  <Switch label="📋 Show in Final" value={form.ShowInFinal} onChange={v=>setField('ShowInFinal', v)} />
                  <Switch label="🔢 Qty Required" value={form.QtyReq} onChange={v=>setField('QtyReq', v)} />
                  <Switch label="🎯 Concession" value={form.ConcYN} onChange={v=>setField('ConcYN', v)} />
                  <Switch label="🏢 Corporate" value={form.corporateyn} onChange={v=>setField('corporateyn', v)} />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={()=>setShowModal(false)} disabled={loading} className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold">Cancel</button>
                <button type="submit" disabled={loading} className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white disabled:opacity-60">{loading ? 'Saving…' : selectedCharge ? 'Update' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}