'use client'

import { useSyncExternalStore } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'

export type AuthThemeMode = 'light' | 'dark' | 'system'

const THEME_KEY = 'auth:theme'
const THEME_EVENT = 'lords:auth-theme-change'

function subscribeToTheme(onChange: () => void) {
  window.addEventListener('storage', onChange)
  window.addEventListener(THEME_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(THEME_EVENT, onChange)
  }
}

function readThemeMode(): AuthThemeMode {
  try {
    const raw = window.localStorage.getItem(THEME_KEY)
    return raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system'
  } catch {
    return 'system'
  }
}

function serverThemeMode(): AuthThemeMode {
  return 'system'
}

function writeThemeMode(mode: AuthThemeMode) {
  try {
    window.localStorage.setItem(THEME_KEY, mode)
  } catch {
    // Storage disabled — the toggle still works for this page view.
  }
  window.dispatchEvent(new Event(THEME_EVENT))
}

function subscribeToSystem(onChange: () => void) {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

function readSystemDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function serverSystemDark(): boolean {
  return false
}

/**
 * Shared light/dark/auto theme for the auth screens.
 *
 * `mode` is what the user picked; `isDark` is what should be painted after
 * resolving "system" against the OS preference. The choice is shared between
 * `/login` and `/saas-admin/login` through the same storage key.
 */
export function useAuthTheme() {
  const mode = useSyncExternalStore(
    subscribeToTheme,
    readThemeMode,
    serverThemeMode
  )
  const systemDark = useSyncExternalStore(
    subscribeToSystem,
    readSystemDark,
    serverSystemDark
  )
  return {
    mode,
    isDark: mode === 'dark' || (mode === 'system' && systemDark),
    setMode: writeThemeMode,
  }
}

export function AuthThemeToggle({
  mode,
  isDark,
  onChange,
}: {
  mode: AuthThemeMode
  isDark: boolean
  onChange: (mode: AuthThemeMode) => void
}) {
  const options = [
    { id: 'light' as const, label: 'Light', Icon: Sun },
    { id: 'dark' as const, label: 'Dark', Icon: Moon },
    { id: 'system' as const, label: 'Auto', Icon: Monitor },
  ]

  return (
    <div className="absolute end-4 top-4 z-30 sm:end-6 sm:top-6">
      <div
        className={`flex items-center rounded-full border p-1 shadow-lg backdrop-blur-xl ${
          isDark
            ? 'border-white/10 bg-white/[0.08]'
            : 'border-white/70 bg-white/60'
        }`}
      >
        {options.map(({ id, label, Icon }) => {
          const active = mode === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-pressed={active}
              aria-label={`${label} theme`}
              title={`${label} theme`}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-all sm:px-3 ${
                active
                  ? isDark
                    ? 'bg-white/20 text-white shadow-sm'
                    : 'bg-white text-slate-900 shadow-sm'
                  : isDark
                    ? 'text-slate-400 hover:text-white'
                    : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">{label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
