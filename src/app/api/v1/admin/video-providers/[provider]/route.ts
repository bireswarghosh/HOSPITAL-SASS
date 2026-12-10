import { NextResponse, type NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { listHospitalVideoProviders, providerDefinition, saveHospitalVideoProvider } from '@/lib/video-providers'
import { logVideoEvent, normalizeProviderToInternal } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

/**
 * `PUT /api/v1/admin/video-providers/[provider]` - enable/disable or update
 * encrypted credentials for Jitsi, 100ms, or ZEGOCLOUD for this hospital.
 */
export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const session = await getHospitalSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { provider } = await context.params
  const internalKey = normalizeProviderToInternal(provider) ?? provider
  const def = providerDefinition(internalKey)
  if (!def) {
    return NextResponse.json({ success: false, message: `Unknown video provider: ${provider}` }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  try {
    const config = body.config && typeof body.config === 'object' ? (body.config as Record<string, unknown>) : body
    await saveHospitalVideoProvider(session.hospitalId, def.key, {
      enabled: body.enabled !== undefined ? Boolean(body.enabled) : true,
      priority: typeof body.priority === 'number' ? body.priority : null,
      config,
      clearSecrets: Array.isArray(body.clearSecrets)
        ? body.clearSecrets.filter((v): v is string => typeof v === 'string')
        : undefined,
    })

    await logVideoEvent({
      hospitalId: session.hospitalId,
      eventType: 'admin.video_provider.updated',
      userId: session.userId,
      role: 'admin',
      provider: provider.toLowerCase(),
      eventData: { enabled: body.enabled !== undefined ? Boolean(body.enabled) : true },
    })

    const data = await listHospitalVideoProviders(session.hospitalId)
    return NextResponse.json({
      success: true,
      message: `${def.label} configuration saved securely`,
      provider: data.providers.find((p) => p.key === def.key) ?? null,
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to save provider config' },
      { status: 400 }
    )
  }
}
