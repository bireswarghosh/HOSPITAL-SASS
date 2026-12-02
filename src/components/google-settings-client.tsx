'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  Info,
  KeyRound,
  Link2,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Unlink,
} from 'lucide-react'

type Config = {
  clientId: string
  hasClientSecret: boolean
  redirectUri: string
  driveFolderId: string
}

export type Status = {
  configured: boolean
  connected: boolean
  hasRefreshToken: boolean
  tokenExpired: boolean
  scopes: string[]
  problems: string[]
}

export type Notice = { kind: 'ok' | 'error'; text: string } | null

type Props = {
  initialConfig: Config | null
  initialStatus: Status | null
  expectedRedirectUri: string
  isSuperAdmin: boolean
  authError: string | null
  /** OAuth result rendered by the server from the callback query string. */
  initialNotice?: Notice
}

const FIELD =
  'w-full rounded-xl border border-slate-200 bg-white py-2.5 text-[13px] text-slate-800 shadow-sm transition placeholder:text-slate-400 hover:border-slate-300 focus:border-sky-400 focus:ring-4 focus:ring-sky-100 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500'
const LABEL = 'mb-1.5 flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-500 uppercase'
const CARD = 'rounded-2xl border border-slate-200 bg-white shadow-sm'

function StatusPill({ connected, configured }: { connected: boolean; configured: boolean }) {
  const tone = connected
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
    : configured
      ? 'border-amber-200 bg-amber-50 text-amber-700'
      : 'border-slate-200 bg-slate-50 text-slate-600'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black tracking-wider ${tone}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          connected ? 'animate-pulse bg-emerald-500' : configured ? 'bg-amber-500' : 'bg-slate-400'
        }`}
      />
      {connected ? 'CONNECTED' : configured ? 'CLIENT SET' : 'NOT CONFIGURED'}
    </span>
  )
}

function StatTile({
  label,
  value,
  tone = 'slate',
  icon: Icon,
}: {
  label: string
  value: string
  tone?: 'slate' | 'emerald' | 'amber' | 'sky'
  icon: React.ElementType
}) {
  const tones = {
    slate: 'bg-slate-100 text-slate-500',
    emerald: 'bg-emerald-100 text-emerald-600',
    amber: 'bg-amber-100 text-amber-600',
    sky: 'bg-sky-100 text-sky-600',
  } as const
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3 shadow-sm">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tones[tone]}`}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[10px] font-bold tracking-wide text-slate-400 uppercase">{label}</p>
        <p className="truncate text-[13px] font-bold text-slate-800">{value}</p>
      </div>
    </div>
  )
}

