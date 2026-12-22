'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Building2,
  ChevronDown,
  Clock3,
  CreditCard,
  Download,
  Gauge,
  HardDrive,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  ReceiptText,
  Settings as SettingsIcon,
  UserCog,
  UserPlus,
  X,
} from 'lucide-react'
import LiveClock from '@/components/shell/live-clock'
import { useSaasBranding } from '@/hooks/use-saas-branding'
import { operatorCanAccess, type OperatorAccessKey } from '@/lib/operator-access'
import ThemeStudioButton from '@/components/shell/theme-studio-button'
import DbBadge from './db-badge'

/**
 * Chrome for the platform portal.
 *
 * Mirrors the hospital dashboard chrome (components/shell/Shell.tsx): the same
 * dark navy sidebar with decorative orbs, collapsible rail, gradient accent
 * chips and account dropdown over a light content area - but for a platform
 * operator who is not inside any hospital. The brand block and nav therefore
 * describe the platform, not a tenant.
 */

const CONSOLE_NAV: { href: string; label: string; Icon: typeof LayoutDashboard; exact?: boolean; access: OperatorAccessKey }[] = [
  { href: '/saas-admin', label: 'Overview', Icon: LayoutDashboard, exact: true, access: 'overview' },
  { href: '/saas-admin/hospitals', label: 'Hospitals', Icon: Building2, access: 'hospitals' },
  { href: '/saas-admin/leads', label: 'Leads', Icon: UserPlus, access: 'hospitals' },
  { href: '/saas-admin/plans', label: 'Plans', Icon: ReceiptText, access: 'plans' },
  { href: '/saas-admin/subscriptions', label: 'Subscriptions', Icon: CreditCard, access: 'subscriptions' },
  { href: '/saas-admin/operators', label: 'Operators', Icon: UserCog, access: 'operators' },
  { href: '/saas-admin/reports', label: 'Reports', Icon: Gauge, access: 'reports' },
]

const CONFIG_NAV: { href: string; label: string; Icon: typeof Radar; access: OperatorAccessKey; exact?: boolean }[] = [
  { href: '/saas-admin/monitoring', label: 'Monitoring', Icon: Radar, access: 'monitoring' },
  { href: '/saas-admin/system-health', label: 'System Health', Icon: Gauge, access: 'system-health' },
  { href: '/saas-admin/backup-center', label: 'Backup Center', Icon: Download, access: 'backup-center' },
  { href: '/saas-admin/storage', label: 'Storage Center', Icon: HardDrive, access: 'storage' },
  { href: '/saas-admin/cron', label: 'Cron Monitor', Icon: Clock3, access: 'cron' },
  { href: '/saas-admin/help', label: 'Help & Tickets', Icon: LifeBuoy, access: 'help' },
  { href: '/saas-admin/settings', label: 'Settings', Icon: SettingsIcon, access: 'settings' },
]

const ROLE_LABEL: Record<string, string> = {
  superadmin: 'Super Admin',
  support: 'Support',
  readonly: 'Read only',
}

const PIN_KEY = 'lords:saas-sidebar-pinned'

function getPinnedSnapshot() {
  try {
    return localStorage.getItem(PIN_KEY) === '1'
  } catch {
    return false
  }
}

function subscribePinned(cb: () => void) {
  window.addEventListener('storage', cb)
  window.addEventListener('saas-sidebar-pinned', cb)
  return () => {
    window.removeEventListener('storage', cb)
    window.removeEventListener('saas-sidebar-pinned', cb)
  }
}

