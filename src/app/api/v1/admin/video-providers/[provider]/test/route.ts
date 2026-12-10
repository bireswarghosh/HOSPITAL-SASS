import { NextResponse, type NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { providerDefinition } from '@/lib/video-providers'
import { testVideoProvider } from '@/lib/video-provider-test'
import { logVideoEvent, normalizeProviderToInternal } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/v1/admin/video-providers/[provider]/test` - tests credentials &
 * server-side token/room generation for the named provider without starting a
 * billable session.
 */
export async function POST(
  _request: NextRequest,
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

  const result = await testVideoProvider(session.hospitalId, def.key)
  await logVideoEvent({
    hospitalId: session.hospitalId,
    eventType: 'admin.video_provider.tested',
    userId: session.userId,
    role: 'admin',
    provider: provider.toLowerCase(),
    eventData: { ok: result.ok, message: result.message },
  })
  return NextResponse.json({
    success: true,
    ok: result.ok,
    message: result.message,
  })
}
