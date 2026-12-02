'use client'

import { useEffect, useMemo, useState } from 'react'
import { Settings, Save, Building2, Wallet, Clock, FileText, CreditCard, SlidersHorizontal, Search, ChevronDown, CheckCircle2, ToggleRight } from 'lucide-react'

type Config = Record<string, string | number>

const defaults: Config = {
  DoctotVisitInBill: 'Y',
  DoctotVisitInEst: 'Y',
  AddServiceMed: 'Y',
  ServiceMedPer: 115,
  AddServiceDiag: 'Y',
  ServiceDiagPer: 115,
  ChkOutTime: '1 PM',
  FixedServiceBed: 0,
  MedBillShow: 'Y',
  AddServiceOT: 'Y',
  CopSCH: 20,
  EditTime: 'Y',
  MedAdd: 'Y',
  AddSrvDr: 'Y',
  CM: 'Y',
  COMM: 'N',
  RecColl: 'Y',
  FBYN: 'Y',
  SMoneyYN: 'Y',
  AdmChkTime: 'Y',
  GChkTime: '12:00 PM',
  MedP: 2,
  DagP: 101,
  AdmTime: '1:00 PM',
  DIRA: 'N',
  DIRF: 'N',
  DuplicateMR: 'N',
  Nirnoy: 'N',
  DIROP: 'N',
  OTDtlYN: 'Y',
  dcareeditYN: 'N',
  otherchargeheadingyn: 'N',
  tpaotherchargeyn: 'N',
  backdateentryyn: 'Y',
  fbillc: 'Y',
  bedcal: 'Y',
  admineditamtchange: 'N',
  MedAdv: 'N',
  DisFinalBill: 'Y',
  MRD: 'N',
  fbillprint: 'Y',
  pbedcal: 'Y',
  PtntNameYN: 'Y',
  sdatewisebed: 'Y',
  IndrDBName: 'HOSPITAL_DBhh',
  monthwiseadmno: 'Y',
  NoRec: 'N',
  MaxCashRec: 841460,
  RefundRecYN: 'Y',
  GSTP: 18,
  HealthCardP: 5,
}

