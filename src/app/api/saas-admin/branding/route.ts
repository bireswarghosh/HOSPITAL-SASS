import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { getSaasBranding } from '@/lib/saas-branding'

export const dynamic = 'force-dynamic'

/** GET /api/saas-admin/branding — platform name, theme colours and logo. */
export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access
  return NextResponse.json({ success: true, data: await getSaasBranding() })
}

/** PUT /api/saas-admin/branding — update app name, accent colour, nav colour and logo. */
export async function PUT(request: NextRequest) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const body = (await request.json().catch(() => ({}))) as {
    appName?: unknown
    primaryColor?: unknown
    navColor?: unknown
  }
  const appName = typeof body.appName === 'string' ? body.appName.trim().slice(0, 120) : ''
  const primaryColor = typeof body.primaryColor === 'string' ? body.primaryColor.trim() : ''
  const navColor = typeof body.navColor === 'string' ? body.navColor.trim() : ''

  if (!appName) return NextResponse.json({ success: false, message: 'App name is required' }, { status: 400 })
  if (!/^#[0-9a-fA-F]{6}$/.test(primaryColor)) {
    return NextResponse.json({ success: false, message: 'Primary color must be a 6-digit hex value' }, { status: 400 })
  }
  if (navColor && !/^#[0-9a-fA-F]{6}$/.test(navColor)) {
    return NextResponse.json({ success: false, message: 'Sidebar color must be a 6-digit hex value' }, { status: 400 })
  }

  const data = await prisma.saas_branding.upsert({
    where: { id: 1 },
    update: {
      app_name: appName,
      primary_color: primaryColor,
      ...(navColor ? { nav_color: navColor } : {}),
      updated_at: new Date(),
    },
    create: {
      id: 1,
      app_name: appName,
      primary_color: primaryColor,
      ...(navColor ? { nav_color: navColor } : {}),
    },
    select: { app_name: true, primary_color: true, nav_color: true, logo_path: true },
  })

  await logSaasAction({
    admin: access.admin,
    action: 'branding.update',
    page: '/saas-admin/settings',
    details: `Updated branding (${appName}, ${primaryColor}, nav ${data.nav_color})`,
    request,
  })

  return NextResponse.json({
    success: true,
    data: {
      appName: data.app_name,
      primaryColor: data.primary_color,
      navColor: data.nav_color,
      logoPath: data.logo_path,
    },
    message: 'Branding updated',
  })
}
