'use client'

import { useCallback, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  CloudDownload,
  Copy,
  FileText,
  FlaskConical,
  History,
  Info,
  Loader2,
  Lock,
  MessageCircle,
  Pencil,
  Plane,
  RefreshCw,
  Save,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import {
  CATEGORY_COLORS,
  DEFAULT_WEBHOOK_TOKEN,
  LOG_ROLES,
  LOG_STATUSES,
  emptySettings,
  getPlaceholders,
  normalisePhone,
  placeholdersForCategory,
  placeholderLabel,
  renderLogMessage,
  templatesForConnection,
  type WhatsAppConnectionType,
  type WhatsAppLog,
  type WhatsAppLogPagination,
  type WhatsAppSettingsView,
  type WhatsAppTemplate,
  type WabaPhoneNumber,
} from '@/lib/whatsapp-settings'
import type { SaasWhatsAppPublic } from '@/lib/saas-whatsapp'
import WhatsAppConnectCard from '@/components/whatsapp-connect-card'

/**
 * WhatsApp API Settings.
 *
 * Port of legacy `pages/WhatsAppSettings.jsx` (1,137 lines) as four tabs:
 * connection credentials, message templates, a testing center and the outbound
 * log. Layout, category colours, placeholder chips and the log's
 * dispatch-summary fallback for old rows are all carried over.
 *
 * Four things are deliberately different from legacy, and all four are visible
 * in this file:
 *
 * 1. **The connection type is chosen, not assumed.** Legacy hard-coded
 *    `connection_type: "meta_waba"` in its form state, so merely opening and
 *    saving the page overwrote a working `qr_code` configuration. The selector
 *    here starts on whatever is stored and both credential sets are editable.
 * 2. **Secrets are write-only.** `api_key` and `waba_access_token` come back as
 *    booleans plus a masked tail, so the inputs start empty with a "configured"
 *    badge and a Replace / Clear control. An empty input on save keeps the
 *    stored value.
 * 3. **Sends go through the server.** Nothing here holds a credential, and both
 *    send surfaces call `/api/whatsapp-settings/send`, which is disabled unless
 *    `WHATSAPP_SEND_ENABLED=true`. The banner says so rather than letting a
 *    click fail at the provider.
 * 4. **There is no toast library in this project**, so the legacy `toast.*`
 *    calls are an inline notice, matching Hospital Settings and Speciality.
 */

type TabKey = 'credentials' | 'templates' | 'test' | 'logs'

const TABS: Array<{ key: TabKey; label: string; icon: typeof Settings2 }> = [
  { key: 'credentials', label: 'Connection Credentials', icon: Settings2 },
  { key: 'templates', label: 'Message Templates', icon: FileText },
  { key: 'test', label: 'Testing Center', icon: Plane },
  { key: 'logs', label: 'Message Logs & History', icon: History },
]

type EditableSettings = {
  connectionType: WhatsAppConnectionType
  baseUrl: string
  phoneId: string
  wabaPhoneNumberId: string
  wabaWhatsappBusinessId: string
  wabaAppId: string
  wabaRegisteredPhoneNumber: string
  wabaBusinessId: string
  webhookVerifyToken: string
  adminPhone: string
}

const PAGE_SIZE = 15

function toEditable(view: WhatsAppSettingsView): EditableSettings {
  return {
    connectionType: view.connectionType,
    baseUrl: view.baseUrl,
    phoneId: view.phoneId,
    wabaPhoneNumberId: view.wabaPhoneNumberId,
    wabaWhatsappBusinessId: view.wabaWhatsappBusinessId,
    wabaAppId: view.wabaAppId,
    wabaRegisteredPhoneNumber: view.wabaRegisteredPhoneNumber,
    wabaBusinessId: view.wabaBusinessId,
    webhookVerifyToken: view.webhookVerifyToken,
    adminPhone: view.adminPhone,
  }
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime()) || date.getTime() === 0) return '—'
  return date.toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'medium' })
}

function fieldClass(extra = ''): string {
  return `w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 ${extra}`
}

function labelClass(): string {
  return 'mb-1.5 block text-[11px] font-black uppercase tracking-wider text-slate-500'
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json()
    if (body && typeof body.message === 'string' && body.message) return body.message
  } catch {
    // Non-JSON error body; the fallback is more useful than a parse failure.
  }
  return fallback
}

