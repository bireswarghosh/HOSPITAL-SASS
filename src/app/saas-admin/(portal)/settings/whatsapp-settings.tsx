'use client'

import { useEffect, useState } from 'react'
import { KeyRound, MessageCircle, RefreshCw, ShieldCheck } from 'lucide-react'
import {
  buttonClass,
  Card,
  dangerButtonClass,
  EmptyState,
  ghostButtonClass,
  inputClass,
  labelClass,
  PageHeader,
} from '@/components/saas-admin/ui'

/**
 * Platform Settings → WhatsApp SaaS control plane.
 *
 * Super-admin owns the ONE shared Meta App every hospital connects through
 * (app id + secret + Embedded Signup configuration id + API version), plus
 * the connection-method allow-list hospitals may use (Manual Cloud API,
 * Embedded Signup, legacy QR gateway). Secrets are write-only: the API only
 * serves `hasX` flags and masked tails, a typed value replaces the stored
 * one, and Clear wipes it. A fleet summary (hospitals per connection type)
 * sits on top; per-hospital tokens are never shown here.
 */

type Fleet = {
  totalHospitals: number
  configured: number
  byType: { connectionType: string; count: number }[]
}

type Config = {
  metaAppId: string
  hasAppSecret: boolean
  appSecretMask: string
  metaConfigurationId: string
  whatsappApiVersion: string
  hasWebhookVerifyToken: boolean
  allowManual: boolean
  allowEmbedded: boolean
  allowQrLegacy: boolean
  isActive: boolean
  updatedAt: string | null
  enabledMethods: string[]
  fleet: Fleet
}

type Form = {
  metaAppId: string
  appSecret: string
  metaConfigurationId: string
  whatsappApiVersion: string
  webhookVerifyToken: string
  allowManual: boolean
  allowEmbedded: boolean
  allowQrLegacy: boolean
  isActive: boolean
}

const EMPTY_FLEET: Fleet = { totalHospitals: 0, configured: 0, byType: [] }

async function fetchConfig(): Promise<Config> {
  const res = await fetch('/api/saas-admin/settings/whatsapp', { cache: 'no-store' })
  const json = await res.json()
  if (!res.ok || !json.success) throw new Error(json.message ?? 'WhatsApp config load failed')
  return json.data as Config
}

function MethodToggle({
  label,
  blurb,
  checked,
  onChange,
  disabled,
}: {
  label: string
  blurb: string
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 transition hover:border-indigo-200">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={(e) => {
          e.preventDefault()
          onChange(!checked)
        }}
        className={`mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition-colors ${
          checked ? 'justify-end bg-indigo-600' : 'justify-start bg-slate-300'
        }`}
      >
        <span className="h-4 w-4 rounded-full bg-white shadow" />
      </button>
      <span className="min-w-0">
        <span className="block text-xs font-bold text-slate-800">{label}</span>
        <span className="block text-[10px] leading-snug text-slate-500">{blurb}</span>
      </span>
    </label>
  )
}

