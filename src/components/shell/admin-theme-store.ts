export type ThemeMode = 'dark' | 'light'

export type ThemeColors = {
  lightBg: string
  darkBg: string
  accent: string
  gradA: string
  gradB: string
  ok: string
  warn: string
}

export type AdminThemeState = {
  mode: ThemeMode
  colors: ThemeColors
}

export const DEFAULT_THEME_COLORS: ThemeColors = {
  lightBg: '#F7F2F2',
  darkBg: '#053F52',
  accent: '#22D3EE',
  gradA: '#A5B4FC',
  gradB: '#F0ABFC',
  ok: '#34D399',
  warn: '#FBBF24',
}

export const THEME_STORAGE_KEY = 'dc-admin-theme:v1'

/** Stable empty snapshot so useSyncExternalStore does not loop on the server. */
export const EMPTY_THEME: AdminThemeState = { mode: 'dark', colors: DEFAULT_THEME_COLORS }

/** Same-tab change signal, since the native `storage` event only fires cross-tab. */
export const THEME_EVENT = 'lords:admin-theme-change'

const isHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v)

export function normalizeHex(value: string) {
  return value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6).toUpperCase()
}

/** Accepts `#abc123` or a bare `abc123`; returns '' when unusable. */
export function cleanHex(value: string) {
  const dirty = normalizeHex(value)
  if (isHex(`#${dirty}`)) return `#${dirty}`
  return dirty.length === 6 ? `#${dirty}` : ''
}

export function activeThemeBackground(state: AdminThemeState) {
  return state.mode === 'dark' ? state.colors.darkBg : state.colors.lightBg
}

/** The custom properties the themed surfaces rely on; the rest live in globals.css. */
export function themeCssVars(state: AdminThemeState): React.CSSProperties {
  return {
    '--dc-bg': activeThemeBackground(state),
    '--dc-accent': state.colors.accent,
    '--dc-grad-a': state.colors.gradA,
    '--dc-grad-b': state.colors.gradB,
    '--dc-ok': state.colors.ok,
    '--dc-warn': state.colors.warn,
  } as React.CSSProperties
}

/**
 * useSyncExternalStore requires a referentially stable snapshot, but JSON.parse
 * allocates a new object every call — which would loop forever. Cache by the raw
 * string so the same stored value always returns the same object reference.
 */
const themeCache = new Map<string, { raw: string | null; value: AdminThemeState }>()

export function readAdminTheme(storageKey: string = THEME_STORAGE_KEY): AdminThemeState {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(storageKey)
  } catch {
    return EMPTY_THEME
  }

  const cached = themeCache.get(storageKey)
  if (cached && cached.raw === raw) return cached.value

  let value = EMPTY_THEME
  if (raw) {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        const mode = parsed.mode === 'light' ? 'light' : 'dark'
        const colors = { ...DEFAULT_THEME_COLORS, ...(parsed.colors ?? {}) }
        // a stored colour that no longer parses must not leak into the UI
        for (const key of Object.keys(DEFAULT_THEME_COLORS) as (keyof ThemeColors)[]) {
          if (!isHex(colors[key])) colors[key] = DEFAULT_THEME_COLORS[key]
        }
        value = { mode, colors }
      }
    } catch {
      value = EMPTY_THEME
    }
  }

  themeCache.set(storageKey, { raw, value })
  return value
}

export function writeAdminTheme(
  next: AdminThemeState,
  storageKey: string = THEME_STORAGE_KEY
) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next))
  } catch {}
  window.dispatchEvent(new Event(THEME_EVENT))
}
