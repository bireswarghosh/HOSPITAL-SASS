'use client'

import { useEffect, useRef, useState, type ComponentType } from 'react'
import Link from 'next/link'
import {
  BedDouble,
  ClipboardPlus,
  FolderHeart,
  History,
  Microscope,
  Settings,
  ShoppingCart,
  Stethoscope,
  Grid2x2,
  LayoutDashboard,
} from 'lucide-react'

type PageLink = {
  label: string
  /** Set to null to keep the tile but show it as not linked yet. */
  href: string | null
  icon: ComponentType<{ className?: string }>
}

/**
 * The eight tiles in the panel. This is the one place to edit: change the
 * `href` to point a tile at whichever page it should open, or set it to null
 * while a page is still being decided. The order here is the order on screen.
 */
const PAGE_LINKS: PageLink[] = [
  { label: 'Overview', href: '/', icon: LayoutDashboard },
  { label: 'OPD', href: '/OpdDashboard', icon: Stethoscope },
  { label: 'IPD', href: '/IpdDashboard', icon: BedDouble },
  { label: 'Diagnostics', href: '/DiagnosticDashboard', icon: Microscope },
  { label: 'Visit Entry', href: '/visit_entry', icon: ClipboardPlus },
  { label: 'EMR', href: '/emr', icon: FolderHeart },
  { label: 'Patient History', href: '/patient-history', icon: History },
  { label: 'Others Bill', href: '/others-bill-register', icon: ShoppingCart },
  { label: 'Admin', href: '/admin', icon: Settings },
]

/**
 * Topbar shortcut panel: one icon in the topbar, and clicking it opens a small
 * box holding the eight page shortcuts. The panel dismisses on outside click or
 * Escape, and selecting a tile closes it so it does not hang around over the
 * page you just opened.
 */
export default function PageLinks() {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={wrapRef} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        title="Page shortcuts"
        aria-label="Page shortcuts"
        aria-expanded={open}
        aria-haspopup="true"
        className={`relative grid h-9 w-9 place-items-center rounded-xl border backdrop-blur transition-colors ${
          open
            ? 'border-cyan-400/50 bg-cyan-500/15 text-white'
            : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:text-white'
        }`}
      >
        <Grid2x2 className="h-4 w-4 text-cyan-300" />
      </button>

      {open && (
        <div className="floating-pager absolute right-0 top-full z-50 mt-2 w-[320px] rounded-2xl border border-white/10 bg-[#0b1020]/95 p-4 text-white shadow-2xl shadow-slate-900/40 backdrop-blur-xl">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 text-white shadow-md">
              <Grid2x2 className="h-4 w-4" />
            </div>
            <div>
              <p className="dc-fg text-xs font-black uppercase tracking-[0.2em] leading-tight">
                Shortcuts
              </p>
              <p className="dc-faint text-[10px] leading-tight">Jump to a page</p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-2">
            {PAGE_LINKS.map((link) => {
              const Icon = link.icon
              const body = (
                <>
                  <Icon className="h-5 w-5" />
                  <span className="text-[10px] font-semibold leading-tight">{link.label}</span>
                </>
              )
              const tile =
                'flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl border px-1 text-center transition-colors'

              return link.href ? (
                <Link
                  key={link.label}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className={`${tile} border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:text-white`}
                >
                  {body}
                </Link>
              ) : (
                <span
                  key={link.label}
                  title="Not linked yet"
                  aria-disabled
                  className={`${tile} border-white/5 bg-white/[0.02] text-slate-500 opacity-60`}
                >
                  {body}
                </span>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
