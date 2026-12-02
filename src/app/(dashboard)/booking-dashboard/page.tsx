'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  Ambulance,
  CheckCircle2,
  ChevronRight,
  Clock,
  Clock4,
  DollarSign,
  ExternalLink,
  FileText,
  HeartPulse,
  Microscope,
  PackageCheck,
  Pill,
  RefreshCw,
  Search,
  ShieldCheck,
  Stethoscope,
  TrendingUp,
  Truck,
  Users,
  XCircle,
} from 'lucide-react'

/* ── legacy date helpers (same UTC-sliced presets as Vite) ───────── */
const day = (d: Date) => d.toISOString().split('T')[0]
const todayStr = () => day(new Date())
const yesterdayStr = () => {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return day(d)
}
const daysAgoStr = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return day(d)
}
const monthStartStr = () => {
  const d = new Date()
  d.setDate(1)
  return day(d)
}

type Stats = { total: number; pending: number; confirmed: number; completed: number; cancelled: number }
type FeedItem = {
  id: string
  rawId: number
  type: string
  name: string
  phone: string
  info: string
  status: string
  time: string | null
  service: 'pickup' | 'nursing' | 'diagnostic' | 'prescription' | 'package' | 'appointment'
  color?: string
  badgeBg?: string
}
type DashboardData = {
  displayFilter: string
  summary: {
    totalFiltered: number
    totalPending: number
    totalConfirmed: number
    totalCompleted: number
    filteredRevenue: number
    allTimeTotals: {
      pickup: number
      nursing: number
      diagnostic: number
      prescription: number
      packagePurchases: number
      totalRevenue: number
      appointments: number
      patients: number
      grandTotalBookings: number
    }
  }
  patientStats: { totalPatients: number; newPatientsInRange: number }
  systemCounters: {
    ambulances: number
    nursingPackages: number
    banners: number
    genericMedicines: number
    razorpayConfigured: boolean
  }
  categories: Record<string, { stats: Stats }>
  recentFeed: FeedItem[]
}

const EMPTY: DashboardData = {
  displayFilter: 'All Time',
  summary: {
    totalFiltered: 0,
    totalPending: 0,
    totalConfirmed: 0,
    totalCompleted: 0,
    filteredRevenue: 0,
    allTimeTotals: {
      pickup: 0,
      nursing: 0,
      diagnostic: 0,
      prescription: 0,
      packagePurchases: 0,
      totalRevenue: 0,
      appointments: 0,
      patients: 0,
      grandTotalBookings: 0,
    },
  },
  patientStats: { totalPatients: 0, newPatientsInRange: 0 },
  systemCounters: { ambulances: 0, nursingPackages: 0, banners: 0, genericMedicines: 0, razorpayConfigured: false },
  categories: {},
  recentFeed: [],
}

const SERVICE_ICON = {
  pickup: Ambulance,
  nursing: Stethoscope,
  diagnostic: Microscope,
  prescription: Pill,
  package: PackageCheck,
  appointment: FileText,
} as const

const SERVICE_TABS: Array<{ id: string; label: string; key?: string }> = [
  { id: 'all', label: 'All' },
  { id: 'appointment', label: '👨‍⚕️ Doctors', key: 'appointment' },
  { id: 'package', label: '📦 Packages', key: 'package' },
  { id: 'pickup', label: '🚑 Ambulance', key: 'pickup' },
  { id: 'nursing', label: '🩺 Nursing', key: 'nursing' },
  { id: 'diagnostic', label: '🔬 Lab', key: 'diagnostic' },
  { id: 'prescription', label: '💊 Rx Delivery', key: 'prescription' },
]

