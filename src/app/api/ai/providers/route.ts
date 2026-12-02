import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { isSuperAdmin } from '@/lib/permissions'
import {
  clearAiProviderKey,
  getUsableLlmProviders,
  listAiProviders,
  saveAiProvider,
  setAiProviderEnabled,
  testAiProvider,
} from '@/lib/ai/store'
import { getAiUsageSnapshot, getCooldown } from '@/lib/ai/usage'

export const dynamic = 'force-dynamic'

async function snapshot() {
  const [providers, chain] = await Promise.all([listAiProviders(), getUsableLlmProviders()])
  const usage = getAiUsageSnapshot()
  return {
    providers: providers.map((provider) => ({
      ...provider,
      usedToday: usage.providers[provider.key]?.requests ?? 0,
      tokensToday: usage.providers[provider.key]?.tokens ?? 0,
      cooldown: getCooldown(provider.key),
    })),
    chain: chain.map((provider) => ({
      key: provider.key,
      label: provider.label,
      model: provider.model,
      free: provider.free,
      dailyLimit: provider.dailyLimit,
      usedToday: usage.providers[provider.key]?.requests ?? 0,
      cooldown: getCooldown(provider.key),
    })),
    usage: usage.entries,
  }
}

/**
 * GET /api/ai/providers
 *
 * Server-backed AI provider console for `/ai/api-settings`. Returns every
 * registry provider merged with its saved connection, the free-first fallback
 * chain, current per-provider usage and cooldown state. Keys are never exposed.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  try {
    return NextResponse.json(
      { success: true, data: await snapshot() },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Failed to read AI providers' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/ai/providers
 *
 * Actions:
 *  - save       { providerKey, apiKey?, baseUrl?, model?, enabled?, accountId? }
 *  - test       { providerKey }
 *  - enable     { providerKey }
 *  - disable    { providerKey }
 *  - remove-key { providerKey }
 *
 * Mutations require a hospital super-admin. Cloudflare accepts an `accountId`
 * and builds the correct `/accounts/{id}/ai/v1` base URL server-side.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!isSuperAdmin(session.adminLevel)) {
    return NextResponse.json({ success: false, message: 'Only an administrator can change AI provider settings' }, { status: 403 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const action = typeof body.action === 'string' ? body.action : 'save'
  const providerKey = typeof body.providerKey === 'string' ? body.providerKey.trim() : ''
  if (!providerKey) {
    return NextResponse.json({ success: false, message: 'providerKey is required' }, { status: 400 })
  }

  try {
    if (action === 'test') {
      const data = await testAiProvider(providerKey)
      return NextResponse.json({ success: true, data: await snapshot(), tested: data, message: 'Connection tested' })
    }

    if (action === 'enable' || action === 'disable') {
      await setAiProviderEnabled(providerKey, action === 'enable')
      return NextResponse.json({ success: true, data: await snapshot(), message: action === 'enable' ? 'Provider enabled' : 'Provider disabled' })
    }

    if (action === 'remove-key') {
      await clearAiProviderKey(providerKey)
      return NextResponse.json({ success: true, data: await snapshot(), message: 'API key removed' })
    }

    let baseUrl = typeof body.baseUrl === 'string' ? body.baseUrl.trim() : undefined
    if (providerKey === 'cloudflare') {
      const accountId = typeof body.accountId === 'string' ? body.accountId.trim() : ''
      if (!accountId) {
        return NextResponse.json(
          { success: false, message: 'Cloudflare Account ID is required. Find it on the Workers AI dashboard.' },
          { status: 400 }
        )
      }
      baseUrl = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1`
    }

    const saved = await saveAiProvider(
      {
        providerKey,
        apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
        baseUrl,
        model: typeof body.model === 'string' ? body.model : undefined,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
      },
      session.userId
    )

    return NextResponse.json({ success: true, data: await snapshot(), saved, message: 'Provider saved' })
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'AI provider action failed' },
      { status: 400 }
    )
  }
}
