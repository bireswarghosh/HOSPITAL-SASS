'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, Link2, Lock, Plug, Unplug } from 'lucide-react'
import type { SaasWhatsAppPublic, PlatformConnectionMethod } from '@/lib/saas-whatsapp'
import type { WhatsAppSettingsView } from '@/lib/whatsapp-settings'

/**
 * Hospital WhatsApp connect card.
 *
 * Sits above the settings tabs and mirrors wapi-crm's `ConnectWABA`: status
 * first, then the platform-allowed ways to connect. Manual keys stay in the
 * existing Connection Credentials form below; this card adds Meta Embedded
 * Signup (one-click login with the super-admin's shared configuration id)
 * and disconnect. The Meta App secret never reaches the browser — the
 * short-lived `code` from the FB popup is exchanged server-side
 * (`POST /api/whatsapp-settings/embedded`) against the platform config.
 */

type Props = {
  platform: SaasWhatsAppPublic
  settings: WhatsAppSettingsView
  canEdit: boolean
  onChanged: (view: WhatsAppSettingsView) => void
}

type FbLoginResponse = { authResponse?: { code?: string } }

type FbSdk = {
  init: (opts: Record<string, unknown>) => void
  login: (
    cb: (res: FbLoginResponse) => void,
    opts: Record<string, unknown>
  ) => void
}

declare global {
  interface Window {
    FB?: FbSdk
    __waFbReady?: boolean
  }
}

function loadFbSdk(appId: string): Promise<FbSdk> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'))
  if (window.FB && window.__waFbReady) return Promise.resolve(window.FB)
  return new Promise((resolve, reject) => {
    const done = () => {
      try {
        // The JS SDK version tracks behind Graph API versions, so it is
        // pinned to a known-good release; server-side Graph calls use the
        // platform's configured API version instead.
        window.FB?.init({ appId, cookie: true, xfbml: false, version: 'v21.0' })
        window.__waFbReady = true
        if (window.FB) resolve(window.FB)
        else reject(new Error('Facebook SDK failed to initialise.'))
      } catch (e) {
        reject(e instanceof Error ? e : new Error('Facebook SDK failed to initialise.'))
      }
    }
    const existing = document.getElementById('wa-facebook-jssdk')
    if (existing) {
      if (window.FB) {
        done()
      } else {
        existing.addEventListener('load', done, { once: true })
      }
      return
    }
    const script = document.createElement('script')
    script.id = 'wa-facebook-jssdk'
    script.src = 'https://connect.facebook.net/en_US/sdk.js'
    script.async = true
    script.defer = true
    script.onload = done
    script.onerror = () => reject(new Error('Could not load the Facebook SDK. Check the connection and retry.'))
    document.head.appendChild(script)
  })
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string }
    if (body?.message) return body.message
  } catch {
    /* fall through to the status text */
  }
  return res.statusText || fallback
}

const METHOD_LABEL: Record<PlatformConnectionMethod, string> = {
  manual: 'Manual Cloud API',
  embedded: 'Embedded Signup',
  qr_legacy: 'QR Gateway (legacy)',
}

