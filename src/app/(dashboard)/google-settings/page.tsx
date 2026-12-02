import type { Metadata } from 'next'
import { CloudCog, ExternalLink, Sparkles } from 'lucide-react'
import { getSession, getCurrentUser } from '@/lib/dal'
import { isSuperAdmin } from '@/lib/permissions'
import {
  getGoogleStatus,
  getPublicGoogleConfig,
  verifyGoogleConnection,
} from '@/lib/google-docs'
import GoogleSettingsClient, { type Notice, type Status } from '@/components/google-settings-client'
import { requestOrigin } from '@/lib/google-oauth-state'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Google Settings',
  description: 'Google Docs OAuth client and account connection',
}

function toStatus(status: Awaited<ReturnType<typeof getGoogleStatus>>): Status {
  return {
    configured: status.configured,
    connected: status.connected,
    hasRefreshToken: status.hasRefreshToken,
    tokenExpired: status.tokenExpired,
    scopes: status.scopes ?? [],
    problems: status.problems ?? [],
  }
}

export default async function GoogleSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const session = await getSession()
  if (!session) return null

  const user = await getCurrentUser()
  const superAdmin =
    isSuperAdmin(session.adminLevel) ||
    user?.UserName === 'lords' ||
    user?.UserName === 'lordsYou' ||
    user?.UserName === 'lords@kol'

  const origin = await requestOrigin()
  const sp = await searchParams
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

  // the OAuth callback returns here with ?google=...&message=...
  const googleResult = first(sp.google)
  const initialNotice: Notice = googleResult
    ? {
        kind: googleResult === 'connected' ? 'ok' : 'error',
        text:
          first(sp.message) ??
          (googleResult === 'connected'
            ? 'Google account connected'
            : 'Google connection failed'),
      }
    : null

  let config: Awaited<ReturnType<typeof getPublicGoogleConfig>> | null = null
  let status: Status | null = null
  let authError: string | null = null
  let problems: string[] = []

  if (superAdmin) {
    const [loadedConfig, loadedStatus, verification] = await Promise.all([
      getPublicGoogleConfig(),
      getGoogleStatus(),
      verifyGoogleConnection(),
    ])
    config = loadedConfig
    status = toStatus(loadedStatus)
    problems = status.problems
    if (!verification.ok) problems = [...problems, verification.message]
  } else {
    authError =
      'This screen holds the shared Google OAuth client, so it is limited to super admins. Ask a super admin to change these settings.'
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3.5 px-4 py-4">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl bg-[#070a16] px-4 py-4 text-white shadow-lg shadow-sky-950/30 sm:px-5">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="orb right-[4%] top-[-120%] h-[13rem] w-[13rem] bg-sky-600/35" />
          <div className="orb bottom-[-130%] left-[42%] h-[11rem] w-[11rem] bg-emerald-500/25" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/70 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 via-blue-500 to-emerald-400 text-white shadow-md shadow-sky-500/40">
              <CloudCog className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                Google{' '}
                <span className="bg-gradient-to-r from-sky-300 via-cyan-300 to-emerald-300 bg-clip-text text-transparent">
                  Settings
                </span>
              </h1>
              <p className="flex items-center gap-1.5 truncate text-[10.5px] font-semibold text-sky-100/70">
                <Sparkles className="h-3 w-3 shrink-0" />
                Google Docs OAuth client &amp; account connection
              </p>
            </div>
          </div>

          <a
            href="https://console.cloud.google.com/apis/credentials"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-[11px] font-black text-white backdrop-blur transition hover:border-white/30 hover:bg-white/20"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Google Cloud console
          </a>
        </div>
      </div>

      <GoogleSettingsClient
        initialConfig={config}
        initialStatus={status ? { ...status, problems } : null}
        expectedRedirectUri={`${origin}/api/auth/google/callback`}
        isSuperAdmin={superAdmin}
        initialNotice={initialNotice}
        authError={authError}
      />
    </div>
  )
}