export default function SaasAdminShell({
  username,
  fullName,
  role,
  permissions,
  children,
}: {
  username: string
  fullName: string | null
  role: string
  permissions: string | null
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const branding = useSaasBranding()
  const consoleNav = CONSOLE_NAV.filter((item) => operatorCanAccess(role, permissions, item.access))
  const configNav = CONFIG_NAV.filter((item) => operatorCanAccess(role, permissions, item.access))
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const sidebarPinned = useSyncExternalStore(subscribePinned, getPinnedSnapshot, () => false)
  const [adminOpen, setAdminOpen] = useState(false)
  const adminRef = useRef<HTMLDivElement | null>(null)

  function togglePinned() {
    const next = !getPinnedSnapshot()
    try {
      localStorage.setItem(PIN_KEY, next ? '1' : '0')
    } catch {}
    window.dispatchEvent(new Event('saas-sidebar-pinned'))
  }

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (adminRef.current && !adminRef.current.contains(e.target as Node)) setAdminOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  useEffect(() => {
    if (role === 'superadmin') return
    const match = [...CONSOLE_NAV, ...CONFIG_NAV].find((item) =>
      item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`)
    )
    if (match && !operatorCanAccess(role, permissions, match.access)) {
      router.replace('/saas-admin')
    }
  }, [pathname, permissions, role, router])

  async function handleLogout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } finally {
      router.push('/login')
      router.refresh()
    }
  }

  const railExpanded = sidebarPinned
  const asideWidth = sidebarPinned ? 'w-72' : 'w-72 lg:w-20'
  const contentPad = sidebarPinned ? 'lg:pl-72' : 'lg:pl-20'
  const displayName = fullName || username

  return (
    <div className="saas-admin-theme flex min-h-screen bg-slate-100 text-slate-900">
      {/* Sidebar backdrop (mobile) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 backdrop-blur-sm lg:hidden"
          style={{ backgroundColor: 'color-mix(in srgb, var(--saas-nav, #070a16) 75%, transparent)' }}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex max-w-[85vw] flex-col overflow-hidden border-r border-white/10 text-white backdrop-blur-xl transition-[width] duration-200 ease-out lg:translate-x-0 ${asideWidth} ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ backgroundColor: 'color-mix(in srgb, var(--saas-nav, #070a16) 95%, transparent)' }}
      >
        {/* Decorative glows */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="orb right-[-8rem] top-[-6rem] h-72 w-72" style={{ background: 'color-mix(in srgb, var(--saas-primary, #ef4444) 35%, transparent)' }} />
          <div className="orb bottom-[-10rem] left-[-7rem] h-80 w-80" style={{ background: 'color-mix(in srgb, var(--saas-primary, #ef4444) 25%, transparent)' }} />
        </div>

        {/* Brand */}
        <div className="relative flex h-20 shrink-0 items-center gap-3 border-b border-white/10 px-5">
          <Link
            href="/saas-admin"
            title="Platform Administration overview"
            className="group flex min-w-0 items-center gap-3 rounded-lg transition-opacity hover:opacity-80"
          >
            {branding.logoPath ? (
              railExpanded ? (
                <div className="inline-flex items-center rounded-xl bg-white/95 px-3 py-1.5 shadow-md">
                  <img
                    src="/assets/appstromed-full.png"
                    alt={branding.appName}
                    className="h-9 w-auto max-w-[180px] shrink-0 object-contain"
                  />
                </div>
              ) : (
                <img
                  src="/assets/appstromed-icon.png"
                  alt={branding.appName}
                  className="h-10 w-10 shrink-0 rounded-xl bg-white/95 object-contain p-0.5 shadow-md"
                />
              )
            ) : (
              <>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 via-orange-500 to-red-400 text-white shadow-lg shadow-rose-500/40">
                  <Building2 className="h-5 w-5" />
                </div>
                <div className={`min-w-0 ${railExpanded ? '' : 'hidden'}`}>
                  <p className="truncate text-sm font-semibold leading-tight text-white">
                    {branding.appName}
                  </p>
                  <p className="truncate text-xs text-slate-400">Platform Administration</p>
                </div>
              </>
            )}
          </Link>
          <button
            className="ml-auto lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5 text-slate-400" />
          </button>
        </div>

        {/* Nav */}
        <nav className="relative flex-1 overflow-y-auto px-3 py-4">
          <p className={`mb-2 px-3 text-[10px] font-black uppercase tracking-wider text-slate-500 ${railExpanded ? '' : 'sr-only'}`}>
            Console
          </p>
          <div className="space-y-1.5">
            {consoleNav.map(({ href, label, Icon, exact }) => {
              const active = exact ? pathname === href : pathname.startsWith(href)
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setSidebarOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  title={railExpanded ? label : `${label} — ${href}`}
                  className={`group relative flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 text-sm font-semibold backdrop-blur-md transition-all duration-200 ${
                    active
                      ? 'bg-gradient-to-r from-red-500/25 via-rose-500/15 to-white/5 text-red-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_10px_26px_-12px_rgba(239,68,68,0.7)] ring-1 ring-inset ring-red-300/40'
                      : 'bg-white/[0.04] text-slate-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ring-1 ring-inset ring-white/10 hover:bg-white/[0.08] hover:text-white hover:ring-white/20'
                  }`}
                >
                  <span aria-hidden className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                  <span aria-hidden className={`saas-nav-neon pointer-events-none absolute inset-x-3 bottom-0 ${active ? 'saas-nav-neon-active' : 'opacity-55'}`} />
                  <Icon
                    className={`relative h-5 w-5 shrink-0 ${active ? 'text-red-200' : 'text-slate-400 group-hover:text-white'}`}
                  />
                  <span className={`relative flex-1 truncate ${railExpanded ? '' : 'sr-only'}`}>{label}</span>
                </Link>
              )
            })}
          </div>

          <p className={`mb-2 mt-5 px-3 text-[10px] font-black uppercase tracking-wider text-slate-500 ${railExpanded ? '' : 'sr-only'}`}>
            Configuration
          </p>
          <div className="space-y-1.5">
            {configNav.map(({ href, label, Icon }) => {
              const active = pathname === href || pathname.startsWith(href)
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setSidebarOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  title={railExpanded ? label : `${label} — ${href}`}
                  className={`group relative flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 text-sm font-semibold backdrop-blur-md transition-all duration-200 ${
                    active
                      ? 'bg-gradient-to-r from-red-500/25 via-rose-500/15 to-white/5 text-red-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_10px_26px_-12px_rgba(239,68,68,0.7)] ring-1 ring-inset ring-red-300/40'
                      : 'bg-white/[0.04] text-slate-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ring-1 ring-inset ring-white/10 hover:bg-white/[0.08] hover:text-white hover:ring-white/20'
                  }`}
                >
                  <span aria-hidden className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                  <span aria-hidden className={`saas-nav-neon pointer-events-none absolute inset-x-3 bottom-0 ${active ? 'saas-nav-neon-active' : 'opacity-55'}`} />
                  <Icon
                    className={`relative h-5 w-5 shrink-0 ${active ? 'text-red-200' : 'text-slate-400 group-hover:text-white'}`}
                  />
                  <span className={`relative flex-1 truncate ${railExpanded ? '' : 'sr-only'}`}>{label}</span>
                </Link>
              )
            })}
          </div>
        </nav>

        {/* User footer */}
        <div className="relative border-t border-white/10 p-3">
          <div className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5 ring-1 ring-white/5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-red-400 text-sm font-semibold text-white shadow-md shadow-rose-500/30">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div className={`min-w-0 flex-1 ${railExpanded ? '' : 'hidden'}`}>
              <p className="truncate text-sm font-medium text-white">{displayName}</p>
              <p className="text-xs text-slate-400">{ROLE_LABEL[role] ?? role}</p>
            </div>
            <button
              onClick={handleLogout}
              title="Logout"
              className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-red-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main column */}
      <div className={`flex min-h-screen w-full flex-col ${contentPad}`}>
        {/* Topbar — same surface + glows as the sidebar */}
        <header
          className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-white/10 px-3 text-white backdrop-blur-xl lg:gap-4 lg:px-6"
          style={{ backgroundColor: 'color-mix(in srgb, var(--saas-nav, #070a16) 95%, transparent)' }}
        >
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="orb right-[-7rem] top-[-6rem] h-80 w-80" style={{ background: 'color-mix(in srgb, var(--saas-primary, #ef4444) 25%, transparent)' }} />
            <div className="orb bottom-[-10rem] left-[-8rem] h-72 w-72" style={{ background: 'color-mix(in srgb, var(--saas-primary, #ef4444) 35%, transparent)' }} />
          </div>

          <button
            className="relative shrink-0 rounded-lg p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            className="relative hidden shrink-0 rounded-xl border border-white/10 bg-white/5 p-2 text-slate-200 backdrop-blur transition-colors hover:bg-white/10 hover:text-white lg:block"
            onClick={togglePinned}
            aria-pressed={sidebarPinned}
            title={sidebarPinned ? 'Close sidebar' : 'Open sidebar'}
            aria-label={sidebarPinned ? 'Close sidebar' : 'Open sidebar'}
          >
            {sidebarPinned ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
          </button>

          <div className="relative ml-auto flex min-w-0 items-center justify-end gap-1.5 lg:gap-2">
            <span className="hidden shrink-0 min-[440px]:inline-flex">
              <ThemeStudioButton />
            </span>
            <DbBadge />
            <span className="hidden shrink-0 md:block">
              <LiveClock />
            </span>

            {/* Account dropdown */}
            <div ref={adminRef} className="relative">
              <button
                type="button"
                onClick={() => setAdminOpen((v) => !v)}
                title="Account menu"
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 py-1.5 pl-1.5 pr-2.5 text-xs font-semibold text-slate-200 backdrop-blur transition hover:bg-white/10 hover:text-white"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-red-400 text-[11px] font-black text-white shadow">
                  {displayName.charAt(0).toUpperCase()}
                </span>
                <span className="hidden max-w-[90px] truncate lg:inline">{displayName}</span>
                <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${adminOpen ? 'rotate-180' : ''}`} />
              </button>
              {adminOpen && (
                <div className="fade-in absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-white/10 bg-[#0b1020]/95 text-slate-200 shadow-2xl backdrop-blur-xl">
                  <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-red-400 text-sm font-black text-white">
                      {displayName.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">{displayName}</p>
                      <p className="text-[11px] text-slate-400">@{username} · {ROLE_LABEL[role] ?? role}</p>
                    </div>
                  </div>
                  <div className="p-1.5">
                    {[
                      { label: 'Overview', act: () => router.push('/saas-admin') },
                      { label: 'Reports', act: () => router.push('/saas-admin/reports') },
                    ].map(({ label, act }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          setAdminOpen(false)
                          act()
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-white/10 p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAdminOpen(false)
                        handleLogout()
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-bold text-red-400 transition hover:bg-red-500/15 hover:text-red-300"
                    >
                      <LogOut className="h-4 w-4" />
                      Logout
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 overflow-x-hidden p-4 lg:p-6">{children}</main>
      </div>
    </div>
  )
}