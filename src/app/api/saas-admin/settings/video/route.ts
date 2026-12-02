import { NextResponse, type NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import {
  listPlatformVideoProviders,
  markProviderHealth,
  providerDefinition,
  savePlatformVideoProvider,
} from '@/lib/video-providers'
import { testVideoProvider } from '@/lib/video-provider-test'
import { getUsageMap } from '@/lib/video-usage'

/**
 * Platform-level video consultation providers (super admin).
 *
 * GET  - registry merged with saved platform rows; secrets are masked.
 * POST - `{ action: 'save'|'test', provider, enabled?, priority?, config? }`.
 */

export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access
  try {
    const providers = await listPlatformVideoProviders()
    // Monthly free-minute usage drives the automatic provider switching.
    const usage = await getUsageMap(
      providers.map((p) => ({ key: p.key, config: p.config as Record<string, unknown> }))
    )
    return NextResponse.json({
      success: true,
      data: { providers: providers.map((p) => ({ ...p, usage: usage[p.key] })) },
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Video settings read failed' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const provider = typeof body.provider === 'string' ? body.provider : ''
  const def = providerDefinition(provider)
  if (!def) return NextResponse.json({ success: false, message: 'Unknown video provider' }, { status: 400 })

  try {
    if (body.action === 'test') {
      // Test against the platform row only; hospital 0 resolves platform defaults.
      const result = await testVideoProvider(0, def.key)
      await markProviderHealth(def.key, result.ok, result.ok ? null : result.message)
      return NextResponse.json({
        success: true,
        message: result.message,
        data: { ok: result.ok },
      })
    }

    const config = body.config && typeof body.config === 'object' ? (body.config as Record<string, unknown>) : undefined
    const providers = await savePlatformVideoProvider(def.key, {
      enabled: body.enabled === true,
      priority: typeof body.priority === 'number' ? body.priority : undefined,
      config,
      clearSecrets: Array.isArray(body.clearSecrets)
        ? body.clearSecrets.filter((v): v is string => typeof v === 'string')
        : undefined,
    })
    await logSaasAction({
      admin: access.admin,
      action: 'video_provider_save',
      page: '/saas-admin/settings',
      details: `${def.key} enabled=${body.enabled === true}`,
      request,
    })
    return NextResponse.json({ success: true, message: `${def.label} settings saved`, data: { providers } })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Video setting save failed' },
      { status: 400 }
    )
  }
}
