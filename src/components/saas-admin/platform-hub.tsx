'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  Clock3,
  CreditCard,
  Download,
  HardDrive,
  LayoutDashboard,
  LifeBuoy,
  Link2,
  Plus,
  Radar,
  ReceiptText,
  Server,
  Settings,
  TrendingUp,
  UserCog,
  UserPlus,
  Wallet,
} from 'lucide-react'

type HubTool = {
  name: string
  href: string
  category: 'hospitals' | 'billing' | 'monitoring' | 'system' | 'admin'
  icon: typeof Building2
  gradient: string
  keywords?: string
}

const TOOLS: HubTool[] = [
  { name: 'Hospitals', href: '/saas-admin/hospitals', category: 'hospitals', icon: Building2, gradient: 'from-sky-500 to-blue-600', keywords: 'tenants registry institutions' },
  { name: 'Leads', href: '/saas-admin/leads', category: 'hospitals', icon: UserPlus, gradient: 'from-amber-500 to-orange-600', keywords: 'leads pipeline demo requests registrations public form' },
  { name: 'Add Hospital', href: '/saas-admin/hospitals', category: 'hospitals', icon: Plus, gradient: 'from-emerald-500 to-teal-600', keywords: 'onboard register create tenant' },
  { name: 'Registration Link', href: '/saas-admin/hospitals', category: 'hospitals', icon: Link2, gradient: 'from-violet-500 to-purple-600', keywords: 'public form onboarding link' },
  { name: 'Operators', href: '/saas-admin/operators', category: 'admin', icon: UserCog, gradient: 'from-fuchsia-500 to-pink-600', keywords: 'team superadmin accounts' },
  { name: 'Support Desk', href: '/saas-admin/help', category: 'admin', icon: LifeBuoy, gradient: 'from-rose-500 to-red-600', keywords: 'help tickets support' },
  { name: 'Plans', href: '/saas-admin/plans', category: 'billing', icon: ReceiptText, gradient: 'from-amber-500 to-orange-600', keywords: 'pricing packages subscription plans' },
  { name: 'Subscriptions', href: '/saas-admin/subscriptions', category: 'billing', icon: CreditCard, gradient: 'from-emerald-500 to-green-600', keywords: 'billing renewals lifecycle' },
  { name: 'Payments', href: '/saas-admin/subscriptions', category: 'billing', icon: Wallet, gradient: 'from-teal-500 to-cyan-600', keywords: 'revenue invoices paid' },
  { name: 'Revenue & Usage', href: '/saas-admin/reports', category: 'billing', icon: BarChart3, gradient: 'from-indigo-500 to-blue-600', keywords: 'reports analytics usage mrr' },
  { name: 'Growth Report', href: '/saas-admin/reports', category: 'billing', icon: TrendingUp, gradient: 'from-lime-500 to-emerald-600', keywords: 'growth revenue trend' },
  { name: 'Monitoring', href: '/saas-admin/monitoring', category: 'monitoring', icon: Radar, gradient: 'from-violet-500 to-indigo-600', keywords: 'server health metrics' },
  { name: 'Incidents', href: '/saas-admin/monitoring/incidents', category: 'monitoring', icon: AlertTriangle, gradient: 'from-rose-500 to-orange-600', keywords: 'errors alerts issues' },
  { name: 'System Health', href: '/saas-admin/system-health', category: 'system', icon: Server, gradient: 'from-cyan-500 to-sky-600', keywords: 'database api application health uptime' },
  { name: 'Platform Activity', href: '/saas-admin/monitoring', category: 'monitoring', icon: Activity, gradient: 'from-emerald-500 to-teal-600', keywords: 'activity logs monitoring' },
  { name: 'Backup Center', href: '/saas-admin/backup-center', category: 'system', icon: Download, gradient: 'from-emerald-500 to-green-600', keywords: 'backup restore recovery dump database' },
  { name: 'Storage Center', href: '/saas-admin/storage', category: 'system', icon: HardDrive, gradient: 'from-amber-500 to-orange-600', keywords: 'disk database tables mrd storage' },
  { name: 'Cron Monitor', href: '/saas-admin/cron', category: 'system', icon: Clock3, gradient: 'from-teal-500 to-cyan-600', keywords: 'cron scheduler collection cycles jobs' },
  { name: 'Settings', href: '/saas-admin/settings', category: 'admin', icon: Settings, gradient: 'from-slate-500 to-slate-700', keywords: 'configuration platform settings' },
  { name: 'Overview', href: '/saas-admin', category: 'admin', icon: LayoutDashboard, gradient: 'from-blue-500 to-indigo-600', keywords: 'dashboard command center home' },
]

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'hospitals', label: 'Hospitals' },
  { key: 'billing', label: 'Billing' },
  { key: 'monitoring', label: 'Monitoring' },
  { key: 'system', label: 'System' },
  { key: 'admin', label: 'Admin' },
] as const

export default function PlatformHub() {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('all')
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === '/' && !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const tools = useMemo(() => {
    const term = query.trim().toLowerCase()
    return TOOLS.filter((tool) => {
      if (tab !== 'all' && tool.category !== tab) return false
      if (!term) return true
      return `${tool.name} ${tool.category} ${tool.keywords ?? ''}`.toLowerCase().includes(term)
    })
  }, [tab, query])

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-indigo-50/40 px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-600 to-cyan-500 text-white shadow-md shadow-indigo-500/25">
              <LayoutDashboard className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-black text-slate-900">Platform Hub</h2>
              <p className="text-[10px] font-semibold text-slate-500">
                <span className="font-black text-indigo-600">{TOOLS.length}</span> tools — everything you run the platform with, in one place
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-60">
            <svg aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search tools…"
              aria-label="Search platform tools"
              className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-xs outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[9px] font-bold text-slate-400">/</span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`rounded-full px-3 py-1.5 text-[10px] font-black transition ${
                tab === item.key
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
          {query ? (
            <button type="button" onClick={() => setQuery('')} className="rounded-full bg-rose-50 px-3 py-1.5 text-[10px] font-black text-rose-600 ring-1 ring-rose-100 hover:bg-rose-100">
              Clear search
            </button>
          ) : null}
        </div>
      </div>

      <div className="p-3">
        {tools.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
            <p className="text-xs font-black text-slate-600">No tools match your search.</p>
            <p className="mt-1 text-[10px] text-slate-400">Try a different keyword or switch back to All.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
            {tools.map((tool) => {
              const Icon = tool.icon
              return (
                <Link
                  key={`${tool.category}-${tool.name}`}
                  href={tool.href}
                  className="group relative flex items-center gap-2.5 overflow-hidden rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${tool.gradient} text-white shadow-sm`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[11px] font-black text-slate-800 group-hover:text-indigo-700">{tool.name}</span>
                    <span className="block text-[8px] font-black uppercase tracking-[0.12em] text-slate-400">{tool.category}</span>
                  </span>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