const LAUNCHPAD = [
  { label: 'Patient List', path: '/Patient-list', color: '#0284c7', icon: Users },
  { label: 'Ambulance Category', path: '/ambulance-list', color: '#dc2626', icon: Ambulance },
  { label: 'Pickup Requests', path: '/pickup-requests', color: '#ea580c', icon: Truck },
  { label: 'Nursing Care', path: '/nurshing_care', color: '#2563eb', icon: Stethoscope },
  { label: 'Nursing Bookings', path: '/nursing-bookings', color: '#1d4ed8', icon: FileText },
  { label: 'Diagnostic Bookings', path: '/DiagnosticBookingList', color: '#7c3aed', icon: Microscope },
  { label: 'Package Management', path: '/PackageManagement', color: '#d97706', icon: PackageCheck },
  { label: 'Prescription Delivery', path: '/prescription-delivery', color: '#059669', icon: Pill },
  { label: 'Generic Medicines', path: '/GenericMedicineManagement', color: '#0d9488', icon: Pill },
  { label: 'App Settings', path: '/app-settings', color: '#ca8a04', icon: DollarSign },
  { label: 'App Terms & Policy', path: '/app-terms-settings', color: '#64748b', icon: ShieldCheck },
  { label: 'App Banner CMS', path: '/app-banner-settings', color: '#c026d3', icon: ExternalLink },
  { label: 'Social Media CMS', path: '/app-settings', color: '#4f46e5', icon: ExternalLink },
]

const formatINR = (amount: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount || 0)

function statusBadge(status: string) {
  const s = (status || 'pending').toLowerCase()
  if (['confirmed', 'accepted', 'in_transit', 'sample_collected', 'processing', 'in-progress'].includes(s)) {
    return { label: status, className: 'border-sky-200 bg-sky-50 text-sky-700', Icon: Activity }
  }
  if (['completed', 'delivered'].includes(s)) {
    return { label: status, className: 'border-emerald-200 bg-emerald-50 text-emerald-700', Icon: CheckCircle2 }
  }
  if (['cancelled', 'rejected', 'failed'].includes(s)) {
    return { label: status, className: 'border-red-200 bg-red-50 text-red-700', Icon: XCircle }
  }
  return { label: status || 'pending', className: 'border-amber-200 bg-amber-50 text-amber-700', Icon: Clock4 }
}

