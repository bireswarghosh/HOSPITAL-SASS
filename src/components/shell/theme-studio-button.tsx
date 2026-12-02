'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Moon, Palette, RotateCcw, Sun } from 'lucide-react'
import {
  cleanHex,
  DEFAULT_THEME_COLORS,
  EMPTY_THEME,
  readAdminTheme,
  themeCssVars,
  THEME_EVENT,
  THEME_STORAGE_KEY,
  writeAdminTheme,
  type ThemeColors,
} from './admin-theme-store'

type Field = { key: keyof ThemeColors; label: string; hint: string; group: 'mode' | 'other' }

const FIELDS: Field[] = [
  { key: 'lightBg', label: 'Light background', hint: 'Mode: Light', group: 'mode' },
  { key: 'darkBg', label: 'Dark background', hint: 'Mode: Dark', group: 'mode' },
  { key: 'accent', label: 'Accent color', hint: 'Icons, links, highlights', group: 'other' },
  { key: 'gradA', label: 'Gradient from', hint: 'Hero name text', group: 'other' },
  { key: 'gradB', label: 'Gradient to', hint: 'Hero name text', group: 'other' },
  { key: 'ok', label: 'Success color', hint: 'Operation / status OK', group: 'other' },
  { key: 'warn', label: 'Warning color', hint: 'Pending / warning states', group: 'other' },
]

/**
 * Theme Studio control for the platform topbar. Reads and writes the same store the
 * /admin preview uses, so both surfaces always agree and survive a reload.
 *
 * Platform operators only: the saas-admin shell renders this, and it was
 * deliberately removed from the hospital `Shell` topbar so hospital users
 * never see it. The colors are written to localStorage on the one device and
 * then drive that device's whole UI, so leaving the control visible to
 * everyone meant any user could restyle the app out from under the rest of
 * the hospital.
 */
export default function ThemeStudioButton() {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  const theme = useSyncExternalStore(
    useCallback((onStoreChange: () => void) => {
      window.addEventListener('storage', onStoreChange)
      window.addEventListener(THEME_EVENT, onStoreChange)
      return () => {
        window.removeEventListener('storage', onStoreChange)
        window.removeEventListener(THEME_EVENT, onStoreChange)
      }
    }, []),
    useCallback(() => readAdminTheme(THEME_STORAGE_KEY), []),
    () => EMPTY_THEME
  )

  const { mode, colors } = theme
  const setMode = useCallback(
    (next: 'dark' | 'light') => writeAdminTheme({ ...readAdminTheme(THEME_STORAGE_KEY), mode: next }),
    []
  )
  const setColor = useCallback((key: keyof ThemeColors, value: string) => {
    const v = cleanHex(value)
    if (!v) return
    const current = readAdminTheme(THEME_STORAGE_KEY)
    writeAdminTheme({ ...current, colors: { ...current.colors, [key]: v } })
  }, [])
  const reset = useCallback(() => writeAdminTheme({ mode, colors: DEFAULT_THEME_COLORS }), [mode])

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
        title="Theme Studio — preview colors"
        aria-expanded={open}
        className={`relative inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold backdrop-blur transition-colors ${
          open
            ? 'border-cyan-400/50 bg-cyan-500/15 text-white'
            : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:text-white'
        }`}
      >
        <Palette className="h-4 w-4 text-cyan-300" />
        <span className="hidden sm:inline">Theme Studio</span>
      </button>

      {open && (
        <div
          data-dc-theme={mode}
          style={themeCssVars(theme)}
          className="floating-pager absolute right-0 top-full z-50 mt-2 w-[320px] rounded-2xl border border-white/10 bg-[#0b1020]/95 p-4 text-white shadow-2xl shadow-slate-900/40 backdrop-blur-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 text-white shadow-md">
                <Palette className="h-4 w-4" />
              </div>
              <div>
                <p className="dc-fg text-xs font-black uppercase tracking-[0.2em] leading-tight">
                  Theme Studio
                </p>
                <p className="dc-faint text-[10px] leading-tight">Saved on this device</p>
              </div>
            </div>
            <button
              onClick={reset}
              title="Reset all to defaults"
              className="dc-chip inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors hover:text-red-400"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="dc-fg inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold">
              <span
                className={`h-2 w-2 rounded-full ${mode === 'dark' ? 'dc-warn-bg' : 'dc-ok-bg'}`}
              />
              {mode === 'dark' ? 'Dark mode' : 'Light mode'}
            </span>
            <button
              onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}
              title={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="dc-chip flex h-9 w-9 items-center justify-center rounded-xl text-sm transition-all hover:scale-105"
            >
              {mode === 'dark' ? (
                <Sun className="dc-warn h-[18px] w-[18px]" />
              ) : (
                <Moon className="dc-fg h-[18px] w-[18px]" />
              )}
            </button>
          </div>

          <p className="dc-faint mt-3 text-[11px]">Pick any hex — changes apply instantly.</p>

          <div className="mt-3 max-h-[52vh] space-y-4 overflow-y-auto pr-1">
            <div>
              <p className="dc-faint mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em]">
                Mode backgrounds
              </p>
              <div className="space-y-2.5">
                {FIELDS.filter((f) => f.group === 'mode').map(renderField)}
              </div>
            </div>
            <div>
              <p className="dc-faint mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em]">
                Other colors
              </p>
              <div className="space-y-2.5">
                {FIELDS.filter((f) => f.group === 'other').map(renderField)}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )

  function renderField(f: Field) {
    const value = colors[f.key]
    return (
      <div key={f.key} className="flex items-center gap-3">
        <label className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-white/20 shadow-inner" style={{ background: value }}>
          <input
            type="color"
            value={value}
            onChange={(e) => setColor(f.key, e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
        <div className="min-w-0 flex-1">
          <p className="dc-fg truncate text-xs font-bold">{f.label}</p>
          <p className="dc-faint truncate text-[10px]">{f.hint}</p>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-black/10 bg-white px-2 py-1">
          <span className="dc-faint font-mono text-[10px]">#</span>
          <input
            value={value.replace('#', '')}
            onChange={(e) => setColor(f.key, e.target.value)}
            className="w-[68px] border-none bg-transparent font-mono text-[11px] font-bold uppercase outline-none"
            style={{ color: '#111827' }}
          />
        </div>
      </div>
    )
  }
}
