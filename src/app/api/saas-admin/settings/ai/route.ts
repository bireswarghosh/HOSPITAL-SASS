import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { listAiProviders, saveAiProvider, testAiProvider } from '@/lib/ai/store'

/**
 * AI providers — Platform Settings.
 *
 * `GET /api/saas-admin/settings/ai` — read the provider registry merged with
 * saved rows. Never contains keys; only `hasKey` + last four characters.
 *
 * `POST` (write role) — two forms, picked by `body.action`:
 *   - action 'save' (default): upsert provider config/key/enabled.
 *   - action 'test': probe the provider endpoint and persist the status.
 *
 * Both mutations are audited in `saas_activity_log`. API keys are encrypted
 * at rest and never echoed back.
 */
export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access

  try {
    const data = await listAiProviders()
    return NextResponse.json({ success: true, data })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'AI providers read failed' },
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

  const providerKey = typeof body.provider_key === 'string' ? body.provider_key : ''
  if (!providerKey) {
    return NextResponse.json({ success: false, message: 'provider_key is required' }, { status: 400 })
  }

  try {
    if (body.action === 'test') {
      const data = await testAiProvider(providerKey)
      await logSaasAction({
        admin: access.admin,
        action: 'ai.providers.test',
        page: '/saas-admin/settings',
        details: `Tested ${providerKey} (${data.status})`,
        request,
      })
      return NextResponse.json({ success: true, data, message: 'Connection tested' })
    }

    const data = await saveAiProvider(
      {
        providerKey,
        apiKey: typeof body.api_key === 'string' ? body.api_key : undefined,
        baseUrl: typeof body.base_url === 'string' ? body.base_url : undefined,
        model: typeof body.model === 'string' ? body.model : undefined,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
      },
      access.admin.id
    )
    await logSaasAction({
      admin: access.admin,
      action: 'ai.providers.update',
      page: '/saas-admin/settings',
      details: `Updated ${providerKey} (model ${data.model})`,
      request,
    })
    return NextResponse.json({ success: true, data, message: 'Provider saved' })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'AI provider update failed' },
      { status: 400 }
    )
  }
}