'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Database,
  FileText,
  Globe2,
  HardDrive,
  Home,
  LifeBuoy,
  MessageCircle,
  Monitor,
  Palette,
  Plug,
  Search,
  Server,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
} from 'lucide-react'
import AiSettings from './ai-settings'
import WhatsappPlatformSettings from './whatsapp-settings'
import VideoSettings from './video-settings'
import BrandingSettings from './branding-settings'
import SystemHealthPageClient from '../system-health/system-health-client'
import { useSaasBranding } from '@/hooks/use-saas-branding'

type SectionId =
  | 'overview'
  | 'branding'
  | 'security'
  | 'subscriptions'
  | 'billing'
  | 'monitoring'
  | 'ai'
  | 'whatsapp'
  | 'video'
  | 'operators'
  | 'integrations'
  | 'support'

type Section = {
  id: SectionId
  label: string
  short: string
  icon: typeof Home
  group: string
  blurb: string
  mode: 'native' | 'link'
  href?: string
}

const SECTIONS: Section[] = [
  { id: 'overview', label: 'Overview', short: 'Overview', icon: Home, group: 'Home', blurb: 'Everything, in one place', mode: 'native' },
  { id: 'branding', label: 'Appearance & Branding', short: 'Branding', icon: Palette, group: 'Look & Feel', blurb: 'Theme, sidebar/topbar colours, name, logo and platform defaults', mode: 'native' },
  { id: 'security', label: 'Registration & Security', short: 'Security', icon: ShieldCheck, group: 'Platform', blurb: 'Operator access, login rules and 2FA', mode: 'native' },
  { id: 'subscriptions', label: 'Subscriptions', short: 'Subscriptions', icon: CreditCard, group: 'Platform', blurb: 'Plans, renewals and lifecycle', mode: 'native' },
  { id: 'billing', label: 'Billing & Tax', short: 'Billing', icon: FileText, group: 'Platform', blurb: 'Currency, tax label and revenue reports', mode: 'native' },
  { id: 'monitoring', label: 'System Health', short: 'Health', icon: Server, group: 'Platform', blurb: 'Live database, application, API, scheduler and queue health', mode: 'native' },
  { id: 'ai', label: 'AI Management', short: 'AI', icon: Sparkles, group: 'Advanced', blurb: 'Providers, models and AI settings', mode: 'native' },
  { id: 'whatsapp', label: 'WhatsApp SaaS', short: 'WhatsApp', icon: MessageCircle, group: 'Advanced', blurb: 'Shared Meta App, connection methods and fleet', mode: 'native' },
  { id: 'video', label: 'Video Consultations', short: 'Video', icon: Video, group: 'Advanced', blurb: 'Google Meet, Jitsi, Agora, ZegoCloud and 100ms fallback chain', mode: 'native' },
  { id: 'operators', label: 'Operators & Roles', short: 'Operators', icon: Users, group: 'Advanced', blurb: 'Platform team and access levels', mode: 'link', href: '/saas-admin/operators' },
  { id: 'integrations', label: 'Integrations', short: 'Integrations', icon: Plug, group: 'Advanced', blurb: 'Hospitals, support and platform tools', mode: 'native' },
  { id: 'support', label: 'Support & Help', short: 'Support', icon: LifeBuoy, group: 'Advanced', blurb: 'Tickets, documentation and assistance', mode: 'link', href: '/saas-admin/help' },
]

const QUICK_TILES: { id: SectionId; label: string; blurb: string; icon: typeof Home; gradient: string }[] = [
  { id: 'branding', label: 'Branding', blurb: 'Theme, colours, logo', icon: Palette, gradient: 'from-rose-500 to-red-600' },
  { id: 'security', label: 'Security', blurb: 'Operators and 2FA', icon: ShieldCheck, gradient: 'from-emerald-500 to-teal-600' },
  { id: 'subscriptions', label: 'Subscriptions', blurb: 'Plans and renewals', icon: CreditCard, gradient: 'from-violet-500 to-fuchsia-600' },
  { id: 'monitoring', label: 'System Health', blurb: 'Live platform status', icon: Server, gradient: 'from-sky-500 to-blue-600' },
  { id: 'ai', label: 'AI Management', blurb: 'Providers and models', icon: Sparkles, gradient: 'from-indigo-500 to-purple-600' },
  { id: 'video', label: 'Video', blurb: 'Consultation providers', icon: Video, gradient: 'from-fuchsia-500 to-pink-600' },
]

const GROUP_ORDER = ['Home', 'Look & Feel', 'Platform', 'Advanced']

