import { NextResponse } from 'next/server'
import { getSaasBranding } from '@/lib/saas-branding'

export const dynamic = 'force-dynamic'

/**
 * GET /api/public/branding — public platform branding for the login screens.
 * No authentication: it only exposes the app name, primary color and logo path.
 */
export async function GET() {
  return NextResponse.json(
    { success: true, data: await getSaasBranding() },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
