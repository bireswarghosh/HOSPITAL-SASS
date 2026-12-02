'use client'

import { useCallback, useSyncExternalStore } from 'react'
import {
  EMPTY_THEME,
  readAdminTheme,
  themeCssVars,
  THEME_EVENT,
  THEME_STORAGE_KEY,
} from '@/components/shell/admin-theme-store'

/**
 * Themed surface for the /admin preview. It only supplies the custom properties
 * now — the Theme Studio control itself lives in the app topbar and shares the
 * same store, so the two can never drift apart.
 */
export default function AdminTheme({ className = '', children }: { className?: string; children: React.ReactNode }) {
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

  return (
    <div data-dc-theme={theme.mode} className={className} style={themeCssVars(theme)}>
      {children}
    </div>
  )
}
