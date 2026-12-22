import 'server-only'

import { prisma } from '@/lib/prisma'

export type SaasBranding = {
  appName: string
  primaryColor: string
  navColor: string
  logoPath: string | null
}

const DEFAULTS: SaasBranding = {
  appName: 'AppstroMed',
  primaryColor: '#0b4f6c',
  navColor: '#070a16',
  logoPath: '/assets/appstromed-full.png',
}

export async function getSaasBranding(): Promise<SaasBranding> {
  try {
    const row = await prisma.saas_branding.findUnique({ where: { id: 1 } })
    if (!row) return DEFAULTS
    return {
      appName: row.app_name || DEFAULTS.appName,
      primaryColor: /^#[0-9a-fA-F]{6}$/.test(row.primary_color) ? row.primary_color : DEFAULTS.primaryColor,
      navColor: /^#[0-9a-fA-F]{6}$/.test(row.nav_color) ? row.nav_color : DEFAULTS.navColor,
      logoPath: row.logo_path || null,
    }
  } catch {
    return DEFAULTS
  }
}
