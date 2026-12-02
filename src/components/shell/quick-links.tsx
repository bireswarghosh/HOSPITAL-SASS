'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { EyeOff, Search, X, Zap } from 'lucide-react'
import { sidebarSections, type SidebarItem } from './sidebar-nav'
import { canAccessItem, canAccessSection, isRouteActive, sectionTables } from './nav-access'
import type { PermissionMap } from '@/lib/permissions'

type QuickLinksProps = {
  onClose: () => void
  permissions: PermissionMap
  isSuperAdmin: boolean
  hiddenKeys: Record<string, boolean>
  enabledModules: string[] | null
}

/**
 * Global "Quick View" — the active modules and options for this hospital.
 * Reads sidebar-nav.ts directly and applies the same permission, module and
 * visibility rules as the sidebar.
 */
export default function QuickLinks({
  onClose,
  permissions,
  isSuperAdmin,
  hiddenKeys,
  enabledModules,
}: QuickLinksProps) {
  const [query, setQuery] = useState('')
  const pathname = usePathname()
  const searchRef = useRef<HTMLInputElement>(null)

  // Mounted only while open, so query/search state starts fresh on every open.
  useEffect(() => {
    const id = window.setTimeout(() => searchRef.current?.focus(), 50)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.clearTimeout(id)
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  // Close when the route changes (e.g. browser back/forward).
  const openedAt = useRef(pathname)
  useEffect(() => {
    if (openedAt.current === pathname) return
    onClose()
  }, [pathname, onClose])

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const enabledModuleSet = enabledModules ? new Set(enabledModules) : null
    const moduleAllowed = (module?: string, modules?: string[]) => {
      if (!enabledModuleSet) return true
      const wanted = modules?.length ? modules : module ? [module] : []
      return wanted.length === 0 || wanted.some((key) => enabledModuleSet.has(key))
    }

    return sidebarSections
      .filter(
        (s) =>
          moduleAllowed(s.module, s.modules) &&
          canAccessSection(s, permissions, isSuperAdmin)
      )
      .map((s) => {
        const items = s.items
          .filter((it) => moduleAllowed(it.module, it.modules))
          .flatMap((it) =>
            it.children?.length
              ? it.children.filter((child) => moduleAllowed(child.module, child.modules))
              : [it]
          )
          .filter((it) =>
            canAccessItem(it.permission, it.permissionAny, permissions, isSuperAdmin)
          )
        if (!q) return { section: s, items, hiddenCount: 0 }
        const sectionHit = s.title.toLowerCase().includes(q)
        const matched = items.filter(
          (it) =>
            sectionHit ||
            it.label.toLowerCase().includes(q) ||
            it.href.toLowerCase().includes(q)
        )
        return {
          section: s,
          items: matched,
          hiddenCount: items.filter(
            (it) =>
              hiddenKeys[`sec:${s.title}`] === true || hiddenKeys[`item:${it.href}`] === true
          ).length,
        }
      })
      .filter((g) => g.items.length > 0)
  }, [query, permissions, isSuperAdmin, hiddenKeys, enabledModules])

  const linkCount = groups.reduce((n, g) => n + g.items.length, 0)
  const isHidden = (sectionTitle: string, item: SidebarItem) =>
    hiddenKeys[`sec:${sectionTitle}`] === true || hiddenKeys[`item:${item.href}`] === true

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm" onClick={onClose} />

      <div className="relative flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0b1020] text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white">
            <Zap className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold">Quick View</h2>
            <p className="text-xs text-slate-400">
              {groups.length} active modules · {linkCount} options — matching your sidebar
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close quick view"
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search */}
        <div className="border-b border-white/10 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search every module and option…"
              className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400/40 focus:outline-none"
            />
          </div>
        </div>

        {/* All modules, all expanded */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {groups.length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-500">
              No modules match “{query}”.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {groups.map(({ section, items, hiddenCount }) => {
                const tables = sectionTables[section.title] ?? []
                return (
                  <section
                    key={section.title}
                    className="flex flex-col rounded-xl border border-white/10 bg-white/[0.03] p-3"
                  >
                    <div className="flex items-center gap-2">
                      <section.icon className="h-4 w-4 shrink-0 text-amber-300" />
                      <h3 className="flex-1 truncate text-xs font-bold uppercase tracking-wider text-white">
                        {section.title}
                      </h3>
                      <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                        {items.length}
                      </span>
                    </div>
                    {tables.length > 0 && (
                      <p className="mt-1 truncate font-mono text-[10px] text-slate-500">
                        DB: {tables.join(', ')}
                      </p>
                    )}
                    <ul className="mt-2.5 flex flex-wrap gap-1.5">
                      {items.map((item) => {
                        const active = isRouteActive(pathname, item.href)
                        const dim = isHidden(section.title, item)
                        return (
                          <li key={item.href + item.label}>
                            <Link
                              href={item.href}
                              onClick={onClose}
                              title={`${item.href}${dim ? ' — hidden from sidebar' : ''}`}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                                active
                                  ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                                  : 'border-white/10 bg-white/5 text-slate-300 hover:border-amber-400/40 hover:bg-amber-400/10 hover:text-white'
                              }`}
                            >
                              <item.icon
                                className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-amber-300' : 'text-slate-500'}`}
                              />
                              <span className="max-w-[11rem] truncate">{item.label}</span>
                              {dim && <EyeOff className="h-3 w-3 shrink-0 text-slate-600" />}
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                    {hiddenCount > 0 && (
                      <p className="mt-2 text-[10px] text-slate-500">
                        {hiddenCount} hidden from sidebar —{' '}
                        <Link href="/access-control" className="text-cyan-300 underline">
                          Access Control
                        </Link>
                      </p>
                    )}
                  </section>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-3">
          <p className="text-[11px] text-slate-500">
            Sourced from <code className="font-mono text-slate-400">sidebar-nav.ts</code> — only
            active hospital modules are shown.
          </p>
          <button
            onClick={onClose}
            className="rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2 text-xs font-semibold text-white transition-all hover:from-indigo-500 hover:to-cyan-400"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
