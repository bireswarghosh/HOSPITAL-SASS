'use client'

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Calculator, Pencil, Phone, Plus, RefreshCw, Sparkles, Trash2, UserRound, Search, X, Check, Users } from 'lucide-react'

type Referal = { ReferalId: number; Referal: string | null; PhoneNo: string | null; MExecutiveId: number | null; MExecutive: string | null }
type MExecutive = { MExecutiveId: number; MExecutive: string | null }

export default function ReferalMasterPage({ embedded = false }: { embedded?: boolean }) {
  const [referals, setReferals] = useState<Referal[]>([])
  const [mexecutives, setMexecutives] = useState<MExecutive[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [searchItem, setSearchItem] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState<'add' | 'edit'>('add')
  const [editing, setEditing] = useState<Referal | null>(null)
  const [formData, setFormData] = useState({ Referal: '', PhoneNo: '', MExecutiveId: '' })
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)

  const fetchReferals = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/referals').then((x) => x.json())
      if (res.success) setReferals(res.data)
    } catch {
      setError('Failed to load referrals')
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchMExecutives = useCallback(async () => {
    try {
      const res = await fetch('/api/mexecutives').then((x) => x.json())
      if (res.success) setMexecutives(res.data)
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    fetchReferals()
    fetchMExecutives()
  }, [fetchReferals, fetchMExecutives])

  const openAdd = () => {
    setFormData({ Referal: '', PhoneNo: '', MExecutiveId: '' })
    setEditing(null)
    setModalType('add')
    setShowModal(true)
  }

  const openEdit = (r: Referal) => {
    setFormData({
      Referal: r.Referal ?? '',
      PhoneNo: r.PhoneNo ?? '',
      MExecutiveId: r.MExecutiveId != null ? String(r.MExecutiveId) : '',
    })
    setEditing(r)
    setModalType('edit')
    setShowModal(true)
  }

  const openSetRate = (r: Referal) => {
    window.location.href = `/CompanyTestRate?referalId=${r.ReferalId}&referalName=${encodeURIComponent(r.Referal ?? '')}`
  }

  const handleDelete = async (r: Referal) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/referals/${r.ReferalId}`, { method: 'DELETE' }).then((x) => x.json())
      if (!res.success) throw new Error(res.message || 'delete failed')
      setConfirmDeleteId(null)
      setFlash(`Referral "${r.Referal ?? ''}" deleted`)
      await fetchReferals()
    } catch (e) {
      console.error('Error deleting:', e)
      setError('Error deleting referral')
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async () => {
    if (!formData.Referal.trim()) { setError('Referral name is required'); return }
    setSaving(true)
    setError(null)
    try {
      const payload = {
        referal: formData.Referal.trim(),
        phoneNo: formData.PhoneNo.trim(),
        mexecutiveId: formData.MExecutiveId ? parseInt(formData.MExecutiveId, 10) : null,
      }
      const res = await fetch(editing ? `/api/referals/${editing.ReferalId}` : '/api/referals', {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((x) => x.json())
      if (!res.success) throw new Error(res.message || 'save failed')
      setShowModal(false)
      setFlash(editing ? 'Referral updated successfully' : 'Referral created successfully')
      await fetchReferals()
    } catch (e) {
      console.error('Error saving:', e)
      setError('Error saving referral')
    } finally {
      setSaving(false)
    }
  }

  const filtered = useMemo(() => {
    const q = searchItem.toLowerCase()
    if (!q) return referals
    return referals.filter(
      (r) => (r.Referal ?? '').toLowerCase().includes(q) || (r.PhoneNo ?? '').includes(q) || (r.MExecutive ?? '').toLowerCase().includes(q)
    )
  }, [referals, searchItem])

  const execCount = mexecutives.length
  const fieldCls = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100'
  const iconBtn = 'inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-bold transition'

  return (
    <div className={`${embedded ? 'relative flex min-h-0 flex-1 flex-col space-y-3' : 'relative flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3'}`} style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg p-1 hover:bg-red-100"><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-600 to-teal-700 p-5 text-white shadow-lg">
        <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 right-1/3 h-40 w-40 rounded-full bg-emerald-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-white/15 p-3 backdrop-blur"><UserRound className="h-7 w-7" /></div>
            <div>
              <h1 className="text-xl font-black tracking-tight">Referral Master</h1>
              <p className="flex items-center gap-1.5 text-sm text-teal-50/90">
                <Sparkles className="h-3.5 w-3.5" />
                Manage referral companies, phone numbers & marketing executives
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="hidden rounded-xl bg-white/10 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-[11px] uppercase tracking-wide text-teal-100">Referrals</div>
              <div className="text-2xl font-black leading-none">{referals.length}</div>
            </div>
            <div className="hidden rounded-xl bg-white/10 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-[11px] uppercase tracking-wide text-teal-100">Executives</div>
              <div className="text-2xl font-black leading-none">{execCount}</div>
            </div>
            <div className="flex w-full items-center gap-2 rounded-xl border border-white/20 bg-white/15 py-2 pl-3 pr-1 backdrop-blur transition focus-within:border-white/40 focus-within:bg-white/25 sm:w-52">
              <Search className="h-4 w-4 shrink-0 text-teal-100" />
              <input
                type="text"
                placeholder="Search referral…"
                value={searchItem}
                onChange={(e) => setSearchItem(e.target.value)}
                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-teal-100/70"
              />
            </div>
            <button
              onClick={openAdd}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-black text-teal-700 shadow-lg transition hover:bg-teal-50 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> Add New Referral
            </button>
          </div>
        </div>
      </div>

      {flash && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700">
          <span className="flex items-center gap-2"><Check className="h-4 w-4" /> {flash}</span>
          <button onClick={() => setFlash(null)} className="rounded-lg p-0.5 hover:bg-emerald-100"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-2.5 py-1 text-xs font-black text-white"><Users className="h-3.5 w-3.5" /> Referral List</span>
            {searchItem && <span className="text-xs font-semibold text-slate-500">results for <span className="text-teal-700">"{searchItem}"</span></span>}
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="rounded-lg bg-slate-100 px-2 py-1 text-slate-600">{filtered.length} referrals</span>
            <button onClick={fetchReferals} disabled={loading} title="Refresh" className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-40">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
        <div className="theme-scroll min-h-0 flex-1 overflow-auto">
          {loading && referals.length === 0 ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-16 text-center text-slate-400">
              <UserRound className="mx-auto mb-3 h-10 w-10 text-slate-300" />
              No referrals found
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 bg-white">
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <th className="w-[60px] px-4 py-3">Sl.No</th>
                  <th className="px-4 py-3">Referal Name</th>
                  <th className="w-[180px] px-4 py-3">Phone No</th>
                  <th className="w-[220px] px-4 py-3">MExecutive</th>
                  <th className="w-[290px] px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, i) => (
                  <Fragment key={r.ReferalId}>
                    <tr className={`border-b border-slate-100 transition-colors ${confirmDeleteId === r.ReferalId ? 'bg-red-50/70' : 'hover:bg-teal-50/40'}`}>
                      <td className="px-4 py-2.5 text-xs font-bold text-slate-300">{i + 1}</td>
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-2 font-semibold text-slate-700">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-50 text-teal-600"><UserRound className="h-4 w-4" /></span>
                          {r.Referal ?? '—'}
                          <span className="text-[10px] font-normal text-slate-400">#{r.ReferalId}</span>
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {r.PhoneNo || '—'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-block max-w-full truncate rounded-full px-2.5 py-1 text-xs font-bold ${r.MExecutive ? 'bg-teal-100 text-teal-700' : 'bg-slate-100 text-slate-400'}`}>
                          {r.MExecutive || 'N/A'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button onClick={() => openSetRate(r)} title="Set/Edit test rates for this referral" className={`${iconBtn} border-cyan-200 bg-cyan-50 text-cyan-700 hover:bg-cyan-100`}>
                            <Calculator className="h-3.5 w-3.5" /> Set Rate
                          </button>
                          <button onClick={() => openEdit(r)} title="Edit referral" className={`${iconBtn} border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100`}>
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </button>
                          <button onClick={() => setConfirmDeleteId(confirmDeleteId === r.ReferalId ? null : r.ReferalId)} title="Delete referral" className={`${iconBtn} border-red-200 bg-red-50 text-red-600 hover:bg-red-100`}>
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                    {confirmDeleteId === r.ReferalId && (
                      <tr className="border-b border-red-100 bg-red-50/60">
                        <td colSpan={5} className="px-4 py-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-red-700">Delete referral "{r.Referal}"?</span>
                            <div className="flex gap-2">
                              <button onClick={() => handleDelete(r)} disabled={loading} className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-red-500 disabled:opacity-50">
                                <Trash2 className="h-3.5 w-3.5" /> Yes, delete
                              </button>
                              <button onClick={() => setConfirmDeleteId(null)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100">
                                Cancel
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {showModal && (
        <>
          <div className="fade-in fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-[2px]" onClick={() => setShowModal(false)} />
          <div className="pointer-events-none fixed inset-0 z-[61] flex items-center justify-center p-4">
            <div className="filter-pop-in pointer-events-auto w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-white shadow-2xl shadow-emerald-500/25 ring-1 ring-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-white">
              <div>
                <h2 className="text-sm font-black">{modalType === 'add' ? 'Add' : 'Edit'} Referral</h2>
                <p className="text-[11px] text-teal-100">{modalType === 'add' ? 'Create a new referral company' : editing ? `Editing "${editing.Referal ?? ''}"` : ''}</p>
              </div>
              <button onClick={() => setShowModal(false)} className="rounded-lg bg-white/15 p-1 transition hover:bg-white/25">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">Referal Name</label>
                <input
                  type="text"
                  className={fieldCls}
                  value={formData.Referal}
                  onChange={(e) => setFormData((p) => ({ ...p, Referal: e.target.value }))}
                  placeholder="Enter referral name"
                  autoFocus
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">Phone Number</label>
                <input
                  type="text"
                  className={fieldCls}
                  value={formData.PhoneNo}
                  onChange={(e) => setFormData((p) => ({ ...p, PhoneNo: e.target.value }))}
                  placeholder="Enter phone number"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">Marketing Executive</label>
                <select
                  className={fieldCls}
                  value={formData.MExecutiveId}
                  onChange={(e) => setFormData((p) => ({ ...p, MExecutiveId: e.target.value }))}
                >
                  <option value="">Select Marketing Executive</option>
                  {mexecutives.map((m) => (
                    <option key={m.MExecutiveId} value={m.MExecutiveId}>{m.MExecutive ?? 'N/A'}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex gap-2 border-t border-slate-100 p-3">
              <button onClick={() => setShowModal(false)} className="flex-1 rounded-lg border border-slate-300 bg-white py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-100">
                Cancel
              </button>
              <button onClick={handleSave} disabled={saving} className="flex-1 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 py-2 text-xs font-black text-white shadow transition hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50">
                {saving ? 'Saving…' : modalType === 'edit' ? 'Update Referral' : 'Save Referral'}
              </button>
            </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}