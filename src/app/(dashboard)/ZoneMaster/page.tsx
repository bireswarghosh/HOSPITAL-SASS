'use client'

import { useEffect, useMemo, useState } from 'react'
import { Search, Plus, Eye, PencilLine, Trash2, MapPin, Map, Upload, ClipboardPaste, Sparkles, X, Layers, IndianRupee } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Zone = { ZoneId: number; Zone?: string | null; zone_name?: string | null }
type Area = { AreaId: number; Area: string; ZoneId: number | null; Rate: number | null }

const AVATAR_GRADIENTS = [
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-sky-500 to-cyan-500',
  'from-violet-500 to-purple-600',
  'from-pink-500 to-rose-600',
  'from-indigo-500 to-blue-600',
  'from-teal-500 to-green-600',
  'from-orange-500 to-red-500',
]

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '–'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function zoneNameOf(z: Zone): string {
  return z.Zone || (z as unknown as { zone_name: string }).zone_name || ''
}

export default function ZoneMasterPage() {
  const [activeTab, setActiveTab] = useState<'zone'|'area'>('zone')
  const [rows, setRows] = useState<Zone[]>([])
  const [areas, setAreas] = useState<Area[]>([])
  const [zones, setZones] = useState<Zone[]>([])
  const [loading, setLoading] = useState(true)
  const [areaLoading, setAreaLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [areaSearch, setAreaSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [mode, setMode] = useState<'add'|'edit'|'view'>('add')
  const [selected, setSelected] = useState<Zone | null>(null)
  const [form, setForm] = useState({ Zone: '' })
  const [areaModal, setAreaModal] = useState(false)
  const [areaMode, setAreaMode] = useState<'add'|'edit'|'view'>('add')
  const [selectedArea, setSelectedArea] = useState<Area | null>(null)
  const [areaForm, setAreaForm] = useState({ Area: '', ZoneId: '', Rate: 0 })
  const [error, setError] = useState<string | null>(null)
  const [showImport, setShowImport] = useState(false)
  const [importText, setImportText] = useState('')
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<string | null>(null)

  const load = async () => {
    setLoading(true); setError(null)
    try {
      const r = await fetch('/api/zone').then(x=>x.json())
      let data: Zone[] = []
      if (Array.isArray(r)) data = r
      else if (r.success) data = r.data || []
      else if (Array.isArray(r.data)) data = r.data
      setRows(data); setZones(data)
    } catch { setError('Failed to fetch zones') } finally { setLoading(false) }
  }
  const loadAreas = async () => {
    setAreaLoading(true)
    try { const r = await fetch('/api/area?limit=1000').then(x=>x.json()); if (r.success) setAreas(r.data||[]) } catch {} finally { setAreaLoading(false) }
  }
  // Initial loads only; refreshes are triggered by the actions below.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(()=>{ load() },[])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(()=>{ loadAreas() },[])

  const openAdd = () => { setForm({ Zone:'' }); setSelected(null); setMode('add'); setShowModal(true) }
  const openView = (z: Zone) => { setForm({ Zone: zoneNameOf(z) }); setSelected(z); setMode('view'); setShowModal(true) }
  const openEdit = (z: Zone) => { setForm({ Zone: zoneNameOf(z) }); setSelected(z); setMode('edit'); setShowModal(true) }
  const handleDelete = async (id:number) => {
    if (!(await swalConfirm('Delete this zone?'))) return
    setLoading(true)
    try { const r = await fetch(`/api/zone/${id}`, { method:'DELETE' }).then(x=>x.json()); if (r.success !== false) load(); else setError(r.message||'Failed') } catch { setError('Failed to delete') } finally { setLoading(false) }
  }
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.Zone.trim()) { setError('Zone name is required'); return }
    setLoading(true)
    try {
      const payload = { Zone: form.Zone.trim(), zone_name: form.Zone.trim() }
      let r
      if (mode==='edit' && selected) {
        const id = selected.ZoneId || (selected as unknown as { id:number }).id
        r = await fetch(`/api/zone/${id}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
      } else {
        r = await fetch('/api/zone', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
      }
      if (r.success !== false) { setShowModal(false); load() } else setError(r.message||'Failed to save')
    } catch { setError('Failed to save') } finally { setLoading(false) }
  }

  const openAreaAdd = () => { setAreaForm({ Area:'', ZoneId: zones[0]?.ZoneId ? String(zones[0].ZoneId) : '', Rate:0 }); setSelectedArea(null); setAreaMode('add'); setAreaModal(true) }
  const openAreaView = (a: Area) => { setAreaForm({ Area: a.Area||'', ZoneId: String(a.ZoneId||''), Rate: a.Rate||0 }); setSelectedArea(a); setAreaMode('view'); setAreaModal(true) }
  const openAreaEdit = (a: Area) => { setAreaForm({ Area: a.Area||'', ZoneId: String(a.ZoneId||''), Rate: a.Rate||0 }); setSelectedArea(a); setAreaMode('edit'); setAreaModal(true) }
  const handleAreaDelete = async (id:number) => { if (!(await swalConfirm('Delete this area?'))) return; await fetch(`/api/area/${id}`, { method:'DELETE' }); loadAreas() }
  const handleAreaSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!areaForm.Area.trim()) { setError('Area name is required'); return }
    const payload = { Area: areaForm.Area.trim(), ZoneId: areaForm.ZoneId ? Number(areaForm.ZoneId) : null, Rate: Number(areaForm.Rate)||0 }
    if (areaMode==='edit' && selectedArea) await fetch(`/api/area/${selectedArea.AreaId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) })
    else await fetch('/api/area', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) })
    setAreaModal(false); loadAreas()
  }
  const getZoneName = (id:number|null) => {
    if (!id) return 'N/A'
    const z = zones.find(x=> Number(x.ZoneId)===Number(id))
    return z ? (zoneNameOf(z) || `Zone #${id}`) : `Zone #${id}`
  }

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImportText(await file.text())
    e.target.value = ''
  }

  const handleImport = async () => {
    const text = importText.trim()
    if (!text) return
    setImporting(true); setImportResult(null)
    const lines = text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean)
    const seen = new Set<string>()
    let ok = 0, dup = 0, skipped = 0
    const first = lines[0]?.toLowerCase() || ''
    const start = (first.includes('zone') || first.includes('area')) ? 1 : 0
    if (activeTab==='zone') {
      for (let i=start;i<lines.length;i++) {
        const name = lines[i].replace(/^"|"$/g,'').trim()
        if (!name) { skipped++; continue }
        if (seen.has(name.toLowerCase())) { dup++; continue }
        seen.add(name.toLowerCase())
        try { const r = await fetch('/api/zone',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({Zone:name})}).then(x=>x.json()); if (r.success !== false) ok++; else skipped++ } catch { skipped++ }
      }
    } else {
      for (let i=start;i<lines.length;i++) {
        const parts = lines[i].split(',').map(p=>p.replace(/^"|"$/g,'').trim())
        const name = parts[0]
        if (!name) { skipped++; continue }
        if (seen.has(name.toLowerCase())) { dup++; continue }
        seen.add(name.toLowerCase())
        let zoneId: number|null = null
        let rate = 0
        if (parts[1]) {
          const z = zones.find(q=> String(q.ZoneId)===parts[1] || ((q.Zone||'').toLowerCase()===parts[1].toLowerCase()))
          if (z) zoneId = Number(z.ZoneId); else { skipped++; continue }
        }
        if (parts[2]) rate = Number(parts[2])||0
        try { const r = await fetch('/api/area',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({Area:name,ZoneId:zoneId,Rate:rate})}).then(x=>x.json()); if (r.success !== false) ok++; else skipped++ } catch { skipped++ }
      }
    }
    setImportResult(`${ok} imported, ${dup} duplicates skipped, ${skipped} failed/skipped`)
    setImporting(false)
    if (ok>0) { if (activeTab==='zone') load(); else loadAreas() }
  }

  const filtered = rows.filter(z=>{
    if (!search) return true
    const term = search.toLowerCase()
    const name = zoneNameOf(z).toLowerCase()
    return name.includes(term) || String(z.ZoneId||'').includes(term)
  })

  const filteredAreas = useMemo(() => {
    const q = areaSearch.trim().toLowerCase()
    if (!q) return areas
    return areas.filter(a =>
      (a.Area || '').toLowerCase().includes(q) ||
      getZoneName(a.ZoneId).toLowerCase().includes(q)
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areas, areaSearch, zones])

  const areaCountByZone = useMemo(() => {
    const m: Record<number, number> = {}
    for (const a of areas) {
      if (a.ZoneId == null) continue
      const k = Number(a.ZoneId)
      m[k] = (m[k] || 0) + 1
    }
    return m
  }, [areas])

  const totalRate = useMemo(
    () => areas.reduce((s, a) => s + (Number(a.Rate) || 0), 0),
    [areas]
  )

  return (
    <div className="space-y-5">
      {/* ── Hero ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-emerald-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-teal-500/30" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-amber-400/20" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400 shadow-lg shadow-emerald-500/40">
                <MapPin className="h-7 w-7 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 ring-4 ring-[#070a16]">
                <Sparkles className="h-2.5 w-2.5 text-emerald-950" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-emerald-300">
                <Layers className="h-3.5 w-3.5" /> Geography master
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                Zone{' '}
                <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
                  and Area
                </span>
              </h1>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-300">
                {activeTab === 'zone'
                  ? `${filtered.length} of ${rows.length} zones · ${areas.length} areas mapped`
                  : `${filteredAreas.length} of ${areas.length} areas · across ${rows.length} zones`}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:w-auto">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] p-1.5 backdrop-blur">
                <button
                  onClick={() => setActiveTab('zone')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition-all ${
                    activeTab === 'zone'
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/30'
                      : 'text-slate-400 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" /> Zone
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${activeTab === 'zone' ? 'bg-white/20' : 'bg-white/10'}`}>
                    {rows.length}
                  </span>
                </button>
                <button
                  onClick={() => setActiveTab('area')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition-all ${
                    activeTab === 'area'
                      ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30'
                      : 'text-slate-400 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Map className="h-3.5 w-3.5" /> Area
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${activeTab === 'area' ? 'bg-white/20' : 'bg-white/10'}`}>
                    {areas.length}
                  </span>
                </button>
              </div>
              <div className="relative min-w-[180px] flex-1 sm:w-52 sm:flex-none">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={activeTab === 'zone' ? search : areaSearch}
                  onChange={e => activeTab === 'zone' ? setSearch(e.target.value) : setAreaSearch(e.target.value)}
                  placeholder={activeTab === 'zone' ? 'Search zone or ID…' : 'Search area or zone…'}
                  className="w-full rounded-2xl border border-white/15 bg-white/[0.07] py-2.5 pl-10 pr-3 text-[13px] font-medium text-white shadow-inner outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:border-emerald-300/60 focus:ring-4 focus:ring-emerald-400/15"
                />
              </div>
              <button
                onClick={() => { setShowImport(true); setImportText(''); setImportResult(null) }}
                title="Bulk Import"
                className="inline-flex items-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.07] px-4 py-2.5 text-xs font-black text-slate-200 backdrop-blur transition-all hover:bg-white/15 hover:text-white"
              >
                <Upload className="h-3.5 w-3.5" /> Import
              </button>
              <button
                onClick={activeTab === 'zone' ? openAdd : openAreaAdd}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-xs font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={3} /> {activeTab === 'zone' ? 'Add Zone' : 'Add Area'}
              </button>
            </div>
            {activeTab === 'area' && (
              <p className="text-right text-[11px] font-bold text-slate-400 tabular-nums">
                Combined rate value <span className="text-amber-300">₹{totalRate.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
              </p>
            )}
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

      {activeTab === 'zone' ? (
        <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-[11px] uppercase tracking-[0.14em] text-white">
                  <th className="px-5 py-3.5 font-black">Zone</th>
                  <th className="px-4 py-3.5 font-black">Zone ID</th>
                  <th className="px-4 py-3.5 text-center font-black">Areas</th>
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
                          <div className="h-3.5 w-32 rounded bg-slate-200" />
                        </div>
                      </td>
                      <td className="px-4 py-3.5"><div className="h-5 w-14 animate-pulse rounded-full bg-slate-100" /></td>
                      <td className="px-4 py-3.5"><div className="mx-auto h-5 w-12 animate-pulse rounded-full bg-slate-100" /></td>
                      <td className="px-4 py-3.5"><div className="mx-auto h-7 w-24 animate-pulse rounded-xl bg-slate-100" /></td>
                    </tr>
                  ))
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-14 text-center">
                      <MapPin className="mx-auto h-8 w-8 text-slate-300" />
                      <p className="mt-2 text-sm font-bold text-slate-600">No zones found</p>
                      <p className="mt-0.5 text-xs text-slate-400">Add your first zone or clear the search.</p>
                    </td>
                  </tr>
                ) : filtered.map((z, zi) => {
                  const id = z.ZoneId || (z as unknown as { id: number }).id
                  const name = zoneNameOf(z) || '-'
                  const count = (areaCountByZone[Number(id)] || 0)
                  return (
                    <tr
                      key={id}
                      className={`group border-b border-slate-50 transition-colors last:border-0 ${zi % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-emerald-50/60`}
                    >
                      <td className="px-5 py-3">
                        <span className="flex items-center gap-3">
                          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-[13px] font-black text-white shadow-md ${AVATAR_GRADIENTS[Math.abs(Number(id)) % AVATAR_GRADIENTS.length]}`}>
                            {initialsOf(name)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-slate-900">{name}</span>
                            <span className="block text-[11px] font-semibold text-slate-400">
                              {count === 0 ? 'No areas mapped' : `${count} area${count === 1 ? '' : 's'} mapped`}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-slate-900 px-2.5 py-1 font-mono text-[11px] font-black text-white tabular-nums">
                          #{id}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => { setActiveTab('area'); setAreaSearch(name === '-' ? '' : name) }}
                          title={`Show areas in ${name}`}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-black tabular-nums transition-all ${
                            count > 0
                              ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-500 hover:text-white hover:shadow-md hover:shadow-emerald-500/30'
                              : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          {count}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/80 p-1 ring-1 ring-slate-200/60 transition-colors group-hover:bg-white group-hover:shadow-sm">
                          <button onClick={() => openView(z)} title="View" className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-sky-500 hover:text-white hover:shadow-md hover:shadow-sky-500/30">
                            <Eye className="h-4 w-4" />
                          </button>
                          <button onClick={() => openEdit(z)} title="Edit" className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-emerald-500 hover:text-white hover:shadow-md hover:shadow-emerald-500/30">
                            <PencilLine className="h-4 w-4" />
                          </button>
                          <button onClick={() => handleDelete(id)} title="Delete" className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-red-500 hover:text-white hover:shadow-md hover:shadow-red-500/30">
                            <Trash2 className="h-4 w-4" />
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
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 text-[11px] uppercase tracking-[0.14em] text-white">
                  <th className="px-5 py-3.5 font-black">Area</th>
                  <th className="px-4 py-3.5 font-black">Zone</th>
                  <th className="px-4 py-3.5 text-right font-black">Rate</th>
                  <th className="px-4 py-3.5 text-center font-black">Actions</th>
                </tr>
              </thead>
              <tbody>
                {areaLoading ? (
                  [0, 1, 2, 3].map((i) => (
                    <tr key={i} className="border-b border-slate-50 last:border-0">
                      <td className="px-5 py-3.5">
                        <div className="flex animate-pulse items-center gap-3">
                          <div className="h-10 w-10 rounded-2xl bg-slate-200" />
                          <div className="h-3.5 w-28 rounded bg-slate-200" />
                        </div>
                      </td>
                      <td className="px-4 py-3.5"><div className="h-5 w-20 animate-pulse rounded-full bg-slate-100" /></td>
                      <td className="px-4 py-3.5"><div className="ml-auto h-5 w-16 animate-pulse rounded bg-slate-100" /></td>
                      <td className="px-4 py-3.5"><div className="mx-auto h-7 w-24 animate-pulse rounded-xl bg-slate-100" /></td>
                    </tr>
                  ))
                ) : filteredAreas.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-14 text-center">
                      <Map className="mx-auto h-8 w-8 text-slate-300" />
                      <p className="mt-2 text-sm font-bold text-slate-600">No areas found</p>
                      <p className="mt-0.5 text-xs text-slate-400">Add your first area or clear the search.</p>
                    </td>
                  </tr>
                ) : filteredAreas.map((a, ai) => (
                  <tr
                    key={a.AreaId}
                    className={`group border-b border-slate-50 transition-colors last:border-0 ${ai % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-amber-50/60`}
                  >
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-[13px] font-black text-white shadow-md shadow-orange-500/25">
                          {initialsOf(a.Area || '-')}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-bold text-slate-900">{a.Area}</span>
                          <span className="block font-mono text-[11px] font-semibold text-slate-400 tabular-nums">
                            ID {a.AreaId}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => { setActiveTab('zone'); setSearch(getZoneName(a.ZoneId) === 'N/A' ? '' : getZoneName(a.ZoneId)) }}
                        title="Show this zone"
                        className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 ring-1 ring-amber-200 transition-all hover:bg-amber-500 hover:text-white hover:shadow-md hover:shadow-amber-500/30"
                      >
                        <MapPin className="h-3 w-3" />
                        {getZoneName(a.ZoneId)}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1 text-[13px] font-black text-emerald-700 ring-1 ring-emerald-100 tabular-nums">
                        <IndianRupee className="h-3.5 w-3.5" />
                        {(a.Rate || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/80 p-1 ring-1 ring-slate-200/60 transition-colors group-hover:bg-white group-hover:shadow-sm">
                        <button onClick={() => openAreaView(a)} title="View" className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-sky-500 hover:text-white hover:shadow-md hover:shadow-sky-500/30">
                          <Eye className="h-4 w-4" />
                        </button>
                        <button onClick={() => openAreaEdit(a)} title="Edit" className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-amber-500 hover:text-white hover:shadow-md hover:shadow-amber-500/30">
                          <PencilLine className="h-4 w-4" />
                        </button>
                        <button onClick={() => handleAreaDelete(a.AreaId)} title="Delete" className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-red-500 hover:text-white hover:shadow-md hover:shadow-red-500/30">
                          <Trash2 className="h-4 w-4" />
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
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 px-6 py-5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-emerald-500/30 blur-3xl" />
              </div>
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 shadow-lg shadow-emerald-500/30">
                    <MapPin className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black tracking-tight">{mode === 'add' ? 'Add Zone' : mode === 'edit' ? 'Edit Zone' : 'View Zone'}</h3>
                    <p className="text-xs text-slate-300">
                      {mode === 'add' ? 'Create a new geographical zone.' : `#${selected?.ZoneId ?? '—'} · ${form.Zone || '—'}`}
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
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Zone Name *</span>
                <input
                  value={form.Zone}
                  onChange={e => setForm(s => ({ ...s, Zone: e.target.value }))}
                  disabled={mode === 'view'}
                  placeholder="Enter zone name (e.g. Howrah, Kolkata)"
                  required
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100 disabled:cursor-not-allowed disabled:text-slate-500"
                />
              </label>
              {mode !== 'add' && selected && (
                <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-xs font-semibold text-slate-500">
                  <span className="rounded-full bg-slate-900 px-2.5 py-1 font-mono text-[11px] font-black text-white tabular-nums">
                    #{selected.ZoneId}
                  </span>
                  {(areaCountByZone[Number(selected.ZoneId)] || 0)} area(s) mapped to this zone
                </div>
              )}
              <div className="flex gap-2.5 pt-1">
                <button type="button" onClick={() => setShowModal(false)} className="flex-1 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50">
                  Cancel
                </button>
                {mode !== 'view' && (
                  <button type="submit" className="flex-1 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3 text-sm font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.98]">
                    Save Zone
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {areaModal && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fade-in absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setAreaModal(false)} />
          <div className="slide-in-right relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 px-6 py-5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-amber-500/30 blur-3xl" />
              </div>
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 shadow-lg shadow-amber-500/30">
                    <Map className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black tracking-tight">{areaMode === 'add' ? 'Add Area' : areaMode === 'edit' ? 'Edit Area' : 'View Area'}</h3>
                    <p className="text-xs text-slate-300">
                      {areaMode === 'add' ? 'Create a new area under a zone.' : `ID ${selectedArea?.AreaId ?? '—'} · ${areaForm.Area || '—'}`}
                    </p>
                  </div>
                </div>
                <button onClick={() => setAreaModal(false)} aria-label="Close" className="rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <form onSubmit={handleAreaSave} className="flex-1 space-y-4 overflow-y-auto p-6">
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Area Name *</span>
                <input
                  value={areaForm.Area}
                  onChange={e => setAreaForm(s => ({ ...s, Area: e.target.value }))}
                  disabled={areaMode === 'view'}
                  placeholder="Enter area name (e.g. Garia, Behala)"
                  required
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100 disabled:cursor-not-allowed disabled:text-slate-500"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Zone</span>
                <select
                  value={areaForm.ZoneId}
                  onChange={e => setAreaForm(s => ({ ...s, ZoneId: e.target.value }))}
                  disabled={areaMode === 'view'}
                  className="mt-1.5 w-full cursor-pointer rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100 disabled:cursor-not-allowed disabled:text-slate-500"
                >
                  <option value="">-- Select Zone --</option>
                  {zones.map(z => (
                    <option key={String(z.ZoneId)} value={String(z.ZoneId)}>{zoneNameOf(z)}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Rate (₹)</span>
                <div className="relative mt-1.5">
                  <IndianRupee className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="number"
                    step="0.01"
                    value={areaForm.Rate}
                    onChange={e => setAreaForm(s => ({ ...s, Rate: Number(e.target.value) }))}
                    disabled={areaMode === 'view'}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm font-bold tabular-nums text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100 disabled:cursor-not-allowed disabled:text-slate-500"
                  />
                </div>
              </label>
              <div className="flex gap-2.5 pt-1">
                <button type="button" onClick={() => setAreaModal(false)} className="flex-1 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50">
                  Cancel
                </button>
                {areaMode !== 'view' && (
                  <button type="submit" className="flex-1 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 py-3 text-sm font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.98]">
                    Save Area
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {showImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fade-in absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setShowImport(false)} />
          <div className="rise-in relative w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 px-6 py-5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-emerald-500/30 blur-3xl" />
              </div>
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 shadow-lg shadow-emerald-500/30">
                    <Upload className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black tracking-tight">Bulk {activeTab === 'zone' ? 'Zone' : 'Area'} Import</h3>
                    <p className="text-xs text-slate-300">CSV file or pasted lines — duplicates auto-skipped.</p>
                  </div>
                </div>
                <button onClick={() => setShowImport(false)} aria-label="Close" className="rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="space-y-4 p-6">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white shadow-md transition-all hover:bg-slate-700">
                  <Upload className="h-4 w-4" /> Choose CSV
                  <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
                </label>
                <p className="text-xs font-medium text-slate-500">{activeTab === 'zone' ? 'CSV: ZoneName per row' : 'CSV: AreaName, ZoneName, Rate per row'}</p>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                <ClipboardPaste className="h-4 w-4" /> Or paste below
              </div>
              <textarea
                value={importText}
                onChange={e => setImportText(e.target.value)}
                rows={8}
                placeholder={activeTab === 'zone' ? 'Howrah\nKolkata\nHooghly\n...' : 'Garia, Kolkata, 0\nBehala, Howrah, 120\n...'}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 p-4 font-mono text-[13px] shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100"
              />
              <p className="text-xs leading-relaxed text-slate-500">
                One {activeTab === 'zone' ? 'zone' : 'area'} per line. {activeTab !== 'zone' && 'After the area name: zone name or Zone ID, then rate (optional). '}Zone names must already exist in the Zone tab.
              </p>
              {importResult && (
                <p className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 px-4 py-2.5 text-sm font-bold text-emerald-700">
                  {importResult}
                </p>
              )}
              <div className="flex gap-2.5">
                <button onClick={() => setShowImport(false)} className="flex-1 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50">
                  Cancel
                </button>
                <button onClick={handleImport} disabled={importing} className="flex-1 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3 text-sm font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50">
                  {importing ? 'Importing…' : 'Import'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
