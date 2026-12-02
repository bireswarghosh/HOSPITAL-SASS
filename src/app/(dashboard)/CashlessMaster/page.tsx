'use client'

import { useCallback, useEffect, useState } from 'react'
import { CreditCard, PencilLine, Plus, RefreshCw, Search, Trash2, X, Sparkles, Building2, User, Phone, Mail } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Cashless = {
  CashlessId: number; Cashless: string | null; Add1: string | null; Add2: string | null; Phone: string | null
  Company: number | null; Add3: string | null; emailid: string | null; contactperson: string | null
  cPhone: string | null; servicecharge: string | null; AcGenLedCompany: number | null; AcGenLedDesc: string | null
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '–'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function CashlessMasterPage({ embedded = false }: { embedded?: boolean }) {
  const [rows, setRows] = useState<Cashless[]>([])
  const [acGenLeds, setAcGenLeds] = useState<{ DescId: number; Desc: string | null }[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Cashless | null>(null)
  const [form, setForm] = useState({
    Cashless: '', Add1: '', Add2: '', Phone: '', Company: '', Add3: '', emailid: '',
    contactperson: '', cPhone: '', servicecharge: 'N', AcGenLedCompany: '',
  })

  const fetchData = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const r = await fetch('/api/cashless').then(x=>x.json())
      if (r.success) setRows(r.data); else setError(r.error || 'Error loading cashless')
    } catch { setError('Failed to fetch cashless') }
    setLoading(false)
  }, [])

  const fetchAcGenLeds = useCallback(async () => {
    try {
      const r = await fetch('/api/cashless/acgenleds').then(x=>x.json())
      if (r.success) setAcGenLeds(r.data)
    } catch { /* ignore */ }
  }, [])

  // Initial load only; refreshes are triggered by the actions below.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchData(); fetchAcGenLeds() }, [fetchData, fetchAcGenLeds])

  const filtered = rows.filter(
    (r) =>
      r.Cashless?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.Company?.toString().includes(searchTerm) ||
      r.contactperson?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.Phone?.includes(searchTerm)
  )

  const handleAddNew = () => {
    setEditing(null)
    setForm({ Cashless: '', Add1: '', Add2: '', Phone: '', Company: '', Add3: '', emailid: '', contactperson: '', cPhone: '', servicecharge: 'N', AcGenLedCompany: '' })
    setShowModal(true)
  }

  const handleEdit = (row: Cashless) => {
    setEditing(row)
    setForm({
      Cashless: row.Cashless || '',
      Add1: row.Add1 || '',
      Add2: row.Add2 || '',
      Phone: row.Phone || '',
      Company: row.Company !== null && row.Company !== undefined ? String(row.Company) : '',
      Add3: row.Add3 || '',
      emailid: row.emailid || '',
      contactperson: row.contactperson || '',
      cPhone: row.cPhone || '',
      servicecharge: row.servicecharge === 'Y' ? 'Y' : 'N',
      AcGenLedCompany: row.AcGenLedCompany ? String(row.AcGenLedCompany) : '',
    })
    setShowModal(true)
  }

  const handleDelete = async (id: number) => {
    if (!(await swalConfirm('Are you sure you want to delete this item?'))) return
    setLoading(true); setError(null)
    try {
      const r = await fetch(`/api/cashless/${id}`, { method: 'DELETE' }).then(x=>x.json())
      if (r.success) fetchData(); else { setError(r.error || 'Failed to delete'); setLoading(false) }
    } catch { setError('Failed to delete'); setLoading(false) }
  }

  const handleSave = async () => {
    if (!form.Cashless.trim()) return
    setLoading(true); setError(null)
    try {
      const r = editing
        ? await fetch(`/api/cashless/${editing.CashlessId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) }).then(x=>x.json())
        : await fetch('/api/cashless', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) }).then(x=>x.json())
      if (r.success) { setShowModal(false); fetchData() } else { setError(r.error || 'Failed to save'); setLoading(false) }
    } catch { setError('Failed to save'); setLoading(false) }
  }

  return (
    <div className={`${embedded ? 'flex min-h-0 flex-1 flex-col space-y-3' : 'space-y-5'}`} style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="rise-in flex shrink-0 items-center gap-3 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white shadow-md shadow-red-500/30">
            <X className="h-4 w-4" />
          </span>
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} className="shrink-0 rounded-lg px-2 py-1 text-xs font-black text-red-500 hover:bg-red-100">
            Dismiss
          </button>
        </div>
      )}

      {/* ── Hero ── */}
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#070a16] p-5 text-white shadow-xl shadow-emerald-950/30 sm:px-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="orb right-[4%] top-[-110%] h-[12rem] w-[12rem] bg-emerald-500/35" />
          <div className="orb bottom-[-120%] left-[40%] h-[10rem] w-[10rem] bg-teal-500/25" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative shrink-0">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/40">
                <CreditCard className="h-6 w-6" />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-400 ring-4 ring-[#070a16]">
                <Sparkles className="h-2 w-2 text-emerald-950" />
              </span>
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-black tracking-tight">
                Cashless{' '}
                <span className="bg-gradient-to-r from-emerald-300 to-teal-300 bg-clip-text text-transparent">
                  Master
                </span>
              </h1>
              <p className="text-[11px] font-semibold text-slate-300 tabular-nums">
                {loading ? 'Syncing…' : `${filtered.length} of ${rows.length} cashless ${rows.length === 1 ? 'entry' : 'entries'}`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchTerm}
                onChange={e=>setSearchTerm(e.target.value)}
                placeholder="Search name, company, contact…"
                className="h-9 w-52 rounded-xl border border-white/15 bg-white/[0.07] pl-9 pr-8 text-[13px] font-medium text-white shadow-inner outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:border-emerald-300/60 focus:ring-4 focus:ring-emerald-400/15"
              />
              {searchTerm && (
                <button onClick={()=>setSearchTerm('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-red-300">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              onClick={()=>{ fetchData(); fetchAcGenLeds() }}
              title="Refresh"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.07] text-slate-300 backdrop-blur transition-all hover:bg-white/15 hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleAddNew}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 text-xs font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" strokeWidth={3} /> Add Cashless
            </button>
          </div>
        </div>
      </div>

      {/* ── Table ── */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-28px_rgba(15,23,42,0.3)]">
        <div className="scroll-green min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[880px] text-left text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="bg-gradient-to-r from-emerald-950 via-teal-900 to-emerald-950 text-[10px] font-black uppercase tracking-[0.14em] text-white shadow-[0_2px_0_0_rgba(52,211,153,0.55)]">
              <th className="px-4 py-3 text-center">Actions</th>
              <th className="px-4 py-3 text-center">ID</th>
              <th className="px-4 py-3">Cashless Party</th>
              <th className="px-4 py-3">Company</th>
              <th className="px-4 py-3">Contact Person</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Email</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              [0, 1, 2, 3].map((i) => (
                <tr key={i} className="border-b border-slate-50 last:border-0">
                  <td className="px-4 py-3.5"><div className="mx-auto h-7 w-28 animate-pulse rounded-xl bg-slate-100" /></td>
                  <td className="px-4 py-3.5"><div className="mx-auto h-5 w-12 animate-pulse rounded-lg bg-slate-100" /></td>
                  <td className="px-4 py-3.5">
                    <div className="flex animate-pulse items-center gap-3">
                      <div className="h-10 w-10 rounded-2xl bg-slate-200" />
                      <div className="space-y-1.5">
                        <div className="h-3.5 w-32 rounded bg-slate-200" />
                        <div className="h-2.5 w-44 rounded bg-slate-100" />
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5"><div className="mx-auto h-5 w-16 animate-pulse rounded-full bg-slate-100" /></td>
                  <td className="px-4 py-3.5"><div className="mx-auto h-3.5 w-24 animate-pulse rounded bg-slate-100" /></td>
                  <td className="px-4 py-3.5"><div className="mx-auto h-3.5 w-20 animate-pulse rounded bg-slate-100" /></td>
                  <td className="px-4 py-3.5"><div className="mx-auto h-3.5 w-28 animate-pulse rounded bg-slate-100" /></td>
                </tr>
              ))
            ) : filtered.length===0 ? (
              <tr><td colSpan={7} className="px-4 py-14 text-center">
                <CreditCard className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-600">No cashless entries found</p>
                <p className="mt-0.5 text-xs text-slate-400">Add your first entry or clear the search.</p>
              </td></tr>
            ) : filtered.map((row, i) => (
              <tr key={row.CashlessId} className={`group border-b border-slate-50 transition-colors last:border-0 ${i % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-emerald-50/60`}>
                <td className="px-4 py-3 text-center">
                  <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/80 p-1 ring-1 ring-slate-200/60 transition-colors group-hover:bg-white group-hover:shadow-sm">
                    <button onClick={()=>handleEdit(row)} title="Edit" className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-emerald-500 hover:text-white hover:shadow-md hover:shadow-emerald-500/30"><PencilLine className="h-3.5 w-3.5" /> Edit</button>
                    <button onClick={()=>handleDelete(row.CashlessId)} title="Delete" className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-red-500 hover:text-white hover:shadow-md hover:shadow-red-500/30"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                  </div>
                </td>
                <td className="px-4 py-3 text-center">
                  <span className="rounded-lg bg-slate-900 px-2 py-1 font-mono text-[11px] font-black text-white tabular-nums">#{row.CashlessId}</span>
                </td>
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-[13px] font-black text-white shadow-md shadow-emerald-500/25">
                      {initialsOf(row.Cashless || '-')}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-bold text-slate-900">{row.Cashless || '-'}</span>
                      <span className="block truncate text-[11px] font-medium text-slate-400">
                        {[row.Add1, row.Add2, row.Add3].filter(Boolean).join(', ') || 'No address'}
                      </span>
                    </span>
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  {row.Company != null
                    ? <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-black tabular-nums text-indigo-700 ring-1 ring-indigo-100">{row.Company}</span>
                    : <span className="text-slate-300">—</span>}
                </td>
                <td className="px-4 py-3 text-center">
                  {row.contactperson ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                      <User className="h-3.5 w-3.5 text-slate-400" /> {row.contactperson}
                      {row.cPhone && <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-400">· {row.cPhone}</span>}
                    </span>
                  ) : <span className="text-slate-300">—</span>}
                </td>
                <td className="px-4 py-3 text-center">
                  {row.Phone ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-mono text-[11px] font-bold tabular-nums text-slate-600">
                      <Phone className="h-3 w-3 text-slate-400" /> {row.Phone}
                    </span>
                  ) : <span className="text-slate-300">—</span>}
                </td>
                <td className="px-4 py-3 text-center">
                  {row.emailid ? (
                    <span className="inline-flex max-w-[220px] items-center gap-1 truncate font-medium text-slate-600" title={row.emailid}>
                      <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate text-[12px]">{row.emailid}</span>
                    </span>
                  ) : <span className="text-slate-300">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fade-in absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={()=>setShowModal(false)} />
          <div className="rise-in relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 px-6 py-5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-emerald-500/30 blur-3xl" />
              </div>
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 shadow-lg shadow-emerald-500/30">
                    <CreditCard className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black tracking-tight">{editing ? 'Edit Cashless' : 'Add Cashless'}</h3>
                    <p className="text-xs text-slate-300">{editing ? `#${editing.CashlessId} · ${form.Cashless || '—'}` : 'Create a new cashless party.'}</p>
                  </div>
                </div>
                <button onClick={()=>setShowModal(false)} aria-label="Close" className="rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
              </div>
            </div>
            <form onSubmit={(e)=>{ e.preventDefault(); handleSave() }} className="theme-scroll max-h-[70vh] space-y-4 overflow-y-auto p-6">
              <div className="grid grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Cashless Name *</span>
                  <input type="text" value={form.Cashless} onChange={e=>setForm({...form, Cashless: e.target.value})} required autoFocus placeholder="e.g. CGHS" className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" />
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Company</span>
                  <input type="text" value={form.Company} onChange={e=>setForm({...form, Company: e.target.value})} placeholder="Company code" className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-4">
                {(['Add1', 'Add2', 'Add3'] as const).map((f, i) => (
                  <label key={f} className="block">
                    <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Address {i + 1}</span>
                    <input type="text" value={form[f]} onChange={e=>setForm({...form, [f]: e.target.value})} className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" />
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Contact Person</span>
                  <div className="relative mt-1.5">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input type="text" value={form.contactperson} onChange={e=>setForm({...form, contactperson: e.target.value})} className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" />
                  </div>
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Phone</span>
                  <div className="relative mt-1.5">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input type="text" value={form.Phone} onChange={e=>setForm({...form, Phone: e.target.value})} inputMode="tel" className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 font-mono text-sm font-bold tabular-nums text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" />
                  </div>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Email</span>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input type="email" value={form.emailid} onChange={e=>setForm({...form, emailid: e.target.value})} className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" />
                  </div>
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Contact Phone</span>
                  <input type="text" value={form.cPhone} onChange={e=>setForm({...form, cPhone: e.target.value})} inputMode="tel" className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 font-mono text-sm font-bold tabular-nums text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" />
                </label>
              </div>
              <button
                type="button"
                onClick={()=>setForm({...form, servicecharge: form.servicecharge === 'Y' ? 'N' : 'Y'})}
                className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 shadow-sm transition-colors hover:border-emerald-300"
              >
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Service Charge</span>
                <span className={`relative inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${form.servicecharge === 'Y' ? 'bg-gradient-to-r from-emerald-400 to-teal-500' : 'bg-slate-300'}`}>
                  <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${form.servicecharge === 'Y' ? 'translate-x-5' : 'translate-x-0'}`} />
                </span>
              </button>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">AC Gen Led Company</span>
                <div className="relative mt-1.5">
                  <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <select value={form.AcGenLedCompany} onChange={e=>setForm({...form, AcGenLedCompany: e.target.value})} className="w-full cursor-pointer appearance-none rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100">
                    <option value="">Select ledger company</option>
                    {acGenLeds.map((item) => (
                      <option key={item.DescId} value={String(item.DescId)}>{item.Desc}</option>
                    ))}
                  </select>
                </div>
              </label>
              <div className="flex gap-2.5 pt-1">
                <button type="button" onClick={()=>setShowModal(false)} className="flex-1 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={loading} className="flex-1 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3 text-sm font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60">{loading ? 'Saving…' : editing ? 'Update' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
