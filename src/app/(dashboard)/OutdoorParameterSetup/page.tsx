'use client'

import { useEffect, useState } from 'react'
import { Settings, Save, Building2, Wallet, Users, SlidersHorizontal } from 'lucide-react'

type Config = Record<string, string | number>

const defaults: Config = {
  RegCh: 0,
  RegValid: 365,
  ValidType: 'M',
  Registration: 'Y',
  MRDosYN: 'N',
  SrvChYN: 'Y',
  DocChYN: 'Y',
  SvcChYN: 'Y',
  UserYN: 'Y',
  AsstYN: 'N',
  adminyn: 'N',
  backdateentryyn: 'N',
  cregno: 'Y',
}

const sections = [
  {
    title: 'Registration Configuration',
    icon: Building2,
    gradient: 'from-blue-600 to-cyan-500',
    items: [
      { key: 'Registration', label: 'Registration Required', type: 'toggle' as const },
      { key: 'RegCh', label: 'Registration Charge', type: 'number' as const, suffix: '₹' },
      { key: 'RegValid', label: 'Registration Validity', type: 'number' as const, suffix: 'Days' },
      { key: 'ValidType', label: 'Validity Type', type: 'select' as const, options: [{ value: 'D', label: 'Days' }, { value: 'M', label: 'Months' }, { value: 'Y', label: 'Years' }] },
      { key: 'cregno', label: 'Custom Registration Number', type: 'toggle' as const },
    ],
  },
  {
    title: 'Service & Charges',
    icon: Wallet,
    gradient: 'from-amber-500 to-orange-500',
    items: [
      { key: 'SrvChYN', label: 'Service Charge Required', type: 'toggle' as const },
      { key: 'DocChYN', label: 'Doctor Charge Required', type: 'toggle' as const },
      { key: 'SvcChYN', label: 'Service Charge in Bill', type: 'toggle' as const },
      { key: 'MRDosYN', label: 'MR DOS Required', type: 'toggle' as const },
    ],
  },
  {
    title: 'User & Access Control',
    icon: Users,
    gradient: 'from-violet-600 to-indigo-500',
    items: [
      { key: 'UserYN', label: 'User Validation Required', type: 'toggle' as const },
      { key: 'AsstYN', label: 'Assistant Access', type: 'toggle' as const },
      { key: 'adminyn', label: 'Admin Override', type: 'toggle' as const },
    ],
  },
  {
    title: 'Advanced Settings',
    icon: SlidersHorizontal,
    gradient: 'from-slate-700 to-slate-600',
    items: [{ key: 'backdateentryyn', label: 'Back Date Entry Allowed', type: 'toggle' as const }],
  },
]

export default function OutdoorParameterSetupPage() {
  const [config, setConfig] = useState<Config>(defaults)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')

  const fetchParams = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/parameters-outdoor').then(r=>r.json())
      if (res.success && res.data) setConfig(prev=>({ ...defaults, ...res.data }))
    } catch {} finally { setLoading(false) }
  }
  useEffect(()=>{ fetchParams() },[])

  const updateField = async (key: string, value: string | number) => {
    setConfig(prev=>({ ...prev, [key]: value }))
    try { await fetch(`/api/parameters-outdoor/${key}`, { method: 'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ value }) }) } catch {}
  }
  const handleToggle = (key: string) => {
    const v = config[key]==='Y' ? 'N' : 'Y'
    updateField(key, v)
  }
  const handleSaveAll = async () => {
    setSaving(true); setMsg('')
    try {
      const res = await fetch('/api/parameters-outdoor', { method: 'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(config) }).then(r=>r.json())
      if (res.success) setMsg('Parameters saved successfully!')
      else setMsg('Save failed')
    } catch { setMsg('Save failed') } finally { setSaving(false); setTimeout(()=>setMsg(''), 2000) }
  }

  if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" /></div>

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-blue-50/20 to-indigo-50/30 p-5 shadow-sm">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-blue-100 opacity-30 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg"><Settings className="h-6 w-6" /></div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-900">Outdoor Parameter Setup</h1>
              <p className="text-sm text-slate-500">Outdoor master — registration & charges configuration</p>
            </div>
          </div>
          <button onClick={handleSaveAll} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-black disabled:opacity-60">
            <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save All'}
          </button>
        </div>
        {msg && <div className="mt-3 rounded-xl bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200">{msg}</div>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {sections.map(sec=>{
          const Icon = sec.icon
          return (
            <div key={sec.title} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className={`flex items-center gap-3 bg-gradient-to-r ${sec.gradient} px-4 py-3 text-white`}>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/20 backdrop-blur"><Icon className="h-4 w-4" /></div>
                <h2 className="text-sm font-black tracking-wide">{sec.title}</h2>
              </div>
              <div className="p-4">
                {sec.items.map(item=>(
                  <div key={item.key} className="flex items-center justify-between gap-4 border-b border-slate-100 py-3 last:border-0">
                    <span className="text-sm font-medium text-slate-700">{item.label}</span>
                    {item.type==='toggle' ? (
                      <button
                        onClick={()=>handleToggle(item.key)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${config[item.key]==='Y' ? 'bg-emerald-500' : 'bg-slate-300'}`}
                        aria-label={item.label}
                      >
                        <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${config[item.key]==='Y' ? 'translate-x-6' : 'translate-x-1'}`} />
                      </button>
                    ) : item.type==='number' ? (
                      <div className="flex items-center gap-2">
                        <input type="number" value={String(config[item.key] ?? 0)} onChange={e=>updateField(item.key, parseFloat(e.target.value)||0)} className="w-24 rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-right" />
                        {item.suffix && <span className="rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">{item.suffix}</span>}
                      </div>
                    ) : item.type==='select' ? (
                      <select value={String(config[item.key]||'')} onChange={e=>updateField(item.key, e.target.value)} className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
                        {item.options?.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <p className="text-center text-xs text-slate-400">Changes auto-save per field and via Save All — matches 5173 /parameters-outdoor flow.</p>
    </div>
  )
}