export default function WhatsappPlatformSettings() {
  const [config, setConfig] = useState<Config | null>(null)
  const [form, setForm] = useState<Form>({
    metaAppId: '',
    appSecret: '',
    metaConfigurationId: '',
    whatsappApiVersion: 'v25.0',
    webhookVerifyToken: '',
    allowManual: true,
    allowEmbedded: true,
    allowQrLegacy: true,
    isActive: true,
  })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  async function load() {
    setLoadError(null)
    try {
      const data = await fetchConfig()
      setConfig(data)
      setForm({
        metaAppId: data.metaAppId,
        appSecret: '',
        metaConfigurationId: data.metaConfigurationId,
        whatsappApiVersion: data.whatsappApiVersion,
        webhookVerifyToken: '',
        allowManual: data.allowManual,
        allowEmbedded: data.allowEmbedded,
        allowQrLegacy: data.allowQrLegacy,
        isActive: data.isActive,
      })
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Load failed')
    }
  }

  useEffect(() => {
    load()
  }, [])

  function set<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function save(clears: { appSecret?: boolean; webhook?: boolean } = {}) {
    setBusy(true)
    setMsg(null)
    try {
      const res = await fetch('/api/saas-admin/settings/whatsapp', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          metaAppId: form.metaAppId.trim(),
          ...(form.appSecret.trim() ? { appSecret: form.appSecret.trim() } : {}),
          ...(clears.appSecret ? { clearAppSecret: true } : {}),
          metaConfigurationId: form.metaConfigurationId.trim(),
          whatsappApiVersion: form.whatsappApiVersion.trim(),
          ...(form.webhookVerifyToken.trim() ? { webhookVerifyToken: form.webhookVerifyToken.trim() } : {}),
          ...(clears.webhook ? { clearWebhookVerifyToken: true } : {}),
          allowManual: form.allowManual,
          allowEmbedded: form.allowEmbedded,
          allowQrLegacy: form.allowQrLegacy,
          isActive: form.isActive,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message ?? 'Save failed')
      const data = json.data as Config
      setConfig({ ...data, fleet: config?.fleet ?? EMPTY_FLEET })
      setForm((f) => ({ ...f, appSecret: '', webhookVerifyToken: '' }))
      setMsg({ ok: true, text: 'Platform WhatsApp config saved.' })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Save failed' })
    } finally {
      setBusy(false)
    }
  }

  if (loadError) {
    return <EmptyState message={`WhatsApp SaaS config unavailable — ${loadError}`} />
  }

  if (!config) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Loading platform WhatsApp config…
        </p>
      </div>
    )
  }

  const fleet = config.fleet ?? EMPTY_FLEET

  return (
    <div className="space-y-4">
      <PageHeader
        title="WhatsApp SaaS"
        subtitle="One shared Meta App for every hospital — hospitals only connect, they never see these keys."
        icon={<MessageCircle className="h-5 w-5" />}
        gradient="linear-gradient(135deg,#16a34a,#06b6d4)"
        actions={
          <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${form.isActive ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-slate-300 bg-slate-100 text-slate-500'}`}>
            {form.isActive ? 'Platform active' : 'Platform paused'}
          </span>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card title="Hospitals">
          <p className="text-2xl font-black text-slate-900">{fleet.totalHospitals}</p>
          <p className="text-[10px] font-semibold text-slate-500">tenants on the platform</p>
        </Card>
        <Card title="WhatsApp configured">
          <p className="text-2xl font-black text-slate-900">{fleet.configured}</p>
          <p className="text-[10px] font-semibold text-slate-500">hospitals with a connection row</p>
        </Card>
        <Card title="By connection type">
          <div className="space-y-1">
            {fleet.byType.length === 0 ? (
              <p className="text-[11px] font-semibold text-slate-400">No connections yet.</p>
            ) : (
              fleet.byType.map((t) => (
                <p key={t.connectionType} className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>{t.connectionType}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px]">{t.count}</span>
                </p>
              ))
            )}
          </div>
        </Card>
      </div>

      {msg ? (
        <p className={`rounded-xl border px-3 py-2 text-[11px] font-bold ${msg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-700'}`}>
          {msg.text}
        </p>
      ) : null}

      <Card title="Shared Meta App" icon={<KeyRound className="h-4 w-4" />}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="wa-meta-app-id">Meta App ID</label>
            <input
              id="wa-meta-app-id"
              className={inputClass}
              value={form.metaAppId}
              onChange={(e) => set('metaAppId', e.target.value)}
              placeholder="e.g. 1234567890123456"
              autoComplete="off"
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="wa-meta-config">Embedded Signup Configuration ID</label>
            <input
              id="wa-meta-config"
              className={inputClass}
              value={form.metaConfigurationId}
              onChange={(e) => set('metaConfigurationId', e.target.value)}
              placeholder="Meta Embedded Signup configuration id"
              autoComplete="off"
            />
            <p className="mt-1 text-[10px] text-slate-500">Hospitals use this id in the FB login flow — they never see the secret below.</p>
          </div>
          <div>
            <label className={labelClass} htmlFor="wa-app-secret">
              App Secret {config.hasAppSecret ? <span className="normal-case text-emerald-600">· set ({config.appSecretMask})</span> : <span className="normal-case text-slate-400">· not set</span>}
            </label>
            <input
              id="wa-app-secret"
              type="password"
              className={inputClass}
              value={form.appSecret}
              onChange={(e) => set('appSecret', e.target.value)}
              placeholder={config.hasAppSecret ? 'Leave blank to keep · type to replace' : 'Paste the Meta app secret'}
              autoComplete="new-password"
            />
            {config.hasAppSecret ? (
              <button type="button" className={`${dangerButtonClass} mt-2`} disabled={busy} onClick={() => save({ appSecret: true })}>
                Clear app secret
              </button>
            ) : null}
          </div>
          <div>
            <label className={labelClass} htmlFor="wa-api-version">Graph API version</label>
            <input
              id="wa-api-version"
              className={inputClass}
              value={form.whatsappApiVersion}
              onChange={(e) => set('whatsappApiVersion', e.target.value)}
              placeholder="v25.0"
              autoComplete="off"
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="wa-webhook-token">
              Webhook verify token {config.hasWebhookVerifyToken ? <span className="normal-case text-emerald-600">· set</span> : <span className="normal-case text-slate-400">· not set</span>}
            </label>
            <input
              id="wa-webhook-token"
              type="password"
              className={inputClass}
              value={form.webhookVerifyToken}
              onChange={(e) => set('webhookVerifyToken', e.target.value)}
              placeholder={config.hasWebhookVerifyToken ? 'Leave blank to keep · type to replace' : 'Token Meta sends on webhook verification'}
              autoComplete="new-password"
            />
            {config.hasWebhookVerifyToken ? (
              <button type="button" className={`${dangerButtonClass} mt-2`} disabled={busy} onClick={() => save({ webhook: true })}>
                Clear webhook token
              </button>
            ) : null}
          </div>
        </div>
      </Card>

      <Card title="Hospital connection methods" icon={<ShieldCheck className="h-4 w-4" />}>
        <p className="text-[11px] text-slate-500">Hospitals only see the enabled tabs on their connect page. At least one should stay on.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <MethodToggle label="Manual Cloud API" blurb="Hospitals paste phone / WABA ids + access token." checked={form.allowManual} onChange={(v) => set('allowManual', v)} disabled={busy} />
          <MethodToggle label="Embedded Signup" blurb="One-click Meta login with the shared configuration id." checked={form.allowEmbedded} onChange={(v) => set('allowEmbedded', v)} disabled={busy} />
          <MethodToggle label="QR Gateway (legacy)" blurb="Existing Appstrice gateway connection." checked={form.allowQrLegacy} onChange={(v) => set('allowQrLegacy', v)} disabled={busy} />
        </div>
        <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
          <button
            type="button"
            role="switch"
            aria-checked={form.isActive}
            disabled={busy}
            onClick={(e) => {
              e.preventDefault()
              set('isActive', !form.isActive)
            }}
            className={`mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition-colors ${form.isActive ? 'justify-end bg-emerald-600' : 'justify-start bg-slate-300'}`}
          >
            <span className="h-4 w-4 rounded-full bg-white shadow" />
          </button>
          <span className="min-w-0">
            <span className="block text-xs font-bold text-slate-800">Platform WhatsApp active</span>
            <span className="block text-[10px] leading-snug text-slate-500">Paused hides all hospital connect options and blocks Embedded Signup.</span>
          </span>
        </label>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={buttonClass} disabled={busy} onClick={() => save()}>
          {busy ? 'Saving…' : 'Save platform config'}
        </button>
        <button type="button" className={ghostButtonClass} disabled={busy} onClick={load}>
          <RefreshCw className="h-3.5 w-3.5" /> Reload
        </button>
      </div>
    </div>
  )
}
