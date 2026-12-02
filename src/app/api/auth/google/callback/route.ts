import { NextResponse, type NextRequest } from 'next/server'
import { getGoogleConfig, exchangeCodeForTokens, getGoogleStatus } from '@/lib/google-docs'
import { currentUserId, effectiveRedirectUri, readOAuthState } from '@/lib/google-oauth-state'

export const dynamic = 'force-dynamic'

/** Google's OAuth redirect target. Exchanges the code, stores tokens, then returns to the app. */
export async function GET(request: NextRequest) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const oauthError = url.searchParams.get('error')

  const appUrl = (process.env.APP_URL ?? `${url.protocol}//${url.host}`).replace(/\/$/, '')
  // only the signed, local path from state is ever used
  let returnTo = '/TestMaster'
  const redirect = (extra?: Record<string, string>) => {
    const qs = new URLSearchParams(extra)
    return NextResponse.redirect(`${appUrl}${returnTo}?${qs.toString()}`)
  }

  if (oauthError) {
    return redirect({ google: 'denied', message: `Google authorization was declined (${oauthError})` })
  }

  // the session must still be present, and the state must match it
  const sessionUserId = await currentUserId()
  const verified = readOAuthState(state)
  if (!sessionUserId || !verified || verified.userId !== sessionUserId) {
    return redirect({ google: 'error', message: 'Google sign-in could not be verified. Please try again.' })
  }
  if (verified.returnTo) returnTo = verified.returnTo

  if (!code) {
    return redirect({ google: 'error', message: 'Google did not return an authorization code' })
  }

  const config = await getGoogleConfig()
  const redirectUri = await effectiveRedirectUri(config.redirectUri)

  try {
    await exchangeCodeForTokens({ ...config, redirectUri }, code)
    const status = await getGoogleStatus()
    return redirect({ google: status.hasRefreshToken ? 'connected' : 'error', message: status.hasRefreshToken ? 'Google account connected' : 'Google did not return a refresh token' })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Google token exchange failed'
    return redirect({ google: 'error', message })
  }
}
