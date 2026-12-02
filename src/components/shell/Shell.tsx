'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { Menu, X, LogOut, Building2, ChevronDown, PanelLeftClose, PanelLeftOpen, LayoutGrid, Eye, EyeOff, RotateCcw, Search, Zap, UserRound, MessageCircle, ClipboardCheck, CircleHelp, Settings, Mic, Hash } from 'lucide-react'
import { sidebarSections } from './sidebar-nav'
import { canAccessItem, canAccessSection, isRouteActive, readHiddenKeys, EMPTY_HIDDEN, VISIBILITY_EVENT, PINNED_EVENT } from './nav-access'
import UserAvatar from './user-avatar'
import LiveClock from './live-clock'
import PageLinks from './page-links'
import QuickLinks from './quick-links'
import SectionErrorBoundary from '@/components/common/section-error-boundary'
import type { PermissionMap } from '@/lib/permissions'

type ShellProps = {
  hospitalName: string
  hospitalLogo: string | null
  hospitalSlug: string
  /** Short operator id shown as the header chip. Null until assigned. */
  hospitalCode: string | null
  userName: string
  isSuperAdmin: boolean
  permissions: PermissionMap
  enabledModules: string[] | null
  children: React.ReactNode
}

export default function Shell({
  hospitalName,
  hospitalLogo,
  hospitalSlug,
  hospitalCode,
  userName,
  isSuperAdmin,
  permissions,
  enabledModules,
  children,
}: ShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const router = useRouter()
  const [visibilityOpen, setVisibilityOpen] = useState(false)
  const [visibilitySearch, setVisibilitySearch] = useState('')
  const storageKey = `lords:sidebar-visibility:${hospitalSlug || 'default'}`
  const hiddenKeys = useSyncExternalStore(
    useCallback((onStoreChange: () => void) => {
      window.addEventListener('storage', onStoreChange)
      window.addEventListener(VISIBILITY_EVENT, onStoreChange)
      return () => {
        window.removeEventListener('storage', onStoreChange)
        window.removeEventListener(VISIBILITY_EVENT, onStoreChange)
      }
    }, []),
    useCallback(() => readHiddenKeys(storageKey), [storageKey]),
    () => EMPTY_HIDDEN
  )
  const writeHiddenKeys = useCallback(
    (next: Record<string, boolean>) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {}
      window.dispatchEvent(new Event(VISIBILITY_EVENT))
    },
    [storageKey]
  )
  const isHidden = (key: string) => hiddenKeys[key] === true
  const toggleHidden = (key: string) => writeHiddenKeys({ ...hiddenKeys, [key]: !hiddenKeys[key] })
  const resetVisibility = () => writeHiddenKeys({})
  const enabledModuleSet = useMemo(
    () => (enabledModules ? new Set(enabledModules) : null),
    [enabledModules]
  )
  const moduleVisible = useCallback(
    (module?: string, modules?: string[]) => {
      if (!enabledModuleSet) return true
      const wanted = modules?.length ? modules : module ? [module] : []
      return wanted.length === 0 || wanted.some((key) => enabledModuleSet.has(key))
    },
    [enabledModuleSet]
  )