export default function GoogleSettingsClient({
  initialConfig,
  initialStatus,
  expectedRedirectUri,
  isSuperAdmin,
  authError,
  initialNotice = null,
}: Props) {
  const [config, setConfig] = useState<Config | null>(initialConfig)
  const [clientId, setClientId] = useState(initialConfig?.clientId ?? '')
  const [clientSecret, setClientSecret] = useState('')
  const [redirectUri, setRedirectUri] = useState(initialConfig?.redirectUri ?? '')
  const [driveFolderId, setDriveFolderId] = useState(initialConfig?.driveFolderId ?? '')
  const [showSecret, setShowSecret] = useState(false)
  const [copied, setCopied] = useState(false)

  const [status, setStatus] = useState<Status | null>(initialStatus)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [test, setTest] = useState<{ ok: boolean; message: string; accountEmail: string | null } | null>(null)
  const [msg, setMsg] = useState<Notice>(initialNotice)

  // the OAuth query string is only needed once; drop it from the address bar
  useEffect(() => {
    if (!window.location.search.includes('google=')) return
    const params = new URLSearchParams(window.location.search)
    params.delete('google')
    params.delete('message')
    const qs = params.toString()
    window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''))
  }, [])

  const reload = useCallback(async () => {
    const res = await fetch('/api/auth/google/config', { cache: 'no-store' }).catch(() => null)
    if (!res || !res.ok) return
    const d = await res.json().catch(() => ({}))
    if (!d?.config) return
    setConfig(d.config)
    setClientId(d.config.clientId ?? '')
    setRedirectUri(d.config.redirectUri ?? '')
    setDriveFolderId(d.config.driveFolderId ?? '')
    if (d.status) setStatus(d.status)
  }, [])

  const save = useCallback(async () => {
    setSaving(true)
    setMsg(null)
    try {
      const res = await fetch('/api/auth/google/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId,
          // blank means "keep the stored secret"
          clientSecret,
          redirectUri,
          driveFolderId,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body?.message || `Save failed (${res.status})`)
      setClientSecret('')
      setMsg({ kind: 'ok', text: 'Google settings saved' })
      setTest(null)
      await reload()
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'Save failed' })
    } finally {
      setSaving(false)
    }
  }, [clientId, clientSecret, redirectUri, driveFolderId, reload])

  const runTest = useCallback(async () => {
    setTesting(true)
    setTest(null)
    setMsg(null)
    try {
      const res = await fetch('/api/auth/google/config', { method: 'POST' })
      const body = await res.json().catch(() => ({}))
      setTest({
        ok: Boolean(body?.ok),
        message: String(body?.message ?? 'No response from Google'),
        accountEmail: body?.accountEmail ?? null,
      })
    } catch (e) {
      setTest({ ok: false, message: e instanceof Error ? e.message : 'Test failed', accountEmail: null })
    } finally {
      setTesting(false)
    }
  }, [])

  const connect = useCallback(async () => {
    setConnecting(true)
    setMsg(null)
    try {
      const res = await fetch('/api/auth/google/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // come back here after the consent screen instead of the test list
        body: JSON.stringify({ returnTo: '/google-settings' }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body?.message || 'Could not start Google sign-in')
      if (body?.url) window.location.href = body.url
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'Could not start Google sign-in' })
      setConnecting(false)
    }
  }, [])

  const disconnect = useCallback(async () => {
    setConnecting(true)
    setMsg(null)
    try {
      const res = await fetch('/api/auth/google/disconnect', { method: 'POST' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body?.message || 'Disconnect failed')
      setMsg({ kind: 'ok', text: 'Google account disconnected' })
      setTest(null)
      await reload()
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'Disconnect failed' })
    } finally {
      setConnecting(false)
    }
  }, [reload])

  const copyRedirect = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(expectedRedirectUri)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // clipboard blocked - the URI is still visible to copy by hand
    }
  }, [expectedRedirectUri])

  const connected = Boolean(status?.connected)
  const redirectMismatch = redirectUri && expectedRedirectUri && redirectUri !== expectedRedirectUri

  if (authError) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-5 shadow-sm">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-[13px] font-black text-amber-900">Super admin access required</h2>
          <p className="mt-1 text-xs leading-relaxed text-amber-800">{authError}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3.5">
      {msg && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs font-semibold shadow-sm ${
            msg.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {msg.kind === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* ── Connection status ─────────────────────────────────────────── */}
      <section className={`relative overflow-hidden ${CARD}`}>
        <div
          aria-hidden
          className={`absolute inset-x-0 top-0 h-1 ${
            connected
              ? 'bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400'
              : status?.configured
                ? 'bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400'
                : 'bg-gradient-to-r from-slate-300 via-slate-200 to-slate-300'
          }`}
        />

        <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-md ${
                connected
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-500 shadow-emerald-500/30'
                  : 'bg-gradient-to-br from-slate-500 to-slate-700 shadow-slate-500/30'
              }`}
            >
              {connected ? <Cloud className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-black tracking-tight text-slate-900">Google Docs</h2>
                <StatusPill connected={connected} configured={Boolean(status?.configured)} />
                {status?.tokenExpired && connected && (
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-black tracking-wider text-amber-700">
                    TOKEN EXPIRED
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {connected
                  ? 'Report templates open in the Google Docs editor through the connected account.'
                  : 'A Google account must be authorised before templates can be created or opened.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={runTest}
              disabled={testing || !status?.hasRefreshToken}
              title={status?.hasRefreshToken ? 'Verify the credentials with Google' : 'Connect a Google account first'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow disabled:translate-y-0 disabled:opacity-50"
            >
              {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Test connection
            </button>

            {connected ? (
              <button
                type="button"
                onClick={disconnect}
                disabled={connecting}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 hover:shadow disabled:translate-y-0 disabled:opacity-50"
              >
                {connecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Unlink className="h-3.5 w-3.5" />}
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                onClick={connect}
                disabled={connecting || !status?.configured}
                title={status?.configured ? 'Authorise a Google account' : 'Save the OAuth client details first'}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 px-3.5 py-2 text-xs font-black text-white shadow-md shadow-blue-500/25 transition hover:-translate-y-0.5 hover:shadow-lg disabled:translate-y-0 disabled:opacity-50"
              >
                {connecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                Connect Google
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 bg-slate-50/70 p-4 sm:p-5 lg:grid-cols-4">
          <StatTile
            label="OAuth client"
            value={status?.configured ? 'Configured' : 'Not set'}
            tone={status?.configured ? 'sky' : 'slate'}
            icon={KeyRound}
          />
          <StatTile
            label="Google account"
            value={connected ? 'Connected' : 'Not connected'}
            tone={connected ? 'emerald' : 'slate'}
            icon={connected ? Cloud : CloudOff}
          />
          <StatTile
            label="Refresh token"
            value={status?.hasRefreshToken ? (status.tokenExpired ? 'Expired' : 'Active') : 'None'}
            tone={status?.hasRefreshToken && !status.tokenExpired ? 'emerald' : 'amber'}
            icon={ShieldCheck}
          />
          <StatTile
            label="Drive folder"
            value={config?.driveFolderId ? 'Custom folder' : 'My Drive'}
            tone="slate"
            icon={FolderOpen}
          />
        </div>

        {status?.problems && status.problems.length > 0 && (
          <ul className="space-y-1.5 border-t border-amber-100 bg-amber-50/80 p-4">
            {status.problems.map((p) => (
              <li key={p} className="flex items-start gap-2 text-xs font-medium text-amber-800">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {p}
              </li>
            ))}
          </ul>
        )}

        {test && (
          <div
            className={`flex items-start gap-2.5 border-t p-4 text-xs ${
              test.ok
                ? 'border-emerald-100 bg-emerald-50 text-emerald-800'
                : 'border-rose-100 bg-rose-50 text-rose-700'
            }`}
          >
            {test.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div>
              <p className="font-semibold">{test.message}</p>
              {test.accountEmail && <p className="mt-0.5 font-medium opacity-80">Authorised account: {test.accountEmail}</p>}
            </div>
          </div>
        )}
      </section>

      <div className="grid gap-3.5 lg:grid-cols-[1.6fr_1fr]">
        {/* ── OAuth client form ───────────────────────────────────────── */}
        <section className={`${CARD} overflow-hidden`}>
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="text-[13px] font-black tracking-tight text-slate-900">OAuth client credentials</h2>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Stored in the database, so they can be changed without editing files.
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-black tracking-wider text-slate-500">
              <ShieldCheck className="h-3 w-3" /> SUPER ADMIN
            </span>
          </div>

          <div className="space-y-4 p-4 sm:p-5">
            <div>
              <label className={LABEL} htmlFor="gcid">
                <KeyRound className="h-3.5 w-3.5" /> Client ID
              </label>
              <input
                id="gcid"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                disabled={!isSuperAdmin}
                placeholder="000000000000-xxxxxxxx.apps.googleusercontent.com"
                className={`${FIELD} px-3 font-mono`}
              />
            </div>

            <div>
              <label className={LABEL} htmlFor="gsecret">
                <ShieldCheck className="h-3.5 w-3.5" /> Client secret
              </label>
              <div className="flex gap-2">
                <input
                  id="gsecret"
                  type={showSecret ? 'text' : 'password'}
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  disabled={!isSuperAdmin}
                  placeholder={config?.hasClientSecret ? 'A secret is stored — leave blank to keep it' : 'GOCSPX-…'}
                  className={`${FIELD} px-3 font-mono`}
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((v) => !v)}
                  aria-label={showSecret ? 'Hide secret' : 'Show secret'}
                  className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 text-slate-500 shadow-sm transition hover:border-slate-300 hover:text-slate-700"
                >
                  {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className={LABEL} htmlFor="gredirect">
                <Link2 className="h-3.5 w-3.5" /> Redirect URI
              </label>
              <input
                id="gredirect"
                value={redirectUri}
                onChange={(e) => setRedirectUri(e.target.value)}
                disabled={!isSuperAdmin}
                placeholder={expectedRedirectUri}
                className={`${FIELD} px-3 font-mono`}
              />
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setRedirectUri(expectedRedirectUri)}
                  disabled={!isSuperAdmin}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 transition hover:text-sky-800 hover:underline disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" /> Use this server&apos;s URI
                </button>
                {redirectMismatch && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700">
                    <AlertTriangle className="h-3 w-3" /> Mismatch — Google will refuse sign-in
                  </span>
                )}
              </div>
            </div>

            <div>
              <label className={LABEL} htmlFor="gfolder">
                <FolderOpen className="h-3.5 w-3.5" /> Drive folder ID
                <span className="font-semibold normal-case text-slate-400">(optional)</span>
              </label>
              <input
                id="gfolder"
                value={driveFolderId}
                onChange={(e) => setDriveFolderId(e.target.value)}
                disabled={!isSuperAdmin}
                placeholder="Leave blank to create Docs in the account's My Drive"
                className={`${FIELD} px-3 font-mono`}
              />
              <p className="mt-1.5 text-[11px] text-slate-500">
                New templates are created in this folder. It must be writable by the connected account.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3.5 sm:px-5">
            <button
              type="button"
              onClick={save}
              disabled={saving || !isSuperAdmin}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 px-4 py-2.5 text-xs font-black text-white shadow-md shadow-blue-500/25 transition hover:-translate-y-0.5 hover:shadow-lg disabled:translate-y-0 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? 'Saving…' : 'Save settings'}
            </button>
            {!isSuperAdmin && (
              <span className="text-[11px] font-medium text-slate-500">Read-only — super admin access required.</span>
            )}
          </div>
        </section>

        {/* ── Side column ─────────────────────────────────────────────── */}
        <div className="space-y-3.5">
          {/* redirect URI helper */}
          <section className="overflow-hidden rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 to-blue-50 shadow-sm">
            <div className="flex items-start gap-2.5 p-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-sky-600 shadow-sm">
                <Info className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-[13px] font-black text-sky-950">Register this redirect URI</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-sky-900/80">
                  Google rejects sign-in unless this exact URI is listed under{' '}
                  <span className="font-semibold">APIs &amp; Services → Credentials → your OAuth client</span>.
                </p>
              </div>
            </div>
            <div className="mx-4 mb-4 flex items-center gap-2 rounded-xl border border-sky-200 bg-white p-1 pl-3 shadow-sm">
              <code className="min-w-0 flex-1 overflow-x-auto font-mono text-[11px] whitespace-nowrap text-slate-700">
                {expectedRedirectUri}
              </code>
              <button
                type="button"
                onClick={copyRedirect}
                title="Copy redirect URI"
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-black transition ${
                  copied ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </section>

          {status?.scopes && status.scopes.length > 0 && (
            <section className={`${CARD} p-4`}>
              <h3 className="flex items-center gap-1.5 text-[11px] font-black tracking-wide text-slate-400 uppercase">
                <ShieldCheck className="h-3.5 w-3.5" /> Granted scopes
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {status.scopes.map((s) => (
                  <span
                    key={s}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[10px] font-semibold text-slate-600"
                  >
                    {s.replace('https://www.googleapis.com/auth/', '')}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* troubleshooting */}
          <section className={`${CARD} p-4`}>
            <h3 className="flex items-center gap-1.5 text-[13px] font-black text-slate-900">
              <Sparkles className="h-4 w-4 text-amber-500" /> Test says <span className="font-mono text-[11px]">unauthorized_client</span>?
            </h3>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Google is rejecting the client, not this app. In the Cloud console for project{' '}
              <span className="font-mono font-semibold text-slate-700">
                {clientId.split('-')[0] || 'your project'}
              </span>
              :
            </p>
            <ol className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-slate-600">
              {[
                'Confirm the OAuth client exists and the secret matches — a rotated or deleted secret produces this error.',
                'Enable the Google Drive API for that project.',
                'Add the redirect URI above to Authorized redirect URIs.',
                'Save the corrected secret here, then Test and Connect again.',
              ].map((line, i) => (
                <li key={line} className="flex gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[9px] font-black text-slate-500">
                    {i + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
            <a
              href="https://console.cloud.google.com/apis/credentials"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-black text-blue-700 transition hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open Google Cloud credentials
            </a>
          </section>
        </div>
      </div>
    </div>
  )
}