const sections = [
  {
    title: 'Doctor Visit Configuration',
    icon: Building2,
    gradient: 'from-emerald-600 to-teal-500',
    glow: 'shadow-emerald-500/30',
    items: [
      { key: 'DoctotVisitInBill', label: 'Include Doctor Visit In Final Bill', type: 'toggle' as const },
      { key: 'DoctotVisitInEst', label: 'Include Doctor Visit In Estimate', type: 'toggle' as const },
      { key: 'AddServiceMed', label: 'Add Medicine Amount In Estimate/Final Bill', type: 'toggle' as const },
      { key: 'MedBillShow', label: 'Show MEDICINE BILL In Final Bill', type: 'toggle' as const },
      { key: 'MedAdd', label: 'Add Medicine Amount For Company', type: 'toggle' as const },
    ],
  },
  {
    title: 'Service Charges',
    icon: Wallet,
    gradient: 'from-green-600 to-emerald-500',
    glow: 'shadow-green-500/30',
    items: [
      { key: 'ServiceMedPer', label: 'Medicine Service Charge', type: 'number' as const, suffix: '%' },
      { key: 'ServiceDiagPer', label: 'Diagnostic Service Charge', type: 'number' as const, suffix: '%' },
      { key: 'AddServiceDiag', label: 'Add Service Charge In Diagnostic', type: 'toggle' as const },
      { key: 'AddServiceOT', label: 'Add Service Charge In OT', type: 'toggle' as const },
      { key: 'AddSrvDr', label: 'Add Service Charge In Doctor Visit', type: 'toggle' as const },
    ],
  },
  {
    title: 'Time & Schedule Settings',
    icon: Clock,
    gradient: 'from-teal-600 to-cyan-500',
    glow: 'shadow-teal-500/30',
    items: [
      { key: 'ChkOutTime', label: 'Check Out Time', type: 'time' as const },
      { key: 'AdmTime', label: 'Admission Time', type: 'time' as const },
      { key: 'GChkTime', label: 'Grace Period Check Out Time', type: 'time' as const },
      { key: 'EditTime', label: "Admission 'BILL Time' Editable", type: 'toggle' as const },
      { key: 'AdmChkTime', label: 'Admission Time In Check Out Time', type: 'toggle' as const },
    ],
  },
  {
    title: 'Billing & Receipt Settings',
    icon: FileText,
    gradient: 'from-emerald-500 to-green-500',
    glow: 'shadow-emerald-500/30',
    items: [
      { key: 'SMoneyYN', label: 'Single Facility Money Receipt', type: 'toggle' as const },
      { key: 'DisFinalBill', label: 'Final Bill without discharge', type: 'toggle' as const },
      { key: 'fbillprint', label: 'Final Bill Print', type: 'toggle' as const },
      { key: 'fbillc', label: "Final Bill Format 'C'", type: 'toggle' as const },
      { key: 'RecColl', label: 'Receipt Column In Final Bill', type: 'toggle' as const },
    ],
  },
  {
    title: 'Financial Configuration',
    icon: CreditCard,
    gradient: 'from-green-700 to-teal-600',
    glow: 'shadow-green-500/30',
    items: [
      { key: 'CopSCH', label: 'Corporate Payable Service Charge', type: 'number' as const },
      { key: 'MedP', label: 'Medicine Percentage', type: 'number' as const },
      { key: 'DagP', label: 'Diagnostic Percentage', type: 'number' as const },
      { key: 'GSTP', label: 'GST Percentage', type: 'number' as const, suffix: '%' },
      { key: 'HealthCardP', label: 'Health Card Discount', type: 'number' as const, suffix: '%' },
      { key: 'MaxCashRec', label: 'Maximum Cash Receipt', type: 'number' as const },
    ],
  },
  {
    title: 'Advanced Settings',
    icon: SlidersHorizontal,
    gradient: 'from-teal-500 to-emerald-400',
    glow: 'shadow-teal-500/30',
    items: [
      { key: 'OTDtlYN', label: 'OT Detail Required', type: 'toggle' as const },
      { key: 'bedcal', label: '24 Hr Bed Calculation', type: 'toggle' as const },
      { key: 'PtntNameYN', label: 'Patient Name wise searching', type: 'toggle' as const },
      { key: 'monthwiseadmno', label: 'Month Wise Admission No', type: 'toggle' as const },
      { key: 'backdateentryyn', label: 'Back Date Entry', type: 'toggle' as const },
      { key: 'IndrDBName', label: 'Database Name', type: 'text' as const },
    ],
  },
]

