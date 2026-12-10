import { NextResponse, type NextRequest } from 'next/server'
import { handleVideoProviderWebhook } from '@/lib/video-handlers'

export const dynamic = 'force-dynamic'

/** `POST /api/v1/webhooks/video/[provider]` - receive room/participant events from Jitsi, 100ms, ZEGOCLOUD, or Agora. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params
  const p = provider.toLowerCase()
  if (p !== 'jitsi' && p !== '100ms' && p !== 'zegocloud' && p !== 'agora') {
    return NextResponse.json({ success: false, message: 'Unsupported video webhook provider' }, { status: 400 })
  }
  const rawBody = await request.text()
  return handleVideoProviderWebhook(p, rawBody, request.headers)
}
