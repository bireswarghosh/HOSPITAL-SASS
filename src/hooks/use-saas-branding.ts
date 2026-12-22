'use client'

import { useEffect, useState } from 'react'

export type ClientBranding = {
  appName: string
  primaryColor: string
  navColor: string
  logoPath: string | null
}

const FALLBACK: ClientBranding = {
  appName: 'AppstroMed',
  primaryColor: '#0b4f6c',
  navColor: '#070a16',
  logoPath: '/assets/appstromed-full.png',
}

/** Public branding shared by the console shell and both login screens. */
export function useSaasBranding(): ClientBranding {
  const [branding, setBranding] = useState<ClientBranding>(FALLBACK)

  useEffect(() => {
    let cancelled = false
    fetch('/api/public/branding', { cache: 'no-store' })
      .then((response) => response.json())
      .then((json) => {
        if (cancelled || !json?.success || !json.data) return
        const next: ClientBranding = {
          appName: String(json.data.appName || FALLBACK.appName),
          primaryColor: /^#[0-9a-fA-F]{6}$/.test(String(json.data.primaryColor))
            ? String(json.data.primaryColor)
            : FALLBACK.primaryColor,
          navColor: /^#[0-9a-fA-F]{6}$/.test(String(json.data.navColor))
            ? String(json.data.navColor)
            : FALLBACK.navColor,
          logoPath: json.data.logoPath ? String(json.data.logoPath) : null,
        }
        setBranding(next)
        document.documentElement.style.setProperty('--saas-primary', next.primaryColor)
        document.documentElement.style.setProperty('--saas-nav', next.navColor)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  return branding
}