const [quickLinksOpen, setQuickLinksOpen] = useState(false)
  const pathname = usePathname()

  // Admin user dropdown (topbar)
  const [adminOpen, setAdminOpen] = useState(false)
  const adminRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (adminRef.current && !adminRef.current.contains(e.target as Node)) setAdminOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  /* Sidebar rail: expanded with names by default; the header toggle pins or
     unpins it, and the choice persists per hospital. The v2 key drops any
     collapsed state stored by the old icons-only default. */
  const pinKey = `lords:sidebar-pinned-v2:${hospitalSlug || 'default'}`

  // A boolean snapshot needs no referential cache, and getServerSnapshot keeps
  // SSR on the expanded default so there is no hydration mismatch. A stored
  // '0' (user collapsed it) corrects the first paint on hydrate.
  const sidebarPinned = useSyncExternalStore(
    useCallback((onStoreChange: () => void) => {
      window.addEventListener('storage', onStoreChange)
      window.addEventListener(PINNED_EVENT, onStoreChange)
      return () => {
        window.removeEventListener('storage', onStoreChange)
        window.removeEventListener(PINNED_EVENT, onStoreChange)
      }
    }, []),
    useCallback(() => {
      try {
        return localStorage.getItem(pinKey) !== '0'
      } catch {
        return true
      }
    }, [pinKey]),
    () => true
  )
  const toggleSidebarPinned = useCallback(() => {
    const next = localStorage.getItem(pinKey) === '0'
    try {
      localStorage.setItem(pinKey, next ? '1' : '0')
    } catch {}
    window.dispatchEvent(new Event(PINNED_EVENT))
  }, [pinKey])

  // Click-driven only: the toggle icon is the single source of truth for the rail.
  // Labels follow the rail on desktop, but the mobile drawer (always w-72 and
  // with no pin toggle of its own) always shows them — otherwise the drawer
  // opens as icons-only with no way to expand it.
  const railExpanded = sidebarPinned
  const labelCls = railExpanded ? '' : 'lg:hidden'
  const asideWidth = sidebarPinned ? 'w-72' : 'w-72 lg:w-20'
  const contentPad = sidebarPinned ? 'lg:pl-72' : 'lg:pl-20'

  const [manualOpen, setManualOpen] = useState<{ title: string | null; forPath: string }>({
    title: null,
    forPath: pathname ?? '/',
  })
  const [openSubmenus, setOpenSubmenus] = useState<Record<string, boolean>>({})
  // A manual expand is only valid for the route it happened on, so navigating
  // hands control back to the active section (React's documented
  // adjust-state-on-prop-change pattern, no effect needed).
  if (manualOpen.forPath !== (pathname ?? '/')) {
    setManualOpen({ title: null, forPath: pathname ?? '/' })
  }

  function toggleSection(title: string, isActive: boolean) {
    setManualOpen((prev) => {
      const isOpen = prev.title !== null ? prev.title === title : isActive
      return { title: isOpen ? null : title, forPath: pathname ?? '/' }
    })
  }

  async function handleLogout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } catch (err) {
      // A failed logout call must never leave the user stuck (or surface as an
      // unhandled rejection that trips the dev overlay).
      console.error('[shell] logout request failed:', err)
    } finally {
      router.push('/login')
      router.refresh()
    }
  }

  /*
   * Building the menu reads permissions and localStorage-backed visibility.
   * Guard it so one malformed permission payload or nav entry can never throw
   * during Shell render and unmount the navigation for the whole app.
   */
  let visibleSections: typeof sidebarSections = []
  let activeSection: { title: string; href: string } | null = null
  try {
    const baseVisibleSections = sidebarSections.filter(
      (s) =>
        moduleVisible(s.module, s.modules) &&
        canAccessSection(s, permissions, isSuperAdmin) &&
        s.items.some(
          (i) =>
            moduleVisible(i.module, i.modules) &&
            canAccessItem(i.permission, i.permissionAny, permissions, isSuperAdmin)
        )
    )
    visibleSections = baseVisibleSections
      .filter((s) => !isHidden(`sec:${s.title}`))
      .map((s) => ({
        ...s,
        items: s.items
          .filter((it) => moduleVisible(it.module, it.modules))
          .filter((it) => canAccessItem(it.permission, it.permissionAny, permissions, isSuperAdmin))
          .filter((it) => !isHidden(`item:${it.href}`)),
      }))
      .filter((s) => s.items.length > 0)

    /**
     * Titles of the section owning the current route, plus its active item.
     * Some hrefs are intentionally reused across sections (e.g. /dr-rect-visit-detail),
     * so only the first match is treated as active to keep exactly one section open.
     */
    for (const s of visibleSections) {
      const hit = s.items.find(
        (it) =>
          isRouteActive(pathname, it.href) ||
          it.children?.some((child) => isRouteActive(pathname, child.href))
      )
      if (hit) {
        const activeChild = hit.children?.find((child) => isRouteActive(pathname, child.href))
        activeSection = { title: s.title, href: activeChild?.href ?? hit.href }
        break
      }
    }
  } catch (err) {
    console.error('[shell] failed to build navigation:', err)
  }

  const manageableSections = useMemo(
    () =>
      sidebarSections
        .filter(
          (s) =>
            moduleVisible(s.module, s.modules) &&
            canAccessSection(s, permissions, isSuperAdmin)
        )
        .map((s) => ({
          ...s,
          items: s.items
            .filter((it) => moduleVisible(it.module, it.modules))
            .filter((it) =>
              canAccessItem(it.permission, it.permissionAny, permissions, isSuperAdmin)
            ),
        }))
        .filter((s) => s.items.length > 0),
    [moduleVisible, permissions, isSuperAdmin]
  )

  const manageableHiddenCount = useMemo(
    () =>
      manageableSections.reduce((total, section) => {
        if (hiddenKeys[`sec:${section.title}`] === true) return total + section.items.length
        return (
          total +
          section.items.filter((item) => hiddenKeys[`item:${item.href}`] === true).length
        )
      }, 0),
    [manageableSections, hiddenKeys]
  )

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-900">
      {/* Sidebar backdrop (mobile) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/70 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex max-w-[85vw] flex-col overflow-hidden border-r border-white/10 bg-[#070a16]/95 text-white backdrop-blur-xl transition-[width] duration-200 ease-out lg:translate-x-0 ${asideWidth} ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Decorative glows */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="orb right-[-8rem] top-[-6rem] h-72 w-72 bg-indigo-600/35" />
          <div className="orb bottom-[-10rem] left-[-7rem] h-80 w-80 bg-cyan-500/25" />
        </div>

        {/* Brand */}
        <div className="relative flex h-16 shrink-0 items-center gap-3 border-b border-white/10 px-5">
          <Link
            href="/"
            title={`${hospitalName} — hospital overview`}
            className="group flex min-w-0 items-center gap-3 rounded-lg transition-opacity hover:opacity-80"
          >
            {hospitalLogo ? (
              railExpanded ? (
                <img
                  src={hospitalLogo}
                  alt={hospitalName}
                  className="h-10 w-auto max-w-[200px] shrink-0 object-contain drop-shadow-[0_0_18px_rgba(255,255,255,0.45)]"
                />
              ) : (
                <img
                  src={hospitalLogo}
                  alt={hospitalName}
                  className="h-9 w-9 shrink-0 rounded-xl bg-white/95 object-contain p-1 drop-shadow-[0_0_14px_rgba(255,255,255,0.5)]"
                />
              )
            ) : (
              <>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-400 text-white shadow-lg shadow-indigo-500/40">
                  <Building2 className="h-5 w-5" />
                </div>
                <div className={`min-w-0 ${labelCls}`}>
                  <p className="truncate text-sm font-semibold leading-tight text-white">
                    {hospitalName}
                  </p>
                  <p className="truncate text-xs text-slate-400">{hospitalSlug}</p>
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
          <SectionErrorBoundary
            title="Menu unavailable"
            description="Topbar links still work while the menu recovers."
            compact
            variant="dark"
            className="m-1"
          >
          {visibleSections.map((section) => {
            const visibleItems = section.items
              .filter((item) => moduleVisible(item.module, item.modules))
              .filter((item) =>
                canAccessItem(item.permission, item.permissionAny, permissions, isSuperAdmin)
              )
            if (visibleItems.length === 0) return null
            const isActiveSection = activeSection?.title === section.title
            // A manual expand wins for this route; otherwise the active section is open.
            const isOpen =
              manualOpen.title === null ? isActiveSection : manualOpen.title === section.title
            return (
              <div key={section.title} className="mb-1">
                <button
                  type="button"
                  onClick={() => toggleSection(section.title, isActiveSection)}
                  aria-expanded={isOpen}
                  title={section.title}
                  className={`group relative flex w-full items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 text-left text-sm font-semibold backdrop-blur-md transition-all duration-200 ${
                    isActiveSection
                      ? 'bg-gradient-to-r from-cyan-500/30 via-indigo-500/25 to-white/5 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.20),inset_0_-1px_0_rgba(34,211,238,0.18),0_12px_32px_-10px_rgba(34,211,238,0.55),0_6px_18px_-8px_rgba(0,0,0,0.9)] ring-1 ring-inset ring-cyan-300/40'
                      : 'bg-white/[0.055] text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_8px_20px_-12px_rgba(0,0,0,0.95)] ring-1 ring-inset ring-white/10 hover:bg-white/[0.10] hover:text-white hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_10px_26px_-10px_rgba(0,0,0,1)] hover:ring-white/20'
                  }`}
                >
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
                  />
                  <span
                    aria-hidden
                    className={`pointer-events-none absolute inset-x-3 bottom-0 h-px transition-all duration-200 ${
                      isActiveSection
                        ? 'bg-gradient-to-r from-transparent via-cyan-300 to-transparent shadow-[0_0_12px_2px_rgba(34,211,238,0.8)]'
                        : 'bg-gradient-to-r from-transparent via-cyan-400/45 to-transparent shadow-[0_0_8px_1px_rgba(34,211,238,0.3)] group-hover:via-cyan-300/80 group-hover:shadow-[0_0_12px_2px_rgba(34,211,238,0.55)]'
                    }`}
                  />
                  <section.icon
                    className={`relative h-5 w-5 shrink-0 ${isActiveSection ? 'text-white' : 'text-slate-300 group-hover:text-white'}`}
                  />
                  <span className={`flex-1 truncate ${labelCls}`}>
                    {section.title}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${labelCls} ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <ul className="mb-1 mt-1 space-y-0.5 border-l border-white/10 pl-2">
                    {visibleItems.map((item) => {
                      const children = (item.children ?? []).filter((child) =>
                        canAccessItem(child.permission, child.permissionAny, permissions, isSuperAdmin)
                      )
                      const childActive = children.some((child) => isRouteActive(pathname, child.href))
                      const groupOpen = openSubmenus[item.href] ?? childActive
                      if (children.length > 0) {
                        return (
                          <li key={item.href + item.label}>
                            <button
                              type="button"
                              onClick={() =>
                                setOpenSubmenus((prev) => ({
                                  ...prev,
                                  [item.href]: !groupOpen,
                                }))
                              }
                              title={item.label}
                              aria-expanded={groupOpen}
                              className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all ${
                                childActive
                                  ? 'font-bold text-cyan-200'
                                  : 'text-white hover:bg-white/10 hover:text-white'
                              }`}
                            >
                              <item.icon className={`h-4 w-4 shrink-0 ${childActive ? 'text-cyan-300' : 'text-white'}`} />
                              <span className={`flex-1 truncate text-left ${labelCls}`}>
                                {item.label}
                              </span>
                              <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform ${groupOpen ? 'rotate-180' : ''} ${labelCls}`} />
                            </button>
                            {groupOpen && (
                              <ul className="mb-1 ml-3 space-y-0.5 border-l border-white/10 pl-2">
                                {children.map((child) => {
                                  const childIsActive = isRouteActive(pathname, child.href)
                                  return (
                                    <li key={child.href + child.label}>
                                      <Link
                                        href={child.href}
                                        onClick={() => setSidebarOpen(false)}
                                        aria-current={childIsActive ? 'page' : undefined}
                                        title={railExpanded ? child.href : `${child.label} — ${child.href}`}
                                        className={`relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12px] transition-all ${
                                          childIsActive
                                            ? 'bg-gradient-to-r from-cyan-500 to-indigo-500 font-bold text-white shadow-md shadow-cyan-500/25 ring-1 ring-inset ring-white/20'
                                            : 'text-white hover:bg-white/10 hover:text-white'
                                        }`}
                                      >
                                        <child.icon className={`h-3.5 w-3.5 shrink-0 ${childIsActive ? 'text-white' : 'text-white/80'}`} />
                                        <span className={`truncate ${labelCls}`}>{child.label}</span>
                                      </Link>
                                    </li>
                                  )
                                })}
                              </ul>
                            )}
                          </li>
                        )
                      }
                      const isActiveItem = isRouteActive(pathname, item.href)
                      return (
                        <li key={item.href + item.label}>
                          <Link
                            href={item.href}
                            onClick={() => setSidebarOpen(false)}
                            aria-current={isActiveItem ? 'page' : undefined}
                            title={railExpanded ? item.href : `${item.label} — ${item.href}`}
                            className={`relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all ${
                              isActiveItem
                                ? 'bg-gradient-to-r from-cyan-500 to-indigo-500 font-bold text-white shadow-lg shadow-cyan-500/30 ring-1 ring-inset ring-white/20'
                                : 'text-white hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            {isActiveItem && (
                              <span aria-hidden className="absolute -left-2 top-1/2 h-6 w-1 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_8px_2px_rgba(34,211,238,0.7)]" />
                            )}
                            <item.icon
                              className={`h-4 w-4 shrink-0 ${isActiveItem ? 'text-white' : 'text-white/80'}`}
                            />
                            <span className={`truncate ${labelCls}`}>
                              {item.label}
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )
          })}
          </SectionErrorBoundary>
        </nav>

        {/* User footer */}
        <div className="relative border-t border-white/10 p-3">
          <div className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5 ring-1 ring-white/5">
            <UserAvatar initial={userName.charAt(0).toUpperCase()} wrapperClassName="h-9 w-9" textClassName="text-sm" />
            <div className={`min-w-0 flex-1 ${labelCls}`}>
              <p className="truncate text-sm font-medium text-white">{userName}</p>
              <p className="text-xs text-slate-400">
                {isSuperAdmin ? 'Super Admin' : 'User'}
              </p>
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
<header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-white/10 bg-[#070a16]/95 px-3 text-white backdrop-blur-xl lg:gap-4 lg:px-6">
          {/* Decorative glows — mirrored from the sidebar so the two bars read as a pair.
              Clipped here so the header itself stays overflow-visible for dropdowns. */}
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="orb right-[-7rem] top-[-6rem] h-80 w-80 bg-cyan-500/25" />
            <div className="orb bottom-[-10rem] left-[-8rem] h-72 w-72 bg-indigo-600/35" />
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
            onClick={toggleSidebarPinned}
            aria-pressed={sidebarPinned}
            title={sidebarPinned ? 'Close sidebar' : 'Open sidebar'}
            aria-label={sidebarPinned ? 'Close sidebar' : 'Open sidebar'}
          >
            {sidebarPinned ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </button>

          {/* Hospital ID chip — the short operator id (Booking App alias). */}
          <span
            title={hospitalCode ? `Your hospital ID is ${hospitalCode} · ${hospitalName}` : `${hospitalName} — no Hospital ID assigned yet`}
            className="relative inline-flex h-9 shrink-0 items-center gap-1.5 overflow-hidden rounded-xl border border-white/10 bg-white/5 px-2.5 backdrop-blur transition-colors hover:bg-white/10"
          >
            <Hash className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
            <span className="truncate font-mono text-xs font-black tracking-wider text-white">
              {hospitalCode ? `YOUR HOSPITAL ID IS : ${hospitalCode}` : 'HOSPITAL ID : —'}
            </span>
          </span>

          <div className="relative ml-auto flex min-w-0 items-center justify-end gap-1.5 lg:gap-2">
            <span className="hidden shrink-0 sm:inline-flex">
              <SectionErrorBoundary title="Shortcuts unavailable" compact variant="dark">
                <PageLinks />
              </SectionErrorBoundary>
            </span>
            <span className="hidden shrink-0 md:block">
              <SectionErrorBoundary title="Clock unavailable" compact variant="dark">
                <LiveClock />
              </SectionErrorBoundary>
            </span>
            <button
              onClick={() => setQuickLinksOpen(true)}
              title="Quick view — active modules & options"
              className="relative inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 text-xs font-semibold text-slate-200 backdrop-blur hover:bg-white/10 hover:text-white lg:px-3"
            >
              <Zap className="h-4 w-4 shrink-0 text-amber-300" />
              <span className="hidden lg:inline">Quick View</span>
            </button>
            <Link
              href="/ai/voice"
              title="Voice Command Center — speak Hindi, Bengali or English"
              className="relative inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-2.5 py-2 text-xs font-bold text-white shadow-lg shadow-cyan-500/25 transition hover:brightness-110 lg:px-3"
            >
              <Mic className="h-4 w-4 shrink-0" />
              <span className="hidden lg:inline">Voice AI</span>
              <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-300 ring-2 ring-[#070a16]" />
              </span>
            </Link>
            {isSuperAdmin && (
              <button
                onClick={() => setVisibilityOpen(true)}
                title="Manage sidebar modules (show/hide)"
                className="relative inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 text-xs font-semibold text-slate-200 backdrop-blur hover:bg-white/10 hover:text-white lg:px-3"
              >
                <LayoutGrid className="h-4 w-4 text-cyan-300" />
                <span className="hidden sm:inline">Modules</span>
                {manageableHiddenCount > 0 && (
                  <span className="rounded-full bg-cyan-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{manageableHiddenCount} hidden</span>
                )}
              </button>
            )}
            {/* Admin user dropdown */}
            <div ref={adminRef} className="relative">
              <button
                type="button"
                onClick={() => setAdminOpen((v) => !v)}
                title="Account menu"
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 py-1.5 pl-1.5 pr-2.5 text-xs font-semibold text-slate-200 backdrop-blur transition hover:bg-white/10 hover:text-white"
              >
                <UserAvatar initial={userName.charAt(0).toUpperCase()} wrapperClassName="h-6 w-6" textClassName="text-[11px] font-black" />
                <span className="hidden max-w-[90px] truncate lg:inline">{userName}</span>
                <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${adminOpen ? 'rotate-180' : ''}`} />
              </button>
              {adminOpen && (
                <div className="fade-in absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-white/10 bg-[#0b1020]/95 text-slate-200 shadow-2xl backdrop-blur-xl">
                  <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3">
                    <UserAvatar initial={userName.charAt(0).toUpperCase()} wrapperClassName="h-9 w-9" textClassName="text-sm font-black" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">{userName}</p>
                      <p className="text-[11px] text-slate-400">{isSuperAdmin ? 'Super Admin' : 'User'}</p>
                    </div>
                  </div>
                  <div className="p-1.5">
                    {[
                      { label: 'Profile', Icon: UserRound, act: () => router.push('/profile') },
                      { label: 'Message', Icon: MessageCircle, act: () => router.push('/chat') },
                      { label: 'Taskboard', Icon: ClipboardCheck, act: () => router.push('/task') },
                      { label: 'Help', Icon: CircleHelp, act: () => router.push('/Help') },
                      { label: 'Settings', Icon: Settings, act: () => router.push('/hospital-settings') },
                    ].map(({ label, Icon, act }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          setAdminOpen(false)
                          act()
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
                      >
                        <Icon className="h-4 w-4 text-slate-400" />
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

        <main className="min-w-0 flex-1 overflow-x-hidden p-4 lg:p-6">
          <SectionErrorBoundary
            title="This page could not load"
            description="Use the sidebar or any other module to keep working — only this page is affected."
          >
            {children}
          </SectionErrorBoundary>
        </main>
      </div>

      {/* Module visibility drawer — topbar icon → show all sidebar menu/submenu; admin toggles show/hide */}
      {visibilityOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setVisibilityOpen(false)} />
          <div className="relative flex h-full w-full max-w-[420px] flex-col border-l border-white/10 bg-[#0b1020] text-white shadow-2xl">
            <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 text-white">
                <LayoutGrid className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold">Manage Modules</h2>
                <p className="text-xs text-slate-400">Toggle active sidebar sections & submenu items</p>
              </div>
              <button onClick={() => setVisibilityOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="border-b border-white/10 p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  value={visibilitySearch}
                  onChange={(e) => setVisibilitySearch(e.target.value)}
                  placeholder="Search modules, submenu..."
                  className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/40 focus:outline-none"
                />
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-xs text-slate-400">{manageableHiddenCount ? `${manageableHiddenCount} hidden` : 'All active modules visible'}</span>
                <button
                  onClick={resetVisibility}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset — show all
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-4">
              <div className="space-y-4">
                {manageableSections
                  .filter((s) => {
                    if (!visibilitySearch) return true
                    const q = visibilitySearch.toLowerCase()
                    return (
                      s.title.toLowerCase().includes(q) ||
                      s.items.some((it) => it.label.toLowerCase().includes(q) || it.href.toLowerCase().includes(q))
                    )
                  })
                  .map((section) => {
                    const secKey = `sec:${section.title}`
                    const secHidden = isHidden(secKey)
                    const filteredItems = section.items.filter((it) => {
                      if (!visibilitySearch) return true
                      const q = visibilitySearch.toLowerCase()
                      return it.label.toLowerCase().includes(q) || it.href.toLowerCase().includes(q)
                    })
                    return (
                      <div key={section.title} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <label className="flex cursor-pointer items-center gap-3">
                          <button
                            type="button"
                            onClick={() => toggleHidden(secKey)}
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${secHidden ? 'border-amber-400/30 bg-amber-500/20 text-amber-300' : 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'}`}
                            title={secHidden ? 'Hidden — click to show' : 'Visible — click to hide'}
                          >
                            {secHidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                          <section.icon className="h-4 w-4 shrink-0 text-slate-400" />
                          <span className={`flex-1 text-sm font-semibold ${secHidden ? 'text-slate-500 line-through' : 'text-white'}`}>{section.title}</span>
                          <span className="text-xs text-slate-500">{section.items.length}</span>
                        </label>
                        <ul className={`mt-3 space-y-1 border-t border-white/5 pt-3 ${secHidden ? 'opacity-40' : ''}`}>
                          {filteredItems.map((it) => {
                            const itemKey = `item:${it.href}`
                            const itemHidden = isHidden(itemKey) || secHidden
                            return (
                              <li key={it.href + it.label} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5">
                                <button
                                  type="button"
                                  onClick={() => toggleHidden(itemKey)}
                                  disabled={secHidden}
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-xs transition-colors disabled:opacity-40 ${itemHidden && !secHidden ? 'border-amber-400/30 bg-amber-500/15 text-amber-300' : secHidden ? 'border-white/10 bg-white/5 text-slate-500' : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'}`}
                                  title={itemHidden ? 'Hidden' : 'Visible'}
                                >
                                  {itemHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                </button>
                                <it.icon className={`h-3.5 w-3.5 shrink-0 ${itemHidden ? 'text-slate-600' : 'text-slate-400'}`} />
                                <span className={`flex-1 truncate text-xs ${itemHidden ? 'text-slate-500 line-through' : 'text-slate-300'}`}>{it.label}</span>
                                <span className="truncate text-[10px] font-mono text-slate-600">{it.href}</span>
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    )
                  })}
              </div>
              <p className="mt-6 rounded-xl border border-cyan-400/15 bg-cyan-400/5 px-4 py-3 text-xs leading-relaxed text-slate-400">
                Admin control: hidden modules stay in the app but are removed from the sidebar for this device. Share with team via role permissions in <Link href="/access-control" className="text-cyan-300 underline">Access Control</Link> for server-enforced gating.
              </p>
            </div>
            <div className="border-t border-white/10 p-4">
              <button
                onClick={() => setVisibilityOpen(false)}
                className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 hover:from-indigo-500 hover:to-cyan-400"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      {quickLinksOpen && (
        <SectionErrorBoundary title="Quick view unavailable" description="Close this panel and use the sidebar to continue." compact>
          <QuickLinks
            onClose={() => setQuickLinksOpen(false)}
            permissions={permissions}
            isSuperAdmin={isSuperAdmin}
            hiddenKeys={hiddenKeys}
            enabledModules={enabledModules}
          />
        </SectionErrorBoundary>
      )}
    </div>
  )
}