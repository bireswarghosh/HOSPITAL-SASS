import { NextResponse, type NextRequest } from 'next/server'
import { getGoogleConfig, getGoogleStatus, buildAuthUrl, editorUrlFor } from '@/lib/google-docs'
import { currentUserId, effectiveRedirectUri, signOAuthState } from '@/lib/google-oauth-state'

export const dynamic = 'force-dynamic'

/** Reports whether Google Docs is usable, so the UI can explain what is missing. */
export async function GET() {
  const userId = await currentUserId()
  if (!userId) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const status = await getGoogleStatus()
  return NextResponse.json({ success: true, ...status })
}

/** Starts the OAuth consent flow for the signed-in user. */
export async function POST(request: NextRequest) {
  const userId = await currentUserId()
  if (!userId) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const config = await getGoogleConfig()
  if (!config.clientId || !config.clientSecret) {
    return NextResponse.json(
      { success: false, message: 'Google OAuth client is not configured on this server' },
      { status: 400 }
    )
  }

  // where to land afterwards; the state is signed, and only local paths survive
  const body = await request.json().catch(() => ({}) as { returnTo?: unknown })
  const returnTo = typeof body?.returnTo === 'string' ? body.returnTo : undefined

  const redirectUri = await effectiveRedirectUri(config.redirectUri)
  const withRedirect: typeof config = { ...config, redirectUri }
  const url = buildAuthUrl(withRedirect, signOAuthState(userId, returnTo))

  return NextResponse.json({
    success: true,
    url,
    redirectUri,
    editorBase: editorUrlFor(''),
  })
}