function InfoCard({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500">{title}</h3>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-2 text-xs last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-bold text-slate-800">{value}</span>
    </div>
  )
}

export default function SettingsHub() {
  const router = useRouter()
  const branding = useSaasBranding()
  const [active, setActive] = useState<SectionId>('overview')
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement | null>(null)

  // "/" focuses search, Escape clears it — the fastest way to jump around.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      if (event.key === '/' && !typing) {
        event.preventDefault()
        searchRef.current?.focus()
      }
      if (event.key === 'Escape' && document.activeElement === searchRef.current) {
        setQuery('')
        searchRef.current?.blur()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return SECTIONS
    return SECTIONS.filter((s) =>
      `${s.label} ${s.blurb} ${s.group} ${s.short}`.toLowerCase().includes(term)
    )
  }, [query])

  const grouped = useMemo(() => {
    const map = new Map<string, Section[]>()
    for (const section of filtered) {
      if (!map.has(section.group)) map.set(section.group, [])
      map.get(section.group)!.push(section)
    }
    return GROUP_ORDER.filter((g) => map.has(g)).map((g) => [g, map.get(g)!] as const)
  }, [filtered])

  const activeSection = SECTIONS.find((section) => section.id === active) ?? SECTIONS[0]
  const ActiveIcon = activeSection.icon

  const go = (section: Section) => {
    if (section.mode === 'link' && section.href) {
      router.push(section.href)
      return
    }
    setActive(section.id)
    setQuery('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="space-y-4">
      {/* ------------------------------------------------------------- hero */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b1020] via-[#111a35] to-[#2a0b19] px-5 py-5 text-white shadow-xl shadow-slate-900/20">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:radial-gradient(ellipse_80%_100%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-64 w-64 bg-red-500/25" />
          <div className="orb bottom-[-7rem] left-[30%] h-56 w-56 bg-indigo-500/30" style={{ animationDelay: '-3s' }} />
        </div>

        <div className="relative flex flex-wrap items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-red-500 to-rose-600 shadow-lg shadow-red-500/30">
            <Settings2 className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.24em] text-rose-300">
              <Sparkles className="h-3 w-3" /> {branding.appName} · Platform
            </p>
            <h1 className="mt-1 text-xl font-black tracking-tight sm:text-2xl">Settings</h1>
            <p className="mt-1 max-w-xl text-[11.5px] font-medium text-slate-300">
              One panel for branding, security, billing, integrations and provider configuration.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search settings…  ( / )"
              className="h-10 w-full rounded-2xl border border-white/15 bg-white/10 pl-10 pr-3 text-[12px] font-medium text-white outline-none backdrop-blur transition placeholder:text-slate-400 focus:border-rose-300/60 focus:bg-white/15 focus:ring-4 focus:ring-rose-400/15"
            />
          </div>
        </div>

        <div className="relative mt-3 flex flex-wrap gap-1.5">
          {[
            `${SECTIONS.length} sections`,
            `${SECTIONS.filter((s) => s.mode === 'native').length} edit here`,
            `${SECTIONS.filter((s) => s.mode === 'link').length} workspaces`,
          ].map((chip) => (
            <span
              key={chip}
              className="rounded-full border border-white/10 bg-white/[0.07] px-2.5 py-1 text-[9px] font-black uppercase tracking-wide text-slate-200 backdrop-blur"
            >
              {chip}
            </span>
          ))}
        </div>
      </div>

      {/* ---------------------------------------------------- nav + content */}
      <div className="grid gap-4 lg:grid-cols-[264px_minmax(0,1fr)]">
        <nav className="h-fit rounded-2xl border border-slate-200 bg-white p-2 shadow-sm lg:sticky lg:top-4">
          {/* Mobile: horizontal chips. Desktop: grouped list. */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {filtered.map((section) => {
              const Icon = section.icon
              const isActive = active === section.id
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => go(section)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-black transition ${
                    isActive
                      ? 'bg-gradient-to-r from-red-500 to-rose-600 text-white shadow-md shadow-red-500/25'
                      : 'bg-slate-50 text-slate-600 ring-1 ring-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" /> {section.short}
                </button>
              )
            })}
          </div>

          <div className="hidden lg:block">
            {grouped.length === 0 ? (
              <p className="px-3 py-8 text-center text-[11px] font-semibold text-slate-400">
                No settings match “{query}”.
              </p>
            ) : (
              grouped.map(([group, items]) => (
                <div key={group} className="mb-1 last:mb-0">
                  <p className="px-3 pb-1 pt-2.5 text-[9px] font-black uppercase tracking-[0.18em] text-slate-400">
                    {group}
                  </p>
                  <div className="space-y-0.5">
                    {items.map((section) => {
                      const Icon = section.icon
                      const isActive = active === section.id
                      return (
                        <button
                          key={section.id}
                          type="button"
                          onClick={() => go(section)}
                          className={`group relative flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[11.5px] font-bold transition ${
                            isActive
                              ? 'bg-gradient-to-r from-red-500 to-rose-600 text-white shadow-md shadow-red-500/25'
                              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition ${
                              isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-red-500 group-hover:ring-1 group-hover:ring-red-100'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <span className="min-w-0 flex-1 truncate">{section.label}</span>
                          <ChevronRight
                            className={`h-3 w-3 shrink-0 transition ${
                              isActive ? 'text-white/80' : 'text-slate-300 group-hover:text-red-400'
                            }`}
                          />
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </nav>

        <div className="min-w-0 space-y-4">
          {/* Breadcrumb + section header */}
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-red-500 to-rose-600 text-white shadow-md shadow-red-500/25">
                <ActiveIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  Settings <ChevronRight className="h-3 w-3" /> {activeSection.group}
                </p>
                <h2 className="truncate text-[15px] font-black text-slate-900">{activeSection.label}</h2>
                <p className="truncate text-[11px] font-medium text-slate-500">{activeSection.blurb}</p>
              </div>
              {activeSection.mode === 'link' && activeSection.href ? (
                <Link
                  href={activeSection.href}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-[10.5px] font-black text-white transition hover:bg-red-600"
                >
                  Open workspace <ArrowRight className="h-3 w-3" />
                </Link>
              ) : null}
            </div>
          </div>

          <div className="min-w-0">
            {active === 'overview' ? (
              <div className="space-y-4">
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-black text-slate-800">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Quick setup
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {QUICK_TILES.map((tile) => {
                      const Icon = tile.icon
                      return (
                        <button
                          key={tile.id}
                          type="button"
                          onClick={() => go(SECTIONS.find((s) => s.id === tile.id)!)}
                          className="group flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-red-200 hover:shadow-md"
                        >
                          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${tile.gradient} text-white shadow-sm`}>
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[11.5px] font-black text-slate-800 group-hover:text-red-700">
                              {tile.label}
                            </span>
                            <span className="block truncate text-[9.5px] font-semibold text-slate-400">{tile.blurb}</span>
                          </span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-red-500" />
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-black text-slate-800">
                    <Settings2 className="h-3.5 w-3.5 text-slate-400" /> All settings
                  </p>
                  <div className="space-y-3">
                    {grouped.map(([group, items]) => (
                      <div key={group}>
                        <p className="mb-1.5 text-[9px] font-black uppercase tracking-[0.18em] text-slate-400">{group}</p>
                        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                          {items.map((section) => {
                            const Icon = section.icon
                            return (
                              <button
                                key={section.id}
                                type="button"
                                onClick={() => go(section)}
                                className="group flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left transition hover:border-red-200 hover:bg-rose-50/40"
                              >
                                <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-red-500" />
                                <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-slate-700 group-hover:text-red-700">
                                  {section.label}
                                </span>
                                {section.mode === 'link' ? (
                                  <ArrowRight className="h-3 w-3 shrink-0 text-slate-300 group-hover:text-red-500" />
                                ) : null}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {active === 'branding' ? (
                  <div className="space-y-4">
                    <BrandingSettings />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <InfoCard title="Platform details">
                        <Row label="Name" value={branding.appName} />
                        <Row label="Environment" value="Next.js 16" />
                        <Row label="Currency" value="INR ₹" />
                        <Row label="Timezone" value="Asia/Kolkata" />
                      </InfoCard>
                      <InfoCard title="Platform defaults">
                        <Row label="Date format" value="DD/MM/YYYY" />
                        <Row label="Time format" value="hh:mm A" />
                        <Row label="Tax label" value="GST" />
                        <Row
                          label="Status"
                          value={
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-black text-emerald-700">
                              Active
                            </span>
                          }
                        />
                      </InfoCard>
                    </div>
                  </div>
                ) : null}

                {active === 'monitoring' ? <SystemHealthPageClient compact /> : null}

                {active === 'security' ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <InfoCard title="Operator access">
                      <ul className="space-y-2 text-[11px] font-semibold text-slate-600">
                        {['Super-admin only portal', 'Per-account IP allowlist', 'Rate-limited sign-in attempts', 'Platform audit trail', 'Optional 2FA per operator'].map((item) => (
                          <li key={item} className="flex items-center gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> {item}
                          </li>
                        ))}
                      </ul>
                    </InfoCard>
                    <InfoCard title="Manage access" action={<Link href="/saas-admin/operators" className="text-[10px] font-black text-red-600 hover:underline">Operators →</Link>}>
                      <p className="text-[11px] leading-relaxed text-slate-500">
                        Create platform operators, disable accounts, reset passwords and review the latest sign-in details.
                      </p>
                      <Link href="/saas-admin/operators" className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-[10px] font-black text-white hover:bg-red-600">
                        Open operator management <ArrowRight className="h-3 w-3" />
                      </Link>
                    </InfoCard>
                  </div>
                ) : null}

                {active === 'subscriptions' ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <InfoCard title="Commercial">
                      <Row label="Plans" value={<Link href="/saas-admin/plans" className="text-red-600 hover:underline">Manage plans →</Link>} />
                      <Row label="Subscriptions" value={<Link href="/saas-admin/subscriptions" className="text-red-600 hover:underline">Manage subscriptions →</Link>} />
                      <Row label="Renewals" value="Tracked in subscriptions" />
                    </InfoCard>
                    <InfoCard title="Hospital billing">
                      <p className="text-[11px] leading-relaxed text-slate-500">
                        Assign plans to hospitals, record payments and review renewal dates from the subscriptions workspace.
                      </p>
                      <Link href="/saas-admin/subscriptions" className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-[10px] font-black text-white hover:bg-red-600">
                        Open subscriptions <ArrowRight className="h-3 w-3" />
                      </Link>
                    </InfoCard>
                  </div>
                ) : null}

                {active === 'billing' ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <InfoCard title="Currency & tax">
                      <Row label="Currency" value="INR (₹)" />
                      <Row label="Tax label" value="GST" />
                      <Row label="Tax percentage" value="Configurable per invoice" />
                    </InfoCard>
                    <InfoCard title="Reports">
                      <Row label="Revenue" value={<Link href="/saas-admin/reports" className="text-red-600 hover:underline">Revenue report →</Link>} />
                      <Row label="Usage" value={<Link href="/saas-admin/reports" className="text-red-600 hover:underline">Usage report →</Link>} />
                    </InfoCard>
                  </div>
                ) : null}

                {active === 'ai' ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <AiSettings />
                  </div>
                ) : null}

                {active === 'whatsapp' ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <WhatsappPlatformSettings />
                  </div>
                ) : null}

                {active === 'video' ? <VideoSettings /> : null}

                {active === 'integrations' ? (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {[
                      { label: 'Hospitals', href: '/saas-admin/hospitals', icon: Building2, desc: 'Tenant registry' },
                      { label: 'Plans', href: '/saas-admin/plans', icon: FileText, desc: 'Pricing catalogue' },
                      { label: 'Subscriptions', href: '/saas-admin/subscriptions', icon: CreditCard, desc: 'Hospital billing' },
                      { label: 'System Health', href: '/saas-admin/system-health', icon: Monitor, desc: 'Live platform status' },
                      { label: 'Storage Center', href: '/saas-admin/storage', icon: HardDrive, desc: 'Database footprint' },
                      { label: 'Backup Center', href: '/saas-admin/backup-center', icon: Database, desc: 'Backup readiness' },
                      { label: 'Cron Monitor', href: '/saas-admin/cron', icon: Server, desc: 'Collection cycles' },
                      { label: 'Help & Tickets', href: '/saas-admin/help', icon: LifeBuoy, desc: 'Support desk' },
                      { label: 'Monitoring', href: '/saas-admin/monitoring', icon: Globe2, desc: 'Tenant monitoring' },
                    ].map((item) => {
                      const Icon = item.icon
                      return (
                        <Link key={item.label} href={item.href} className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-red-200 hover:shadow-md">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-slate-800 to-slate-600 text-white">
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[11px] font-black text-slate-800 group-hover:text-red-700">{item.label}</span>
                            <span className="block text-[9px] font-semibold text-slate-400">{item.desc}</span>
                          </span>
                          <ArrowRight className="h-3 w-3 text-slate-300 group-hover:text-red-500" />
                        </Link>
                      )
                    })}
                  </div>
                ) : null}

                {activeSection.mode === 'link' ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
                    <ActiveIcon className="mx-auto h-8 w-8 text-red-400" />
                    <p className="mt-2 text-xs font-black text-slate-700">{activeSection.blurb}</p>
                    <p className="mt-1 text-[10px] text-slate-500">This setting opens its own full workspace.</p>
                    {activeSection.href ? (
                      <Link href={activeSection.href} className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-[10px] font-black text-white hover:bg-red-600">
                        Open {activeSection.label} <ArrowRight className="h-3 w-3" />
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