export default function IndoorParameterSetupPage() {
  const [cfg, setCfg] = useState<Config>(defaults)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  // Initial load only; later refreshes are triggered by the actions below.
  // State updates happen inside promise callbacks, never in the effect body.
  useEffect(()=>{
    fetch('/api/parameters')
      .then(r=>r.json())
      .then(res => {
        if (res.success && res.data) setCfg({ ...defaults, ...res.data })
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  },[])
  // Green page scrollbar while this screen is mounted (removed on leave).
  useEffect(() => {
    document.documentElement.classList.add('ips-green-scroll')
    return () => document.documentElement.classList.remove('ips-green-scroll')
  }, [])

  const updateField = async (key: string, value: string | number) => {
    setCfg(prev=>({ ...prev, [key]: value }))
    try { await fetch(`/api/parameters/${key}`, { method: 'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ value }) }) } catch {}
  }
  const handleToggle = (key: string) => {
    const v = cfg[key]==='Y' ? 'N' : 'Y'
    updateField(key, v)
  }
  const handleSaveAll = async () => {
    setSaving(true); setMsg('')
    try {
      const res = await fetch('/api/parameters', { method: 'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(cfg) }).then(r=>r.json())
      if (res.success) setMsg('Parameters saved successfully!')
      else setMsg('Save failed')
    } catch { setMsg('Save failed') } finally { setSaving(false); setTimeout(()=>setMsg(''), 2500) }
  }

  const visibleSections = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return sections.map(s => ({ ...s, items: s.items }))
    return sections
      .map(s => ({
        ...s,
        items: s.items.filter(i =>
          i.label.toLowerCase().includes(needle) || i.key.toLowerCase().includes(needle)
        ),
      }))
      .filter(s => s.items.length > 0)
  }, [query])

  const toggleStats = useMemo(() => {
    let total = 0
    let on = 0
    for (const s of sections) {
      for (const i of s.items) {
        if (i.type === 'toggle') {
          total += 1
          if (cfg[i.key] === 'Y') on += 1
        }
      }
    }
    return { total, on }
  }, [cfg])

  const totalParams = useMemo(
    () => sections.reduce((s, x) => s + x.items.length, 0),
    []
  )
  const enabledPct = toggleStats.total > 0 ? Math.round((toggleStats.on / toggleStats.total) * 100) : 0

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 sm:p-7">
          <div className="flex animate-pulse items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-white/10" />
            <div className="space-y-2">
              <div className="h-5 w-56 rounded bg-white/10" />
              <div className="h-3 w-40 rounded bg-white/10" />
            </div>
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="animate-pulse rounded-3xl border border-white bg-white p-5 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-slate-200" />
                <div className="h-4 w-1/2 rounded bg-slate-200" />
              </div>
              <div className="mt-4 space-y-2.5">
                {[0, 1, 2].map((j) => (
                  <div key={j} className="h-9 rounded-xl bg-slate-100" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* ── Hero ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-slate-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-indigo-600/50" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-cyan-400/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-slate-300/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-600 via-slate-700 to-indigo-600 shadow-lg shadow-slate-500/40">
                <Settings className="h-7 w-7 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 ring-4 ring-[#070a16]">
                <span className="h-2 w-2 rounded-full bg-emerald-950" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-slate-300">
                <ToggleRight className="h-3.5 w-3.5" /> IPD configuration
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                Indoor Parameter{' '}
                <span className="bg-gradient-to-r from-slate-200 via-indigo-300 to-cyan-300 bg-clip-text text-transparent">
                  Setup
                </span>
              </h1>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-300">
                {totalParams} parameters across {sections.length} modules ·{' '}
                <span className="font-bold text-emerald-300">{toggleStats.on}/{toggleStats.total} features on</span>
              </p>
              <div className="mt-2 h-1.5 w-56 max-w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all duration-700"
                  style={{ width: `${enabledPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:w-auto">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1 sm:w-56 sm:flex-none">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Search parameters…"
                  className="w-full rounded-2xl border border-white/15 bg-white/[0.07] py-2.5 pl-10 pr-8 text-[13px] font-medium text-white shadow-inner outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:border-indigo-300/60 focus:ring-4 focus:ring-indigo-400/15"
                />
                {query && (
                  <button
                    onClick={() => setQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-1.5 py-0.5 text-xs font-bold text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    ✕
                  </button>
                )}
              </div>
              <button
                onClick={handleSaveAll}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-cyan-500 px-5 py-2.5 text-[13px] font-black text-white shadow-lg shadow-indigo-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
              >
                <Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save All'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Sections ── */}
      {visibleSections.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
          <Search className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-bold text-slate-600">No parameters match “{query}”</p>
          <button
            onClick={() => setQuery('')}
            className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {visibleSections.map(sec => {
            const Icon = sec.icon
            const toggles = sec.items.filter(i => i.type === 'toggle')
            const onCount = toggles.filter(i => cfg[i.key] === 'Y').length
            const isOpen = query.trim() !== '' || !collapsed[sec.title]
            return (
              <div
                key={sec.title}
                className={`rise-in overflow-hidden rounded-3xl border bg-white transition-all duration-200 ${
                  isOpen
                    ? 'border-indigo-200 shadow-[0_18px_50px_-20px_rgba(99,102,241,0.4)]'
                    : 'border-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)] hover:border-indigo-200'
                }`}
              >
                <button
                  onClick={() => setCollapsed(p => ({ ...p, [sec.title]: !p[sec.title] }))}
                  className={`flex w-full items-center justify-between gap-3 bg-gradient-to-r px-4 py-3.5 text-left text-white ${sec.gradient}`}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/30 backdrop-blur">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[13px] font-black tracking-tight">{sec.title}</span>
                        <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-black tabular-nums">
                          {sec.items.length}
                        </span>
                        {toggles.length > 0 && (
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${onCount === toggles.length ? 'bg-emerald-400/90 text-emerald-950' : 'bg-black/25 text-white'}`}>
                            {onCount}/{toggles.length} on
                          </span>
                        )}
                      </span>
                      {toggles.length > 0 && (
                        <span className="mt-1.5 block h-1 w-28 overflow-hidden rounded-full bg-black/25 sm:w-40">
                          <span
                            className="block h-full rounded-full bg-white transition-all duration-500"
                            style={{ width: `${Math.round((onCount / toggles.length) * 100)}%` }}
                          />
                        </span>
                      )}
                    </span>
                  </span>
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`}>
                    <ChevronDown className="h-4 w-4" />
                  </span>
                </button>

                {isOpen && (
                  <div className="fade-in divide-y divide-slate-50 px-4 py-1">
                    {sec.items.map(item => {
                      const isOn = cfg[item.key] === 'Y'
                      return (
                        <div
                          key={item.key}
                          className={`group flex items-center justify-between gap-4 rounded-2xl px-2 py-3 transition-colors ${
                            item.type === 'toggle' && isOn ? 'hover:bg-emerald-50/50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-bold text-slate-800" title={item.label}>
                              {item.label}
                            </span>
                            <span className="mt-0.5 block font-mono text-[10px] text-slate-400">{item.key}</span>
                          </span>
                          {item.type === 'toggle' ? (
                            <button
                              role="switch"
                              aria-checked={isOn}
                              aria-label={item.label}
                              title={item.label}
                              onClick={() => handleToggle(item.key)}
                              className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition-all duration-300 ${
                                isOn
                                  ? 'bg-gradient-to-r from-emerald-400 to-teal-500 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                                  : 'bg-slate-200 hover:bg-slate-300'
                              }`}
                            >
                              <span
                                className={`flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-md transition-transform duration-300 ${
                                  isOn ? 'translate-x-5' : 'translate-x-0'
                                }`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full transition-colors ${isOn ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                              </span>
                            </button>
                          ) : item.type === 'number' ? (
                            <span className="flex shrink-0 items-center gap-1.5">
                              <input
                                type="number"
                                value={String(cfg[item.key] ?? 0)}
                                onChange={e => updateField(item.key, parseFloat(e.target.value) || 0)}
                                className="w-24 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-right text-[13px] font-black tabular-nums text-slate-800 shadow-sm outline-none transition-all focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
                              />
                              {item.suffix && (
                                <span className="rounded-lg bg-slate-900 px-2 py-1.5 text-[11px] font-black text-white">
                                  {item.suffix}
                                </span>
                              )}
                            </span>
                          ) : (
                            <input
                              type={item.type === 'time' ? 'time' : 'text'}
                              value={String(cfg[item.key] || '')}
                              onChange={e => updateField(item.key, e.target.value)}
                              className="w-36 shrink-0 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-[13px] font-semibold text-slate-800 shadow-sm outline-none transition-all focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* ── Sticky save dock ── */}
      <div className="sticky bottom-4 z-20">
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-3xl px-5 py-3.5">
          <p className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            {msg ? (
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black ${
                msg.includes('success') ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
              }`}>
                <CheckCircle2 className="h-3.5 w-3.5" /> {msg}
              </span>
            ) : (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                Toggles save instantly · numbers save on edit · or push everything at once
              </>
            )}
          </p>
          <button
            onClick={handleSaveAll}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-6 py-2.5 text-[13px] font-black text-white shadow-lg transition-all hover:bg-gradient-to-r hover:from-indigo-600 hover:to-cyan-500 active:scale-[0.98] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving…' : 'Save All Parameters'}
          </button>
        </div>
      </div>
    </div>
  )
}