export default function WhatsAppConnectCard({ platform, settings, canEdit, onChanged }: Props) {
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState('')
  const authCode = useRef<string | null>(null)

  const showEmbedded =
    platform.embeddedSignupEnabled && platform.enabledMethods.includes('embedded')
  const showManual = platform.enabledMethods.includes('manual')
  const showLegacy = platform.enabledMethods.includes('qr_legacy')

  const metaConnected = Boolean(
    settings.wabaPhoneNumberId && settings.wabaAccessToken.configured
  )
  const connectedNumber =
    settings.wabaRegisteredPhoneNumber || settings.wabaPhoneNumberId || null

  const finishEmbedded = useCallback(
    async (code: string, signupData: { waba_id?: string; phone_number_id?: string; business_id?: string }) => {
      setBusy(true)
      setLocalError('')
      try {
        const res = await fetch('/api/whatsapp-settings/embedded', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, signupData }),
        })
        if (!res.ok) throw new Error(await readError(res, 'Meta connect failed.'))
        const body = (await res.json()) as { data?: WhatsAppSettingsView }
        if (body.data) onChanged(body.data)
      } catch (e) {
        setLocalError(e instanceof Error ? e.message : 'Meta connect failed.')
      } finally {
        setBusy(false)
        authCode.current = null
      }
    },
    [onChanged]
  )

  // Collects the signup payload Meta posts back when the popup finishes.
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (!event.origin.includes('facebook')) return
      try {
        const payload =
          typeof event.data === 'string' ? JSON.parse(event.data) : event.data
        if (
          payload?.type === 'WA_EMBEDDED_SIGNUP' &&
          (payload?.event === 'FINISH' ||
            payload?.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING')
        ) {
          const code = authCode.current
          if (code) void finishEmbedded(code, payload?.data ?? {})
          else setLocalError('Meta login finished but no auth code was captured. Retry the connect step.')
        }
      } catch {
        /* non-JSON postMessage traffic is not ours */
      }
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [finishEmbedded])

  async function startEmbedded() {
    setBusy(true)
    setLocalError('')
    try {
      const fb = await loadFbSdk(platform.metaAppId)
      fb.login(
        (res) => {
          if (res?.authResponse?.code) {
            authCode.current = res.authResponse.code
          } else {
            setBusy(false)
            setLocalError('Meta login was cancelled or did not return a code.')
          }
        },
        {
          config_id: platform.metaConfigurationId,
          response_type: 'code',
          override_default_response_type: true,
          extras: {
            setup: {},
            sessionInfoVersion: 3,
            featureType: 'whatsapp_business_app_onboarding',
          },
        }
      )
    } catch (e) {
      setBusy(false)
      setLocalError(e instanceof Error ? e.message : 'Could not start Meta login.')
    }
  }

  async function disconnect() {
    setBusy(true)
    setLocalError('')
    try {
      const res = await fetch('/api/whatsapp-settings/disconnect', { method: 'POST' })
      if (!res.ok) throw new Error(await readError(res, 'Disconnect failed.'))
      const body = (await res.json()) as { data?: WhatsAppSettingsView }
      if (body.data) onChanged(body.data)
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : 'Disconnect failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow">
            <Plug className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-black text-slate-900">WhatsApp Connection</h2>
            <p className="mt-0.5 text-[12px] leading-relaxed text-slate-500">
              {platform.isActive
                ? `Allowed on this platform: ${platform.enabledMethods.map((m) => METHOD_LABEL[m]).join(' · ') || 'none'}`
                : 'WhatsApp is paused on the platform. Reconnect is disabled until the super-admin resumes it.'}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-black uppercase tracking-wider ${
            metaConnected
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-slate-200 bg-slate-50 text-slate-500'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {metaConnected ? `Connected${connectedNumber ? ` · ${connectedNumber}` : ''}` : 'Not connected'}
        </span>
      </div>

      {localError ? (
        <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-800">
          {localError}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {showEmbedded && !metaConnected && platform.isActive ? (
          <button
            type="button"
            onClick={startEmbedded}
            disabled={busy || !canEdit}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1877F2] px-4 py-2.5 text-sm font-bold text-white shadow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Link2 className="h-4 w-4" />
            {busy ? 'Connecting…' : 'Connect with Meta'}
          </button>
        ) : null}
        {metaConnected && canEdit ? (
          <button
            type="button"
            onClick={disconnect}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:border-rose-200 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Unplug className="h-4 w-4" />
            Disconnect
          </button>
        ) : null}
        {!canEdit ? (
          <p className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-400">
            <Lock className="h-3.5 w-3.5" /> View only — connecting needs the edit grant.
          </p>
        ) : null}
      </div>

      {(showManual || showLegacy) && !metaConnected ? (
        <p className="mt-3 text-[12px] leading-relaxed text-slate-500">
          Prefer keys?
          {showManual ? ' Paste the Meta Cloud API credentials in Connection Credentials below.' : ''}
          {showLegacy ? ' The legacy QR gateway form is in Connection Credentials below.' : ''}
        </p>
      ) : null}
    </section>
  )
}