export default function BookingDashboardPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [data, setData] = useState<DashboardData>(EMPTY)
  const [preset, setPreset] = useState('all')
  const [customFrom, setCustomFrom] = useState(daysAgoStr(7))
  const [customTo, setCustomTo] = useState(todayStr())
  const [serviceTab, setServiceTab] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [clock, setClock] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString('en-IN'))
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [])

  const fetchData = useCallback(
    async (which = preset, from = customFrom, to = customTo) => {
      setRefreshing(true)
      setError(null)
      try {
        let q = ''
        if (which === 'today') q = `date=${todayStr()}`
        else if (which === 'yesterday') q = `date=${yesterdayStr()}`
        else if (which === '7days') q = `fromDate=${daysAgoStr(7)}&toDate=${todayStr()}`
        else if (which === 'month') q = `fromDate=${monthStartStr()}&toDate=${todayStr()}`
        else if (which === 'custom') q = `fromDate=${from}&toDate=${to}`
        else q = 'date=all'

        const res = await fetch(`/api/v1/booking-dashboard/summary?${q}`, { cache: 'no-store' })
        const json = await res.json()
        if (!json.success) throw new Error(json.message || 'Failed to load dashboard')
        setData({ ...EMPTY, ...json } as DashboardData)
      } catch (e) {
        console.error('Dashboard fetch error:', e)
        setError(e instanceof Error ? e.message : 'Failed to refresh live booking data')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [preset, customFrom, customTo]
  )

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchData('all')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selectPreset = (id: string) => {
    setPreset(id)
    if (id !== 'custom') void fetchData(id)
  }

  const updateStatus = async (item: FeedItem, next: string) => {
    setBusy(item.id)
    try {
      const res = await fetch('/api/v1/booking-dashboard/status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service: item.service, id: item.rawId, status: next }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Status update failed')
      await fetchData(preset)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Status update failed')
    } finally {
      setBusy(null)
    }
  }

  const feed = useMemo(() => {
    const q = search.trim().toLowerCase()
    return data.recentFeed.filter((item) => {
      if (serviceTab !== 'all' && item.service !== serviceTab) return false
      if (statusFilter !== 'all' && (item.status || 'pending').toLowerCase() !== statusFilter) return false
      if (q) {
        const hay = `${item.name} ${item.phone} ${item.info} ${item.type}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [data.recentFeed, serviceTab, statusFilter, search])

  const distribution = useMemo(() => {
    const c = data.categories || {}
    return [
      { name: 'Doctors', value: c.appointment?.stats?.total || 0, color: '#14b8a6' },
      { name: 'Packages', value: c.package?.stats?.total || 0, color: '#f97316' },
      { name: 'Diagnostic', value: c.diagnostic?.stats?.total || 0, color: '#8b5cf6' },
      { name: 'Ambulance', value: c.pickup?.stats?.total || 0, color: '#ef4444' },
      { name: 'Nursing', value: c.nursing?.stats?.total || 0, color: '#3b82f6' },
      { name: 'Prescription', value: c.prescription?.stats?.total || 0, color: '#10b981' },
    ].filter((x) => x.value > 0)
  }, [data.categories])

  const donut = useMemo(() => {
    const total = distribution.reduce((n, d) => n + d.value, 0)
    if (total === 0) return 'conic-gradient(#e2e8f0 0deg 360deg)'
    let at = 0
    return `conic-gradient(${distribution
      .map((d) => {
        const start = (at / total) * 360
        at += d.value
        const end = (at / total) * 360
        return `${d.color} ${start}deg ${end}deg`
      })
      .join(', ')})`
  }, [distribution])

  const kpis = [
    {
      key: 'all',
      label: 'All Operations',
      value: data.summary.totalFiltered.toLocaleString(),
      icon: Activity,
      color: '#0891b2',
      foot: <>Done: <b className="text-emerald-600">{data.summary.totalCompleted}</b> · Pending: <b className="text-amber-600">{data.summary.totalPending}</b></>,
    },
    {
      key: 'patients',
      label: 'Registered Patients',
      value: data.patientStats.totalPatients.toLocaleString(),
      icon: Users,
      color: '#4f46e5',
      foot: <>New in range: <b className="text-sky-600">+{data.patientStats.newPatientsInRange}</b></>,
    },
    {
      key: 'package',
      label: 'Package Purchases',
      value: formatINR(data.summary.filteredRevenue || data.summary.allTimeTotals.totalRevenue),
      icon: DollarSign,
      color: '#ea580c',
      foot: <>Sales: <b>{data.categories.package?.stats?.total ?? 0}</b> · All: <b>{data.summary.allTimeTotals.packagePurchases}</b></>,
    },
    {
      key: 'appointment',
      label: 'Doctor Consultations',
      value: (data.categories.appointment?.stats?.total ?? 0).toLocaleString(),
      icon: Stethoscope,
      color: '#0d9488',
      foot: <>Done: <b className="text-emerald-600">{data.categories.appointment?.stats?.completed ?? 0}</b> · All: <b>{data.summary.allTimeTotals.appointments}</b></>,
    },
    {
      key: 'pickup',
      label: 'Ambulance Pickups',
      value: (data.categories.pickup?.stats?.total ?? 0).toLocaleString(),
      icon: Ambulance,
      color: '#dc2626',
      foot: <>Fleet: <b>{data.systemCounters.ambulances} Vans</b></>,
    },
    {
      key: 'diagnostic',
      label: 'Diagnostic Labs',
      value: (data.categories.diagnostic?.stats?.total ?? 0).toLocaleString(),
      icon: Microscope,
      color: '#7c3aed',
      foot: <>Rx Orders: <b className="text-emerald-600">{data.categories.prescription?.stats?.total ?? 0}</b></>,
    },
  ]

  return (
    <div className="flex min-h-full flex-col gap-3">
      {error ? (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-bold text-red-700">
          {error}
          <button type="button" onClick={() => setError(null)}>✕</button>
        </div>
      ) : null}

      {/* ── control bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 shadow-md shadow-sky-500/25">
            <HeartPulse className="h-5 w-5 text-white" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[15px] font-black tracking-tight text-slate-900">Booking Dashboard</h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9.5px] font-black text-emerald-700">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> LIVE
              </span>
            </div>
            <p className="truncate text-[11px] font-medium text-slate-500">Multi-service command center · real-time hospital telemetry</p>
          </div>
        </div>

        <div className="hidden items-center gap-2 text-[11px] text-slate-500 lg:flex">
          <Clock className="h-3.5 w-3.5 text-sky-600" />
          <span className="font-mono font-bold text-slate-700">{clock}</span>
          <span className="text-slate-300">•</span>
          <span>Filter: <b className="text-slate-700">{data.displayFilter}</b></span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {[
            ['all', '🌐 All Time'],
            ['today', '🌟 Today'],
            ['yesterday', '📅 Yesterday'],
            ['7days', '⚡ 7 Days'],
            ['month', '🗓️ This Month'],
            ['custom', '📆 Custom'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => selectPreset(id)}
              className={`rounded-lg px-2.5 py-1.5 text-[10.5px] font-bold transition ${
                preset === id
                  ? 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-md shadow-sky-500/25'
                  : 'border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
          {preset === 'custom' ? (
            <div className="ml-1 flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
              <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="rounded bg-transparent px-1 text-[10.5px] text-slate-700 outline-none" />
              <span className="text-[9px] text-slate-400">→</span>
              <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="rounded bg-transparent px-1 text-[10.5px] text-slate-700 outline-none" />
              <button type="button" onClick={() => void fetchData('custom')} className="rounded bg-sky-600 px-1.5 py-0.5 text-[9.5px] font-black text-white">Apply</button>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => void fetchData(preset)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[10.5px] font-bold text-emerald-700 shadow-sm transition hover:bg-emerald-100 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {/* ── KPI tiles ── */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        {kpis.map((k) => {
          const Icon = k.icon
          const selected = serviceTab === k.key
          return (
            <button
              key={k.key}
              type="button"
              onClick={() => setServiceTab(k.key === 'all' || k.key === 'patients' ? 'all' : k.key)}
              className={`rounded-2xl border bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg ${
                selected ? 'border-sky-300 ring-2 ring-sky-100' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[9.5px] font-black uppercase tracking-wider text-slate-500">{k.label}</p>
                  <p className="mt-1 truncate text-lg font-black text-slate-900">{loading ? '…' : k.value}</p>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: `${k.color}18`, color: k.color }}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-1 flex flex-wrap gap-x-1.5 text-[10px] text-slate-500">{k.foot}</p>
            </button>
          )
        })}
      </div>

      {/* ── main split ── */}
      <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-[1.9fr_1fr]">
        {/* left: live feed */}
        <section className="flex min-h-[480px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="shrink-0 border-b border-slate-100 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {SERVICE_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setServiceTab(tab.id)}
                    className={`rounded-full px-2.5 py-1.5 text-[10px] font-bold transition ${
                      serviceTab === tab.id
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700'
                    }`}
                  >
                    {tab.label}
                    {tab.key ? ` (${data.categories[tab.key]?.stats?.total ?? 0})` : ` (${data.recentFeed.length})`}
                  </button>
                ))}
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] font-semibold text-slate-600 outline-none focus:border-sky-400"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter bookings by patient name, phone, doctor, package, test…"
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-7 text-[11.5px] font-medium text-slate-700 outline-none placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-2 focus:ring-sky-100"
              />
              {search ? (
                <button type="button" onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">×</button>
              ) : null}
            </div>
          </div>

          <div className="theme-scroll min-h-0 flex-1 overflow-y-auto p-2.5">
            {loading ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 py-16 text-slate-400">
                <RefreshCw className="h-6 w-6 animate-spin text-sky-600" />
                <p className="text-[11px] font-semibold">Loading live operational feed…</p>
              </div>
            ) : feed.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-4 py-16 text-center">
                <Activity className="h-10 w-10 text-slate-300" />
                <p className="text-[12px] font-black text-slate-700">No bookings found in this range</p>
                <p className="max-w-sm text-[10.5px] text-slate-500">No patient booking matched the selected filter. Try “All Time” to inspect historical operations.</p>
                <button type="button" onClick={() => selectPreset('all')} className="mt-1 rounded-lg border border-sky-300 px-3 py-1 text-[10.5px] font-bold text-sky-700 hover:bg-sky-50">Switch to All Time</button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {feed.map((item) => {
                  const badge = statusBadge(item.status)
                  const Icon = SERVICE_ICON[item.service] ?? Activity
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                      style={{ borderLeft: `4px solid ${item.color || '#38BDF8'}` }}
                    >
                      <div className="flex min-w-[220px] items-center gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: item.badgeBg || 'rgba(56,189,248,.12)', color: item.color || '#0284c7' }}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-[11.5px] font-black text-slate-800">{item.name}</span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">{item.type}</span>
                          </div>
                          <p className="truncate text-[10px] font-medium text-slate-500">📞 {item.phone} • {item.info}</p>
                        </div>
                      </div>

                      <span className="hidden whitespace-nowrap text-[10px] text-slate-500 md:inline-flex md:items-center md:gap-1">
                        <Clock className="h-3 w-3 text-slate-400" />
                        {item.time ? new Date(item.time).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recent'}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide ${badge.className}`}>
                          <badge.Icon className="h-3 w-3" /> {badge.label}
                        </span>
                        <select
                          value={
                            ['pending', 'confirmed', 'completed', 'cancelled'].includes(
                              (item.status || '').toLowerCase()
                            )
                              ? (item.status || '').toLowerCase()
                              : ''
                          }
                          onChange={(e) => {
                            if (e.target.value) void updateStatus(item, e.target.value)
                          }}
                          disabled={busy === item.id}
                          className="h-7 rounded-lg border border-slate-200 bg-white px-1.5 text-[9.5px] font-bold text-slate-600 outline-none focus:border-sky-400 disabled:opacity-50"
                          title="Quick status update"
                        >
                          <option value="" disabled>Update</option>
                          <option value="pending">Mark Pending</option>
                          <option value="confirmed">Mark Confirmed</option>
                          <option value="completed">Mark Completed</option>
                          <option value="cancelled">Mark Cancelled</option>
                        </select>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        {/* right: intelligence */}
        <section className="theme-scroll flex min-h-[480px] flex-col gap-3 overflow-y-auto">
          {/* donut */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[10.5px] font-black text-slate-700"><TrendingUp className="h-3.5 w-3.5 text-sky-600" /> Service Load Distribution</span>
              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[9px] font-bold text-sky-700">Total: {data.summary.totalFiltered}</span>
            </div>
            <div className="flex items-center justify-center">
              <div className="relative h-32 w-32 rounded-full" style={{ background: donut }}>
                <div className="absolute inset-3 flex flex-col items-center justify-center rounded-full bg-white shadow-inner">
                  <span className="text-lg font-black text-slate-900">{distribution.reduce((n, d) => n + d.value, 0)}</span>
                  <span className="text-[8.5px] font-bold uppercase tracking-wider text-slate-400">Bookings</span>
                </div>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap justify-center gap-x-2 gap-y-1">
              {distribution.map((d) => (
                <span key={d.name} className="flex items-center gap-1 text-[9.5px] text-slate-500">
                  <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />
                  {d.name}: <b className="text-slate-700">{d.value}</b>
                </span>
              ))}
            </div>
          </div>

          {/* integrations */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[10.5px] font-black text-slate-700"><ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> App Integrations Health</span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">Operational</span>
            </div>
            <div className="flex flex-col gap-1.5 text-[10.5px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Razorpay Payment Gateway:</span>
                <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${data.systemCounters.razorpayConfigured ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  {data.systemCounters.razorpayConfigured ? '🟢 Live Active' : '🟡 Pending Key'}
                </span>
              </div>
              <div className="flex justify-between"><span className="text-slate-500">Active App Banners:</span><b className="text-slate-700">{data.systemCounters.banners} Live Sliders</b></div>
              <div className="flex justify-between"><span className="text-slate-500">Ambulance Fleet Units:</span><b className="text-slate-700">{data.systemCounters.ambulances} Available</b></div>
              <div className="flex justify-between"><span className="text-slate-500">Nursing Care Packages:</span><b className="text-slate-700">{data.systemCounters.nursingPackages} Catalog Plans</b></div>
            </div>
          </div>

          {/* launchpad */}
          <div className="flex-1 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[10.5px] font-black text-slate-700"><ExternalLink className="h-3.5 w-3.5 text-indigo-600" /> 13-Module Direct Launchpad</span>
              <span className="text-[9px] font-semibold text-slate-400">1-Click Navigation</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {LAUNCHPAD.map((l) => {
                const Icon = l.icon
                return (
                  <Link
                    key={l.label}
                    href={l.path}
                    className="group flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/60 px-2 py-1.5 text-[10px] font-semibold text-slate-600 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
                  >
                    <Icon className="h-3 w-3 shrink-0" style={{ color: l.color }} />
                    <span className="truncate">{l.label}</span>
                    <ChevronRight className="ml-auto h-2.5 w-2.5 shrink-0 text-slate-300 group-hover:text-sky-500" />
                  </Link>
                )
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