export default function WhatsAppSettingsClient({
  initialSettings,
  canEdit,
  authError,
  platform,
}: {
  initialSettings: WhatsAppSettingsView
  canEdit: boolean
  authError: string | null
  /** Shared platform config (methods + Embedded Signup ids). Null hides the connect card. */
  platform: SaasWhatsAppPublic | null
}) {
  const [tab, setTab] = useState<TabKey>('credentials')
  const [settings, setSettings] = useState<WhatsAppSettingsView>(initialSettings)
  const [form, setForm] = useState<EditableSettings>(() => toEditable(initialSettings))
  const [newApiKey, setNewApiKey] = useState('')
  const [newWabaToken, setNewWabaToken] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState(authError ?? '')

  const [phoneNumbers, setPhoneNumbers] = useState<WabaPhoneNumber[]>([])
  const [loadingNumbers, setLoadingNumbers] = useState(false)

  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([])
  const [loadingTemplates, setLoadingTemplates] = useState(false)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editingText, setEditingText] = useState('')
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [syncing, setSyncing] = useState(false)

  // Per-template test customizer.
  const [testingKey, setTestingKey] = useState<string | null>(null)
  /**
   * Sender override for a template test. Null means "use the configured
   * sender", which is derived during render rather than synced by an effect:
   * an effect that pushed settings into state would re-render the whole screen
   * every time a save landed, and it could not tell an operator's deliberate
   * override apart from a stale value.
   */
  const [senderOverride, setSenderOverride] = useState<string | null>(null)
  const [testRecipient, setTestRecipient] = useState('917718352050')
  const [testParams, setTestParams] = useState<Record<string, string>>({})
  const [testPdfUrl, setTestPdfUrl] = useState('')
  const [testTemplateBusy, setTestTemplateBusy] = useState(false)
  const [testTemplateResult, setTestTemplateResult] = useState<{ ok: boolean; body: unknown } | null>(null)

  // Testing center.
  const [testMode, setTestMode] = useState<'text' | 'url' | 'upload'>('text')
  const [countryCode, setCountryCode] = useState('91')
  const [testContact, setTestContact] = useState('')
  const [testMessage, setTestMessage] = useState('')
  const [testPdfUrlCentre, setTestPdfUrlCentre] = useState('')
  const [testFile, setTestFile] = useState<File | null>(null)
  const [testBusy, setTestBusy] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; body: unknown } | null>(null)

  // Logs.
  const [logs, setLogs] = useState<WhatsAppLog[]>([])
  const [logPagination, setLogPagination] = useState<WhatsAppLogPagination>({
    currentPage: 1,
    totalPages: 1,
    totalRecords: 0,
    limit: PAGE_SIZE,
  })
  const [logsLoading, setLogsLoading] = useState(false)
  const [logSearch, setLogSearch] = useState('')
  const [logRole, setLogRole] = useState('all')
  const [logStatus, setLogStatus] = useState('all')
  const [selectedLog, setSelectedLog] = useState<WhatsAppLog | null>(null)

  const isMeta = settings.connectionType === 'meta_waba'
  // The default test sender follows the active connection, which is what legacy
  // intended but could not do because it always believed the app was on Meta.
  const defaultSenderId = isMeta ? settings.wabaPhoneNumberId : settings.phoneId
  const testSenderId = senderOverride ?? defaultSenderId
  const configured = isMeta
    ? Boolean(settings.wabaPhoneNumberId && settings.wabaAccessToken.configured)
    : Boolean(settings.phoneId && settings.apiKey.configured)

  const visibleTemplates = useMemo(
    () => templatesForConnection(templates, settings.connectionType),
    [templates, settings.connectionType]
  )

  const loadLogs = useCallback(
    async (page: number, search = logSearch, role = logRole, status = logStatus) => {
      setLogsLoading(true)
      try {
        const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) })
        if (search.trim()) params.set('search', search.trim())
        if (role !== 'all') params.set('role', role)
        if (status !== 'all') params.set('status', status)
        const res = await fetch(`/api/whatsapp-settings/logs?${params.toString()}`)
        if (!res.ok) throw new Error(await readError(res, 'Failed to load the message logs.'))
        const body = await res.json()
        setLogs(body.data ?? [])
        setLogPagination(body.pagination ?? { currentPage: 1, totalPages: 1, totalRecords: 0, limit: PAGE_SIZE })
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setLogsLoading(false)
      }
    },
    [logSearch, logRole, logStatus]
  )

  const loadPhoneNumbers = useCallback(async () => {
    setLoadingNumbers(true)
    try {
      const res = await fetch('/api/whatsapp-settings/phone-numbers')
      if (!res.ok) throw new Error(await readError(res, 'Failed to fetch phone numbers.'))
      const body = await res.json()
      setPhoneNumbers(body.data ?? [])
    } catch (e) {
      setError((e as Error).message)
      setPhoneNumbers([])
    } finally {
      setLoadingNumbers(false)
    }
  }, [])

  const loadTemplates = useCallback(async () => {
    setLoadingTemplates(true)
    try {
      const res = await fetch('/api/whatsapp-settings/templates')
      if (!res.ok) throw new Error(await readError(res, 'Failed to load message templates.'))
      setTemplates((await res.json()).data ?? [])
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoadingTemplates(false)
    }
  }, [])

  /**
   * Tab entry loads its own data rather than watching `tab` in an effect. The
   * effect form fired a render pass on every tab change before the fetch even
   * started, and a sync `setLoadingTemplates(true)` in an effect body is exactly
   * the cascading-render pattern React 19's compiler flags.
   */
  function selectTab(next: TabKey) {
    if (next === tab) return
    setTab(next)
    setError('')
    if (next === 'templates') void loadTemplates()
    if (next === 'logs') void loadLogs(1)
  }

  function setField<K extends keyof EditableSettings>(field: K, value: EditableSettings[K]) {
    setForm((prev) => ({ ...prev, [field]: value }))
    setNotice('')
  }

  /**
   * Applies a fresh settings view from the server (manual save, Embedded
   * Signup connect, disconnect) to both the read state and the edit form.
   */
  function applyView(view: WhatsAppSettingsView) {
    setSettings(view)
    setForm(toEditable(view))
    setNewApiKey('')
    setNewWabaToken('')
  }

  async function handleSaveSettings() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      // Secrets are only sent when typed. An empty string is dropped so the
      // server keeps the stored value; `clear*` is the explicit wipe.
      const payload: Record<string, unknown> = { ...form }
      if (newApiKey.trim()) payload.apiKey = newApiKey.trim()
      if (newWabaToken.trim()) payload.wabaAccessToken = newWabaToken.trim()

      const res = await fetch('/api/whatsapp-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error(await readError(res, 'Failed to save the settings.'))
      const body = await res.json()
      applyView(body.data ?? emptySettings())
      setNotice('Settings saved successfully.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  async function clearSecret(which: 'apiKey' | 'wabaAccessToken') {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/whatsapp-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          which === 'apiKey' ? { clearApiKey: true } : { clearWabaAccessToken: true }
        ),
      })
      if (!res.ok) throw new Error(await readError(res, 'Failed to clear the credential.'))
      const body = await res.json()
      applyView(body.data ?? emptySettings())
      setNotice('Credential cleared. Save the connection to switch away from this mode.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  async function handleSyncTemplates() {
    setSyncing(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/whatsapp-settings/templates/sync', { method: 'POST' })
      if (!res.ok) throw new Error(await readError(res, 'Failed to sync templates from Meta.'))
      const body = await res.json()
      setNotice(body.message || 'Templates synced from Meta.')
      const refreshed = await fetch('/api/whatsapp-settings/templates')
      if (refreshed.ok) setTemplates((await refreshed.json()).data ?? [])
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSyncing(false)
    }
  }

  async function handleSaveTemplate(templateKey: string) {
    if (editingKey !== templateKey) return
    setSavingTemplate(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch(`/api/whatsapp-settings/templates/${encodeURIComponent(templateKey)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageText: editingText }),
      })
      if (!res.ok) throw new Error(await readError(res, 'Failed to save the template.'))
      const body = await res.json()
      setNotice(body.message || 'Template saved.')
      setEditingKey(null)
      setTemplates((prev) =>
        prev.map((t) => (t.templateKey === templateKey ? { ...t, messageText: editingText } : t))
      )
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSavingTemplate(false)
    }
  }

  async function sendMessage(payload: Record<string, unknown>) {
    const res = await fetch('/api/whatsapp-settings/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const body = await res.json().catch(() => null)
    return { ok: res.ok, body }
  }

  async function handleSendTemplateTest(template: WhatsAppTemplate) {
    if (!testRecipient.trim()) {
      setError('Recipient phone number is required.')
      return
    }
    setTestTemplateBusy(true)
    setTestTemplateResult(null)
    setError('')
    try {
      const placeholders = getPlaceholders(template.messageText)
      const result = await sendMessage({
        contactNo: normalisePhone(testRecipient),
        whatsappPhoneNumberId: testSenderId.trim() || undefined,
        messageType: 'template',
        templateName: template.templateKey,
        languageCode: template.language || 'en',
        templateComponents: [
          { type: 'body', parameters: placeholders.map((p) => ({ type: 'text', text: testParams[p] || '' })) },
        ],
        ...(testPdfUrl.trim() ? { mediaUrl: testPdfUrl.trim() } : {}),
      })
      setTestTemplateResult(result)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setTestTemplateBusy(false)
    }
  }

  async function handleSendTest(event: React.FormEvent) {
    event.preventDefault()
    setTestBusy(true)
    setTestResult(null)
    setError('')
    try {
      if (testMode === 'upload' && testFile) {
        setError(
          'Uploading a local PDF to a public host is not supported here. Host the PDF and use the PDF URL mode instead.'
        )
        return
      }
      const contactNo = normalisePhone(`${countryCode}${testContact}`)
      const result = await sendMessage({
        contactNo,
        messageType: testMode === 'text' ? 'text' : 'document',
        message:
          testMessage.trim() || (testMode === 'text' ? 'Hello from Lords Health Care!' : 'Patient Bill PDF'),
        ...(testMode === 'url' ? { mediaUrl: testPdfUrlCentre.trim() } : {}),
      })
      setTestResult(result)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setTestBusy(false)
    }
  }

  function copyToClipboard(text: string, label: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => setNotice(`Copied ${label}.`))
      .catch(() => setError('Could not copy to the clipboard.'))
  }

  return (
    <div className="space-y-5">
      {/* ── Header ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-emerald-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-emerald-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-teal-500/30" style={{ animationDelay: '-3s' }} />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400 shadow-lg shadow-emerald-500/40">
              <MessageCircle className="h-7 w-7 text-white" />
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" /> Outbound messaging
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                WhatsApp API Settings
              </h1>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-300">
                Configure the gateway, manage message templates, and test delivery.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 backdrop-blur">
              {configured ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-amber-300" />
              )}
              <div className="leading-none">
                <p className="text-sm font-black">{configured ? 'Active' : 'Unconfigured'}</p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {isMeta ? 'Meta WABA' : 'QR Gateway'}
                </p>
              </div>
            </div>
            {canEdit ? (
              <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-3.5 py-2.5 backdrop-blur">
                <Pencil className="h-4 w-4 text-emerald-300" />
                <p className="text-xs font-black uppercase tracking-wider text-emerald-200">Can edit</p>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-2xl border border-sky-400/20 bg-sky-400/10 px-3.5 py-2.5 backdrop-blur">
                <Lock className="h-4 w-4 text-sky-300" />
                <p className="text-xs font-black uppercase tracking-wider text-sky-200">View only</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {(!configured || !canEdit) && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-[13px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <p className="leading-relaxed">
            {!canEdit
              ? 'You can view these settings but not change them.'
              : 'This connection has no working credentials yet, so every outbound WhatsApp message in the system is currently failing.'}
          </p>
        </div>
      )}

      {/* ── Platform connect (Embedded Signup / status / disconnect) ── */}
      {platform ? (
        <WhatsAppConnectCard
          platform={platform}
          settings={settings}
          canEdit={canEdit}
          onChanged={(view) => {
            applyView(view)
            setNotice('WhatsApp connection updated.')
            setError('')
          }}
        />
      ) : null}

      {/* ── Tabs ── */}
      <div className="flex flex-wrap gap-2">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => selectTab(key)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
              tab === key
                ? 'bg-slate-900 text-white shadow-lg shadow-slate-900/20'
                : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] font-semibold text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* ── Tab: Credentials ── */}
      {tab === 'credentials' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-3xl border border-slate-200 bg-white shadow-sm">
            <header className="border-b border-slate-100 px-5 py-4">
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                <Settings2 className="h-4 w-4 text-emerald-500" />
                Connection Credentials
              </h2>
            </header>

            <div className="space-y-5 px-5 py-5">
              {/* Connection type */}
              <div>
                <span className={labelClass()}>Connection Type</span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: 'qr_code', label: 'Appstrice QR Gateway', hint: 'X-Api-Key gateway' },
                      { value: 'meta_waba', label: 'Meta WABA Cloud API', hint: 'Bearer access token' },
                    ] as const
                  ).map((option) => {
                    const active = form.connectionType === option.value
                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => setField('connectionType', option.value)}
                        className={`rounded-xl border px-3.5 py-3 text-left transition disabled:opacity-60 ${
                          active
                            ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/20'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <p className={`text-sm font-black ${active ? 'text-emerald-800' : 'text-slate-700'}`}>
                          {option.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{option.hint}</p>
                      </button>
                    )
                  })}
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-slate-500">
                  This is the currently saved mode. Switching it does not clear the other mode&apos;s
                  credentials, so you can switch back without re-entering them.
                </p>
              </div>

              {form.connectionType === 'qr_code' ? (
                <>
                  <div>
                    <label className={labelClass()} htmlFor="base-url">
                      Gateway Base URL
                    </label>
                    <input
                      id="base-url"
                      type="text"
                      disabled={!canEdit}
                      value={form.baseUrl}
                      onChange={(e) => setField('baseUrl', e.target.value)}
                      className={fieldClass('font-mono text-[13px]')}
                      placeholder="https://bapi.appstrice.com"
                    />
                  </div>
                  <div>
                    <label className={labelClass()} htmlFor="qr-phone-id">
                      Phone / Device ID
                    </label>
                    <input
                      id="qr-phone-id"
                      type="text"
                      disabled={!canEdit}
                      value={form.phoneId}
                      onChange={(e) => setField('phoneId', e.target.value)}
                      className={fieldClass('font-mono text-[13px]')}
                      placeholder="6a50d46abd9f8c392f6e11be"
                    />
                  </div>
                  <SecretField
                    id="qr-api-key"
                    label="API Key"
                    state={settings.apiKey}
                    value={newApiKey}
                    canEdit={canEdit}
                    busy={saving}
                    onChange={setNewApiKey}
                    onClear={() => clearSecret('apiKey')}
                  />
                </>
              ) : (
                <>
                  <div>
                    <label className={labelClass()} htmlFor="waba-phone-number-id">
                      Phone Number ID *
                    </label>
                    <input
                      id="waba-phone-number-id"
                      type="text"
                      disabled={!canEdit}
                      value={form.wabaPhoneNumberId}
                      onChange={(e) => setField('wabaPhoneNumberId', e.target.value)}
                      className={fieldClass('font-mono text-[13px]')}
                      placeholder="109283746509182"
                    />
                  </div>
                  <div>
                    <label className={labelClass()} htmlFor="waba-business-id">
                      WhatsApp Business ID *
                    </label>
                    <input
                      id="waba-business-id"
                      type="text"
                      disabled={!canEdit}
                      value={form.wabaWhatsappBusinessId}
                      onChange={(e) => setField('wabaWhatsappBusinessId', e.target.value)}
                      className={fieldClass('font-mono text-[13px]')}
                      placeholder="982734615243"
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className={labelClass()} htmlFor="waba-registered">
                        Registered Phone Number
                      </label>
                      <input
                        id="waba-registered"
                        type="text"
                        disabled={!canEdit}
                        value={form.wabaRegisteredPhoneNumber}
                        onChange={(e) => setField('wabaRegisteredPhoneNumber', e.target.value)}
                        className={fieldClass('font-mono text-[13px]')}
                        placeholder="+1 (555) 000-0000"
                      />
                    </div>
                    <div>
                      <label className={labelClass()} htmlFor="waba-app-id">
                        App ID
                      </label>
                      <input
                        id="waba-app-id"
                        type="text"
                        disabled={!canEdit}
                        value={form.wabaAppId}
                        onChange={(e) => setField('wabaAppId', e.target.value)}
                        className={fieldClass('font-mono text-[13px]')}
                        placeholder="88392019485"
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelClass()} htmlFor="waba-business-id2">
                      Business ID
                    </label>
                    <input
                      id="waba-business-id2"
                      type="text"
                      disabled={!canEdit}
                      value={form.wabaBusinessId}
                      onChange={(e) => setField('wabaBusinessId', e.target.value)}
                      className={fieldClass('font-mono text-[13px]')}
                      placeholder="123456789"
                    />
                  </div>
                  <SecretField
                    id="waba-token"
                    label="Access Token"
                    state={settings.wabaAccessToken}
                    value={newWabaToken}
                    canEdit={canEdit}
                    busy={saving}
                    multiline
                    onChange={setNewWabaToken}
                    onClear={() => clearSecret('wabaAccessToken')}
                  />
                </>
              )}

              <div className="border-t border-slate-100 pt-5">
                <label className={labelClass()} htmlFor="admin-phone">
                  Admin Notification WhatsApp Number(s)
                </label>
                <input
                  id="admin-phone"
                  type="text"
                  disabled={!canEdit}
                  value={form.adminPhone}
                  onChange={(e) => setField('adminPhone', e.target.value)}
                  className={fieldClass('font-mono text-[13px]')}
                  placeholder="917718352050, 917003378414"
                />
                <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500">
                  Comma-separated numbers with country code. Administrative alerts (billing edits,
                  refunds, deletions, registrations, critical lab results) go to these.
                </p>
              </div>

              {canEdit && (
                <div className="flex justify-end border-t border-slate-100 pt-5">
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    disabled={saving}
                    className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-black text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    {saving ? 'Saving…' : 'Save Configurations'}
                  </button>
                </div>
              )}
            </div>
          </section>

          <div className="space-y-5">
            <section className="rounded-3xl border border-slate-200 bg-white shadow-sm">
              <header className="border-b border-slate-100 px-5 py-4">
                <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                  <ClipboardCopy className="h-4 w-4 text-sky-500" />
                  Webhook Controls
                </h2>
              </header>
              <div className="space-y-4 px-5 py-5">
                <div>
                  <label className={labelClass()}>Webhook URL</label>
                  <div className="flex gap-2">
                    <input
                      readOnly
                      value={`${typeof window === 'undefined' ? '' : window.location.origin}/api/whatsapp-settings/webhook`}
                      className={fieldClass('bg-slate-50 font-mono text-[12px] text-slate-600')}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        copyToClipboard(
                          `${window.location.origin}/api/whatsapp-settings/webhook`,
                          'webhook URL'
                        )
                      }
                      className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 transition hover:border-slate-300 hover:text-slate-900"
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </button>
                  </div>
                  <p className="mt-1.5 text-[12px] text-slate-500">
                    Configure this as the callback in the Meta developer portal.
                  </p>
                </div>

                <div>
                  <label className={labelClass()} htmlFor="verify-token">
                    Verification Token
                  </label>
                  <input
                    id="verify-token"
                    type="text"
                    disabled={!canEdit}
                    value={form.webhookVerifyToken}
                    onChange={(e) => setField('webhookVerifyToken', e.target.value)}
                    className={fieldClass('font-mono text-[13px]')}
                    placeholder={DEFAULT_WEBHOOK_TOKEN}
                  />
                  <p className="mt-1.5 text-[12px] text-slate-500">
                    Must match the token in the Meta developer portal.
                  </p>
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white shadow-sm">
              <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                  <MessageCircle className="h-4 w-4 text-violet-500" />
                  {isMeta ? 'WABA Phone Numbers' : 'Gateway Phone Numbers'}
                </h2>
                <button
                  type="button"
                  onClick={loadPhoneNumbers}
                  disabled={loadingNumbers || !configured}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:border-slate-300 disabled:opacity-50"
                >
                  {loadingNumbers ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Refresh
                </button>
              </header>
              <div className="px-5 py-4">
                {!configured ? (
                  <p className="text-[13px] text-slate-500">
                    Configure working credentials first to list registered numbers.
                  </p>
                ) : phoneNumbers.length === 0 ? (
                  <p className="text-[13px] text-slate-500">No registered numbers found.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[13px]">
                      <thead className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="pb-2">Verified Name</th>
                          <th className="pb-2">Phone Number</th>
                          <th className="pb-2">Phone ID</th>
                          <th className="pb-2">Quality</th>
                          <th className="pb-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {phoneNumbers.map((num) => (
                          <tr key={num.id}>
                            <td className="py-2.5 font-bold text-slate-800">
                              {num.verifiedName || 'Lords Health Care'}
                            </td>
                            <td className="py-2.5 font-mono text-slate-600">{num.displayPhoneNumber}</td>
                            <td className="py-2.5 font-mono text-[12px] text-slate-500">{num.id}</td>
                            <td className="py-2.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-black ${
                                  num.qualityRating === 'GREEN'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : num.qualityRating === 'YELLOW'
                                      ? 'bg-amber-100 text-amber-700'
                                      : num.qualityRating === 'RED'
                                        ? 'bg-rose-100 text-rose-700'
                                        : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {num.qualityRating}
                              </span>
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  if (isMeta) {
                                    setField('wabaPhoneNumberId', num.id)
                                    setField('wabaRegisteredPhoneNumber', num.displayPhoneNumber)
                                  } else {
                                    setField('phoneId', num.id)
                                  }
                                  setSenderOverride(num.id)
                                  setNotice(`Selected ${num.id}. Save to apply.`)
                                }}
                                className="rounded-lg border border-emerald-200 px-2.5 py-1 text-[11px] font-black text-emerald-700 transition hover:bg-emerald-50"
                              >
                                Use
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ── Tab: Templates ── */}
      {tab === 'templates' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                <FileText className="h-4 w-4 text-emerald-500" />
                Message Templates
              </h2>
              <p className="mt-1 text-[13px] text-slate-500">
                {isMeta
                  ? 'Synchronize and customize the templates registered on the Meta Developer Portal.'
                  : 'Manage the local gateway templates used by every WhatsApp message in the system.'}
              </p>
            </div>
            {isMeta && canEdit && (
              <button
                type="button"
                onClick={handleSyncTemplates}
                disabled={syncing || loadingTemplates}
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-black text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {syncing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CloudDownload className="h-4 w-4" />
                )}
                {syncing ? 'Syncing…' : 'Sync from Meta'}
              </button>
            )}
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 px-4 py-3.5 text-[13px] text-emerald-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <p className="leading-relaxed">
              <strong>How templates work:</strong> every WhatsApp message sent from any page uses one
              of these.{' '}
              {isMeta ? (
                <span>
                  After syncing, replace the Meta placeholders (<code>{'{{1}}'}</code>) with local ones (
                  <code>{'{PatientName}'}</code>) so the system maps variables automatically. A body
                  you have customised this way is preserved on the next sync.
                </span>
              ) : (
                <span>Edits take effect immediately. Use the local placeholders below.</span>
              )}{' '}
              Click any chip to copy it.
            </p>
          </div>

          {loadingTemplates ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
            </div>
          ) : visibleTemplates.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 py-16 text-center">
              <FileText className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm text-slate-500">
                No templates for the {isMeta ? 'Meta WABA' : 'QR gateway'} connection.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleTemplates.map((template) => {
                const color = CATEGORY_COLORS[template.templateCategory] ?? CATEGORY_COLORS.General
                const isEditing = editingKey === template.templateKey
                const isTesting = testingKey === template.templateKey
                const chips = placeholdersForCategory(template.templateCategory)
                const placeholders = getPlaceholders(template.messageText)
                const wantsAttachment =
                  template.pdfFilenamePrefix !== null ||
                  /bill|receipt|report|prescription/.test(template.templateKey)

                return (
                  <article
                    key={template.templateKey}
                    className="rounded-2xl border border-slate-200 bg-white shadow-sm"
                    style={{ borderLeft: `4px solid ${color}` }}
                  >
                    <div className="space-y-3 px-5 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">
                            <FileText className="h-4 w-4" style={{ color }} />
                            {template.templateName}
                          </h3>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2">
                            <span
                              className="rounded-full px-2.5 py-0.5 text-[11px] font-black"
                              style={{ background: `${color}20`, color }}
                            >
                              {template.templateCategory}
                            </span>
                            {isMeta && (
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-black ${
                                  template.status === 'APPROVED'
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : template.status === 'PENDING'
                                      ? 'border-amber-200 bg-amber-50 text-amber-700'
                                      : 'border-slate-200 bg-slate-50 text-slate-600'
                                }`}
                              >
                                {template.status === 'NOT_REGISTERED' ? 'NOT FOUND ON META' : template.status}
                              </span>
                            )}
                            <code className="text-[11px] text-slate-400">key: {template.templateKey}</code>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          {canEdit &&
                            (isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingKey(null)
                                    setEditingText('')
                                  }}
                                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveTemplate(template.templateKey)}
                                  disabled={savingTemplate}
                                  className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-black text-white transition hover:bg-emerald-700 disabled:opacity-60"
                                >
                                  {savingTemplate ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Save className="h-3 w-3" />
                                  )}
                                  Save Changes
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTestingKey(isTesting ? null : template.templateKey)
                                    setTestParams({})
                                    setTestTemplateResult(null)
                                    setTestPdfUrl('')
                                  }}
                                  className="flex items-center gap-1.5 rounded-lg border border-emerald-200 px-3 py-1.5 text-xs font-black text-emerald-700 transition hover:bg-emerald-50"
                                >
                                  <FlaskConical className="h-3 w-3" /> Test Template
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingKey(template.templateKey)
                                    setEditingText(template.messageText)
                                    setTestingKey(null)
                                  }}
                                  className="flex items-center gap-1.5 rounded-lg border border-sky-200 px-3 py-1.5 text-xs font-black text-sky-700 transition hover:bg-sky-50"
                                >
                                  <Pencil className="h-3 w-3" /> Edit Template
                                </button>
                              </>
                            ))}
                        </div>
                      </div>

                      {isEditing ? (
                        <>
                          <label className={labelClass()}>Message Body (editable)</label>
                          <textarea
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            rows={10}
                            className={fieldClass('bg-slate-50 font-mono text-[13px] leading-relaxed')}
                          />
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="mr-1 text-[11px] font-black text-slate-400">
                              Click to copy:
                            </span>
                            {chips.map((chip) => (
                              <code
                                key={chip}
                                role="button"
                                tabIndex={0}
                                onClick={() => copyToClipboard(chip, chip)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') copyToClipboard(chip, chip)
                                }}
                                className="cursor-pointer rounded-md border px-2 py-1 font-mono text-[12px] transition hover:brightness-95"
                                style={{
                                  background: `${color}15`,
                                  color,
                                  borderColor: `${color}40`,
                                }}
                              >
                                {chip}
                              </code>
                            ))}
                          </div>
                        </>
                      ) : (
                        <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 font-mono text-[12px] leading-relaxed text-slate-700">
                          {template.messageText}
                        </pre>
                      )}

                      {isTesting && (
                        <div className="rounded-2xl border border-emerald-200 bg-slate-50 p-4">
                          <h4 className="mb-3 flex items-center gap-2 text-sm font-black text-emerald-700">
                            <FlaskConical className="h-4 w-4" /> Template Test Customizer
                          </h4>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label className={labelClass()}>Sender Phone / WABA ID</label>
                              <input
                                value={testSenderId}
                                onChange={(e) => setSenderOverride(e.target.value)}
                                className={fieldClass('font-mono text-[13px]')}
                                placeholder={isMeta ? 'WABA Phone ID' : 'Phone ID'}
                              />
                              {senderOverride !== null && (
                                <button
                                  type="button"
                                  onClick={() => setSenderOverride(null)}
                                  className="mt-1.5 text-[11px] font-bold text-sky-600 hover:underline"
                                >
                                  Reset to the configured sender
                                </button>
                              )}
                            </div>
                            <div>
                              <label className={labelClass()}>Recipient (with country code)</label>
                              <input
                                value={testRecipient}
                                onChange={(e) => setTestRecipient(e.target.value)}
                                className={fieldClass('font-mono text-[13px]')}
                                placeholder="917718352050"
                              />
                            </div>
                            {wantsAttachment && (
                              <div className="sm:col-span-2">
                                <label className={labelClass()}>Attachment PDF URL (optional)</label>
                                <input
                                  value={testPdfUrl}
                                  onChange={(e) => setTestPdfUrl(e.target.value)}
                                  className={fieldClass('text-[13px]')}
                                  placeholder="https://example.com/document.pdf"
                                />
                              </div>
                            )}
                          </div>

                          {placeholders.length > 0 && (
                            <div className="mt-3">
                              <span className={labelClass()}>Template Variables</span>
                              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {placeholders.map((placeholder) => (
                                  <div
                                    key={placeholder}
                                    className="flex items-center overflow-hidden rounded-xl border border-slate-200 bg-white"
                                  >
                                    <span className="shrink-0 border-r border-slate-200 bg-slate-50 px-2 py-2.5 font-mono text-[11px] text-slate-500">
                                      {placeholderLabel(placeholder)}
                                    </span>
                                    <input
                                      value={testParams[placeholder] ?? ''}
                                      onChange={(e) =>
                                        setTestParams((prev) => ({ ...prev, [placeholder]: e.target.value }))
                                      }
                                      placeholder="Value"
                                      className="w-full px-2.5 py-2.5 text-[13px] outline-none"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="mt-4 flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setTestingKey(null)
                                setTestParams({})
                                setTestTemplateResult(null)
                              }}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
                            >
                              Close
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSendTemplateTest(template)}
                              disabled={testTemplateBusy}
                              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-black text-white transition hover:bg-emerald-700 disabled:opacity-60"
                            >
                              {testTemplateBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Send className="h-3.5 w-3.5" />
                              )}
                              {testTemplateBusy ? 'Sending…' : 'Send Test Message'}
                            </button>
                          </div>

                          {testTemplateResult && (
                            <ResultConsole result={testTemplateResult} title="Gateway Response Log" />
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Tab: Testing Center ── */}
      {tab === 'test' && (
        <div className="max-w-3xl">
          <section className="rounded-3xl border border-slate-200 bg-white shadow-sm">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                <Plane className="h-4 w-4 text-sky-500" /> Testing Center
              </h2>
              <div className="flex rounded-xl border border-slate-200 p-1">
                {(
                  [
                    { value: 'text', label: 'Text' },
                    { value: 'url', label: 'PDF URL' },
                    { value: 'upload', label: 'PDF File' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.value}
                    type="button"
                    onClick={() => setTestMode(mode.value)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-black transition ${
                      testMode === mode.value
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </header>

            <form onSubmit={handleSendTest} className="space-y-4 px-5 py-5">
              {!configured && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] font-semibold text-amber-800">
                  Save working credentials on the Credentials tab before sending.
                </p>
              )}

              <div>
                <label className={labelClass()} htmlFor="test-contact">
                  Recipient Phone Number
                </label>
                <div className="flex overflow-hidden rounded-xl border border-slate-200">
                  <span className="flex items-center border-r border-slate-200 bg-slate-50 px-3 text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Country
                  </span>
                  <input
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-16 border-r border-slate-200 px-2 py-2.5 text-center font-mono text-sm font-bold outline-none"
                  />
                  <input
                    id="test-contact"
                    required
                    value={testContact}
                    onChange={(e) => setTestContact(e.target.value)}
                    placeholder="8145424329"
                    className="w-full px-3 py-2.5 text-sm outline-none"
                  />
                </div>
              </div>

              <div>
                <label className={labelClass()} htmlFor="test-message">
                  {testMode === 'text' ? 'Message Text' : 'Message Caption'}
                </label>
                <textarea
                  id="test-message"
                  rows={3}
                  required={testMode === 'text'}
                  value={testMessage}
                  onChange={(e) => setTestMessage(e.target.value)}
                  placeholder={
                    testMode === 'text' ? 'Write test message…' : 'e.g., Patient Bill PDF'
                  }
                  className={fieldClass('resize-y')}
                />
              </div>

              {testMode === 'url' && (
                <div>
                  <label className={labelClass()} htmlFor="test-pdf-url">
                    PDF Document URL
                  </label>
                  <input
                    id="test-pdf-url"
                    required
                    value={testPdfUrlCentre}
                    onChange={(e) => setTestPdfUrlCentre(e.target.value)}
                    placeholder="https://example.com/bill.pdf"
                    className={fieldClass('text-[13px]')}
                  />
                </div>
              )}

              {testMode === 'upload' && (
                <div>
                  <label className={labelClass()}>Upload Local PDF File</label>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => setTestFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-[13px] text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-[13px] file:font-bold file:text-slate-700"
                  />
                  <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500">
                    The gateway needs a publicly reachable link, so a local file cannot be forwarded
                    directly. Host the PDF and use PDF URL instead.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={testBusy || !canEdit || !configured}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-black text-white shadow-lg shadow-sky-600/25 transition hover:bg-sky-700 disabled:opacity-50"
              >
                {testBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {testBusy ? 'Dispatching…' : 'Send Test Request'}
              </button>
            </form>

            {testResult && (
              <div className="px-5 pb-5">
                <ResultConsole result={testResult} title="Gateway API Output Log" />
              </div>
            )}
          </section>
        </div>
      )}

      {/* ── Tab: Logs ── */}
      {tab === 'logs' && (
        <section className="rounded-3xl border border-slate-200 bg-white shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                <History className="h-4 w-4 text-emerald-500" /> WhatsApp Outbound Message Logs
              </h2>
              <p className="mt-0.5 text-[12px] text-slate-500">
                Audit log of every system notification and template dispatch
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadLogs(logPagination.currentPage)}
              disabled={logsLoading}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-black text-slate-600 transition hover:border-slate-300 disabled:opacity-50"
            >
              {logsLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Refresh Logs
            </button>
          </header>

          <div className="px-5 py-5">
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void loadLogs(1, logSearch, logRole, logStatus)
                }}
                placeholder="Search phone, template, or content…"
                className={fieldClass()}
              />
              <select
                value={logRole}
                onChange={(e) => {
                  setLogRole(e.target.value)
                  void loadLogs(1, logSearch, e.target.value, logStatus)
                }}
                className={fieldClass('font-bold')}
              >
                {LOG_ROLES.map((role) => (
                  <option key={role.value} value={role.value}>
                    {role.label}
                  </option>
                ))}
              </select>
              <select
                value={logStatus}
                onChange={(e) => {
                  setLogStatus(e.target.value)
                  void loadLogs(1, logSearch, logRole, e.target.value)
                }}
                className={fieldClass('font-bold')}
              >
                {LOG_STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => loadLogs(1)}
                className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-black text-white transition hover:bg-slate-800"
              >
                Filter
              </button>
            </div>

            {logsLoading ? (
              <div className="flex flex-col items-center gap-2 py-16">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
                <p className="text-[13px] text-slate-500">Loading WhatsApp message logs…</p>
              </div>
            ) : logs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 py-16 text-center">
                <History className="mx-auto h-9 w-9 text-slate-300" />
                <p className="mt-3 text-sm font-bold text-slate-700">No message logs found</p>
                <p className="text-[13px] text-slate-500">
                  No outgoing messages match the current filters.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-slate-200 text-[11px] font-black uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="pb-2.5">Timestamp</th>
                      <th className="pb-2.5">Recipient</th>
                      <th className="pb-2.5">Role</th>
                      <th className="pb-2.5">Template / Type</th>
                      <th className="pb-2.5">Message</th>
                      <th className="pb-2.5">Status</th>
                      <th className="pb-2.5">WAMID</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((log) => {
                      const ok = log.status === 'SUCCESS' || log.status === 'SENT'
                      return (
                        <tr key={log.id} className="align-top">
                          <td className="py-3 font-mono text-[12px] text-slate-500">
                            {formatTimestamp(log.createdAt)}
                          </td>
                          <td className="py-3">
                            <p className="font-mono font-bold text-slate-900">{log.recipientNumber}</p>
                            {log.recipientName && (
                              <p className="text-[12px] text-slate-500">{log.recipientName}</p>
                            )}
                          </td>
                          <td className="py-3">
                            <span
                              className={`rounded-full px-2.5 py-1 text-[11px] font-black ${
                                log.recipientRole === 'admin'
                                  ? 'bg-rose-100 text-rose-700'
                                  : log.recipientRole === 'doctor'
                                    ? 'bg-violet-100 text-violet-700'
                                    : 'bg-sky-100 text-sky-700'
                              }`}
                            >
                              {log.recipientRole === 'admin'
                                ? 'Admin Audit'
                                : log.recipientRole === 'doctor'
                                  ? 'Doctor / RMO'
                                  : 'Patient'}
                            </span>
                          </td>
                          <td className="py-3">
                            <code className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[12px] text-slate-700">
                              {log.templateKey || log.messageType}
                            </code>
                          </td>
                          <td className="py-3">
                            <button
                              type="button"
                              onClick={() => setSelectedLog(log)}
                              className="max-h-24 w-full overflow-y-auto whitespace-pre-wrap break-words rounded-lg border-l-4 border-emerald-400 bg-slate-50 px-2.5 py-2 text-left text-[12px] text-slate-600"
                            >
                              {renderLogMessage(log)}
                            </button>
                            <div className="mt-1 flex items-center gap-3 px-1">
                              <button
                                type="button"
                                onClick={() => setSelectedLog(log)}
                                className="text-[12px] font-black text-sky-600 hover:underline"
                              >
                                Full view
                              </button>
                              {log.mediaUrl && (
                                <a
                                  href={log.mediaUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[12px] font-black text-emerald-600 hover:underline"
                                >
                                  Attachment
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="py-3">
                            <span
                              className={`rounded-full border px-2.5 py-1 text-[11px] font-black ${
                                ok
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-rose-200 bg-rose-50 text-rose-700'
                              }`}
                            >
                              {ok ? 'SUCCESS' : 'FAILED'}
                            </span>
                          </td>
                          <td
                            className="max-w-40 truncate py-3 font-mono text-[12px] text-slate-500"
                            title={log.waMessageId ?? ''}
                          >
                            {log.waMessageId || 'N/A'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {logPagination.totalPages > 1 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="text-[13px] text-slate-500">
                  Page <b>{logPagination.currentPage}</b> of <b>{logPagination.totalPages}</b> (
                  {logPagination.totalRecords} total logs)
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={logPagination.currentPage <= 1 || logsLoading}
                    onClick={() => loadLogs(logPagination.currentPage - 1)}
                    className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:border-slate-300 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Previous
                  </button>
                  <button
                    type="button"
                    disabled={logPagination.currentPage >= logPagination.totalPages || logsLoading}
                    onClick={() => loadLogs(logPagination.currentPage + 1)}
                    className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:border-slate-300 disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Log detail modal ── */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
            <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">
                <MessageCircle className="h-4 w-4 text-emerald-500" /> Outbound Message Details
              </h3>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="space-y-4 px-5 py-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className={labelClass()}>Recipient Phone</p>
                  <p className="font-mono text-base font-bold text-slate-900">
                    +{selectedLog.recipientNumber}
                  </p>
                  {selectedLog.recipientName && (
                    <p className="text-[12px] text-slate-500">{selectedLog.recipientName}</p>
                  )}
                </div>
                <div>
                  <p className={labelClass()}>Role & Type</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-black uppercase text-slate-700">
                      {selectedLog.recipientRole}
                    </span>
                    <code className="rounded-md border border-slate-200 px-2 py-0.5 font-mono text-[12px] text-slate-700">
                      {selectedLog.templateKey || selectedLog.messageType}
                    </code>
                  </div>
                </div>
                <div>
                  <p className={labelClass()}>Sent</p>
                  <p className="font-mono text-[13px] text-slate-700">
                    {formatTimestamp(selectedLog.createdAt)}
                  </p>
                </div>
                <div>
                  <p className={labelClass()}>Status / WAMID</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-black ${
                        selectedLog.status === 'SUCCESS' || selectedLog.status === 'SENT'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {selectedLog.status}
                    </span>
                    <span className="font-mono text-[12px] text-slate-500">
                      {selectedLog.waMessageId || 'N/A'}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <p className={labelClass()}>Full Rendered Message</p>
                <div className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 font-mono text-[12px] leading-relaxed text-slate-700">
                  {renderLogMessage(selectedLog)}
                </div>
              </div>

              {selectedLog.mediaUrl && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3">
                  <p className="flex items-center gap-2 text-[13px] font-bold text-sky-800">
                    <FileText className="h-4 w-4" /> Document / Media Attachment
                  </p>
                  <a
                    href={selectedLog.mediaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-black text-white transition hover:bg-sky-700"
                  >
                    Open Attachment
                  </a>
                </div>
              )}
            </div>

            <footer className="border-t border-slate-100 px-5 py-3">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-black text-slate-700 transition hover:bg-slate-50"
              >
                Close
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  )
}

function SecretField({
  id,
  label,
  state,
  value,
  canEdit,
  busy,
  multiline = false,
  onChange,
  onClear,
}: {
  id: string
  label: string
  state: { configured: boolean; maskedTail: string | null }
  value: string
  canEdit: boolean
  busy: boolean
  multiline?: boolean
  onChange: (value: string) => void
  onClear: () => void
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label className="text-[11px] font-black uppercase tracking-wider text-slate-500" htmlFor={id}>
          {label}
        </label>
        {state.configured ? (
          <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-black text-emerald-700">
            <CheckCircle2 className="h-3 w-3" />
            Configured ····{state.maskedTail}
          </span>
        ) : (
          <span className="flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-black text-amber-700">
            <Ban className="h-3 w-3" />
            Not set
          </span>
        )}
      </div>

      {multiline ? (
        <textarea
          id={id}
          rows={3}
          disabled={!canEdit}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={state.configured ? 'Leave blank to keep the stored value' : 'Paste the permanent access token'}
          className={fieldClass('resize-y font-mono text-[12px]')}
        />
      ) : (
        <input
          id={id}
          type="text"
          disabled={!canEdit}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={state.configured ? 'Leave blank to keep the stored value' : 'Paste the API key'}
          className={fieldClass('font-mono text-[13px]')}
        />
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <p className="text-[12px] text-slate-500">
          Stored values are never sent to the browser. Type a new value to replace it.
        </p>
        {state.configured && canEdit && (
          <button
            type="button"
            onClick={onClear}
            disabled={busy}
            className="ml-auto flex items-center gap-1.5 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-black text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        )}
      </div>
    </div>
  )
}

function ResultConsole({
  result,
  title,
}: {
  result: { ok: boolean; body: unknown }
  title: string
}) {
  return (
    <div className="mt-4">
      <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">{title}</p>
      <div
        className={`max-h-56 overflow-y-auto rounded-xl border px-3.5 py-3 font-mono text-[12px] ${
          result.ok
            ? 'border-emerald-500 bg-slate-900 text-emerald-300'
            : 'border-rose-500 bg-slate-900 text-rose-300'
        }`}
      >
        <p className="mb-1 font-black">{result.ok ? '✔ Success' : '✖ Error'}</p>
        <pre className="whitespace-pre-wrap break-all text-slate-200">
          {JSON.stringify(result.body, null, 2)}
        </pre>
      </div>
    </div>
  )
}
