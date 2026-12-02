'use client'

/**
 * Firebase Cloud Messaging settings.
 *
 * Same endpoints and behaviour as the ported React screen
 * (`/api/firebase-settings/status|config|test`), rebuilt in the app's current
 * Tailwind visual language: status overview, credential form and a live push
 * test in one page.
 */
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'react-toastify'
import Swal from 'sweetalert2'
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Cloud,
  Database,
  ExternalLink,
  FileJson,
  Flame,
  HeartPulse,
  Info,
  Loader2,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Stethoscope,
  Upload,
  Users,
} from 'lucide-react'

type ApiError = Error & { response?: { data?: Record<string, unknown>; status?: number } }

type FirebaseStatus = {
  configured: boolean
  projectId: string
  clientEmail: string
  privateKeyId: string
  databaseURL: string
  fileName: string
  fileSize: string
  lastModified: string | null
  patientTokensCount: number
  doctorTokensCount: number
  deviceTokensCount?: number
  totalActiveTokens: number
  appsCount?: number
  activeApp?: string | null
}

/** Kept local so the page keeps working against the `/firebase-settings/*` paths. */
const api = {
  async request<T>(method: string, url: string, body?: unknown): Promise<{ data: T }> {
    const target = url.startsWith('/firebase-settings/') ? `/api${url}` : url
    const init: RequestInit = { method, cache: 'no-store' }
    if (body !== undefined) {
      init.body = JSON.stringify(body)
      init.headers = { 'Content-Type': 'application/json' }
    }
    const res = await fetch(target, init)
    let data: unknown
    try {
      data = await res.json()
    } catch {
      data = { success: false, message: `Request failed (${res.status})` }
    }
    if (!res.ok) {
      const payload = data as { message?: string }
      const error = new Error(payload?.message || `Request failed (${res.status})`) as ApiError
      error.response = { data: data as Record<string, unknown>, status: res.status }
      throw error
    }
    return { data: data as T }
  },
  get<T>(url: string) {
    return this.request<T>('GET', url)
  },
  post<T>(url: string, body?: unknown) {
    return this.request<T>('POST', url, body)
  },
}

const CARD = 'rounded-2xl border border-slate-200 bg-white shadow-sm'
const LABEL = 'mb-1.5 flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-500 uppercase'

function formatWhen(value: string | null | undefined): string {
  if (!value) return '—'
  try {
    return new Date(value).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
  } catch {
    return String(value)
  }
}

const SETTINGS_TABS = [
  { href: '/hospital-settings', label: 'General' },
  { href: '/app-settings', label: 'Payments' },
  { href: '/whatsapp-settings', label: 'WhatsApp & Email' },
  { href: '/google-settings', label: 'Google Docs' },
  { href: '/ai/api-settings', label: 'AI Settings' },
]

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: typeof Cloud
  label: string
  value: string | number
  hint?: string
  tone: string
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3 shadow-sm">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[10px] font-bold tracking-wide text-slate-400 uppercase">{label}</p>
        <p className="truncate text-[13px] font-bold text-slate-800" title={String(value)}>
          {value}
        </p>
        {hint && <p className="truncate text-[10px] font-medium text-slate-400">{hint}</p>}
      </div>
    </div>
  )
}

export default function FirebaseSettingsPage() {
  const [statusLoading, setStatusLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState<'live' | 'dry' | null>(null)

  const [firebaseStatus, setFirebaseStatus] = useState<FirebaseStatus>({
    configured: false,
    projectId: 'lords-user',
    clientEmail: '',
    privateKeyId: '',
    databaseURL: 'https://lords-user-default-rtdb.firebaseio.com',
    fileName: 'firebase-service-account.json',
    fileSize: '2.3 KB',
    lastModified: null,
    patientTokensCount: 0,
    doctorTokensCount: 0,
    deviceTokensCount: 0,
    totalActiveTokens: 0,
  })

  const [jsonText, setJsonText] = useState('')
  const [databaseURL, setDatabaseURL] = useState('https://lords-user-default-rtdb.firebaseio.com')
  const [uploadedFileName, setUploadedFileName] = useState('')
  const [showJsonInput, setShowJsonInput] = useState(false)

  const [testToken, setTestToken] = useState(
    'eQk2AZuCRRabbOqncn3Czn:APA91bHe9wH2wSP9NSNQ1L9mBsk2vc8IfPgPUF3wp7RE30VbWb9d7d5dgUVPos6ae9TQ2Yz4YRTPaLjE9OCGG-_j7JDbN2CbYiWvjTxSzckTYCUmopkutW4'
  )

  const fetchStatus = useCallback(async () => {
    try {
      setStatusLoading(true)
      const res = await api.get<{ success?: boolean; data?: FirebaseStatus }>(
        '/firebase-settings/status'
      )
      if (res.data?.success && res.data.data) {
        setFirebaseStatus((prev) => ({ ...prev, ...res.data!.data }))
        if (res.data.data.databaseURL) setDatabaseURL(res.data.data.databaseURL)
      }
    } catch (err) {
      console.error('Error fetching Firebase status:', err)
    } finally {
      setStatusLoading(false)
    }
  }, [])

  useEffect(() => {
    // One-off status load; refreshes are triggered by save/test below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchStatus()
  }, [fetchStatus])

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    setUploadedFileName(file.name)
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const text = String(e.target?.result ?? '')
        const parsed = JSON.parse(text) as Record<string, unknown>
        if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
          toast.error('Invalid service account JSON. Missing project_id, client_email or private_key.')
          return
        }
        setJsonText(text)
        toast.success(`Loaded ${file.name} (${String(parsed.project_id)})`)
      } catch {
        toast.error('Invalid JSON. Upload a valid serviceAccountKey.json file.')
      }
    }
    reader.readAsText(file)
  }

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!jsonText.trim() && !firebaseStatus.configured) {
      toast.warning('Choose or paste a service account JSON file first.')
      return
    }

    try {
      setSaving(true)
      const payload: { databaseURL: string; configJson?: string } = {
        databaseURL: databaseURL.trim(),
      }
      if (jsonText.trim()) payload.configJson = jsonText.trim()

      const res = await api.post<{ success?: boolean; data?: { projectId?: string }; message?: string }>(
        '/firebase-settings/config',
        payload
      )
      if (!res.data?.success) throw new Error(res.data?.message || 'Failed to update credentials')

      Swal.fire({
        icon: 'success',
        title: 'Firebase credentials configured',
        text: `Project ${res.data.data?.projectId || firebaseStatus.projectId || 'lords-user'} is verified and active for FCM push notifications.`,
        confirmButtonColor: '#2563eb',
      })
      setJsonText('')
      setUploadedFileName('')
      setShowJsonInput(false)
      fetchStatus()
    } catch (err) {
      const error = err as ApiError
      Swal.fire({
        icon: 'error',
        title: 'Configuration error',
        text: error.response?.data?.message as string || error.message || 'Failed to save credentials.',
        confirmButtonColor: '#2563eb',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleTestNotification = async (isDryRun: boolean) => {
    if (!testToken.trim()) {
      toast.warning('Provide a valid FCM device token first.')
      return
    }

    try {
      setTesting(isDryRun ? 'dry' : 'live')
      const res = await api.post<{
        success?: boolean
        isTokenError?: boolean
        message?: string
        result?: { messageId?: string }
      }>('/firebase-settings/test', { token: testToken.trim(), dryRun: isDryRun })

      if (res.data?.success) {
        Swal.fire({
          icon: 'success',
          title: isDryRun ? 'Firebase connection verified' : 'Test alert dispatched',
          html: `
            <div style="text-align:left;font-size:13.5px;line-height:1.6">
              <p><strong>Status:</strong> ${isDryRun ? 'Google Cloud and Firebase handshake OK (dry run)' : 'Dispatched via Firebase Admin HTTP v1'}</p>
              <p><strong>Message ID:</strong> <code style="word-break:break-all">${res.data.result?.messageId || 'projects/lords-user/messages/...'}</code></p>
              <p style="color:#16a34a;margin-top:8px">
                ${isDryRun ? 'Service account credentials and project ID are authorised by Google.' : 'Check the patient or doctor device notification tray.'}
              </p>
            </div>
          `,
          confirmButtonColor: '#2563eb',
        })
      } else if (res.data?.isTokenError) {
        Swal.fire({
          icon: 'info',
          title: 'Firebase connection active',
          html: `
            <div style="text-align:left;font-size:13.5px;line-height:1.6">
              <div style="background:#f0fdf4;border:1px solid #86efac;padding:10px;border-radius:8px;margin-bottom:12px">
                <strong style="color:#16a34a">Firebase server connection:</strong> authenticated and authorised with Google Cloud.
              </div>
              <p style="color:#d97706;font-weight:bold;margin-bottom:4px">Device token inactive (NotRegistered)</p>
              <p style="color:#64748b;font-size:12.5px;margin-bottom:10px">
                Google accepted the message but reported that this token is no longer active on a device
                (app uninstalled, cache cleared, or a new build generated a fresh token).
              </p>
              <div style="background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:8px;font-size:12.5px">
                <strong>Fix:</strong> open the mobile app, copy its current FCM token and paste it above.
              </div>
            </div>
          `,
          confirmButtonColor: '#2563eb',
        })
      } else {
        throw new Error(res.data?.message || 'Test dispatch failed')
      }
    } catch (err) {
      const error = err as ApiError
      Swal.fire({
        icon: 'error',
        title: 'Push test failed',
        text: error.response?.data?.message as string || error.message || 'Could not dispatch the test alert.',
        confirmButtonColor: '#2563eb',
      })
    } finally {
      setTesting(null)
    }
  }

  const configured = firebaseStatus.configured

  return (
    <div className="mx-auto w-full max-w-6xl space-y-3.5 px-4 py-4">
      {/* ── Hero ── */}
      <div className="relative overflow-hidden rounded-2xl bg-[#070a16] px-4 py-4 text-white shadow-lg shadow-orange-950/30 sm:px-5">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="orb right-[4%] top-[-120%] h-[13rem] w-[13rem] bg-orange-600/35" />
          <div className="orb bottom-[-130%] left-[40%] h-[11rem] w-[11rem] bg-amber-500/25" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-white shadow-md shadow-orange-500/40">
              <Flame className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                Firebase{' '}
                <span className="bg-gradient-to-r from-amber-300 via-orange-300 to-rose-300 bg-clip-text text-transparent">
                  Cloud Messaging
                </span>
              </h1>
              <p className="flex items-center gap-1.5 truncate text-[10.5px] font-semibold text-amber-100/70">
                <BellRing className="h-3 w-3 shrink-0" />
                Service account, realtime database and push delivery
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black tracking-wider backdrop-blur ${
                configured
                  ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200'
                  : 'border-amber-400/40 bg-amber-400/15 text-amber-200'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${configured ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'}`} />
              {statusLoading ? 'CHECKING…' : configured ? 'CONNECTED' : 'NOT CONFIGURED'}
            </span>
            <a
              href="https://console.firebase.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-[11px] font-black text-white backdrop-blur transition hover:border-white/30 hover:bg-white/20"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Firebase console
            </a>
          </div>
        </div>
      </div>

      {/* ── Settings tabs ── */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {SETTINGS_TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className="rounded-xl px-3 py-1.5 text-[11px] font-black text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            {t.label}
          </Link>
        ))}
        <span className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-1.5 text-[11px] font-black text-white shadow-md shadow-orange-500/25">
          <Flame className="h-3.5 w-3.5" /> Firebase
        </span>
        <Link
          href="/app-notifications"
          className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-black text-slate-600 transition hover:border-orange-300 hover:text-orange-700"
        >
          Push broadcast centre
        </Link>
      </div>

      {/* ── Status overview ── */}
      <section className={`relative overflow-hidden ${CARD}`}>
        <div
          aria-hidden
          className={`absolute inset-x-0 top-0 h-1 ${
            configured
              ? 'bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400'
              : 'bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400'
          }`}
        />
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-md ${
                configured
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-500 shadow-emerald-500/30'
                  : 'bg-gradient-to-br from-slate-500 to-slate-700 shadow-slate-500/30'
              }`}
            >
              {configured ? <Flame className="h-5 w-5" /> : <Cloud className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-black tracking-tight text-slate-900">Firebase Cloud Messaging</h2>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-black tracking-wider text-slate-500">
                  FCM HTTP v1 / ADMIN SDK
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {configured
                  ? 'Push notifications to the patient and doctor mobile apps are live.'
                  : 'Upload a Firebase service account key to switch mobile push notifications on.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {statusLoading ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking status…
              </span>
            ) : configured ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-black text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> Credentials active
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-black text-amber-700">
                <AlertTriangle className="h-3.5 w-3.5" /> Action required
              </span>
            )}
            <button
              type="button"
              onClick={fetchStatus}
              disabled={statusLoading}
              title="Re-check Firebase status"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-500 shadow-sm transition hover:border-orange-300 hover:text-orange-600 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${statusLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
          <StatTile icon={FileJson} label="Project ID" value={firebaseStatus.projectId || 'Not configured'} tone="bg-amber-100 text-amber-600" />
          <StatTile icon={ShieldCheck} label="Service account" value={firebaseStatus.clientEmail || 'Not configured'} tone="bg-sky-100 text-sky-600" />
          <StatTile icon={Database} label="Realtime database" value={firebaseStatus.databaseURL || 'Not set'} tone="bg-violet-100 text-violet-600" />
          <StatTile
            icon={Info}
            label="Last updated"
            value={formatWhen(firebaseStatus.lastModified)}
            hint={configured ? `${firebaseStatus.fileName} · ${firebaseStatus.fileSize}` : undefined}
            tone="bg-slate-100 text-slate-500"
          />
        </div>

        <div className="grid grid-cols-3 divide-x divide-slate-100">
          {[
            { icon: Users, label: 'Patients with FCM', value: firebaseStatus.patientTokensCount, tone: 'text-emerald-600' },
            { icon: Stethoscope, label: 'Doctors with FCM', value: firebaseStatus.doctorTokensCount, tone: 'text-sky-600' },
            { icon: HeartPulse, label: 'Total active devices', value: firebaseStatus.totalActiveTokens, tone: 'text-violet-600' },
          ].map(({ icon: Icon, label, value, tone }) => (
            <div key={label} className="flex items-center gap-2.5 p-4">
              <Icon className={`h-4 w-4 shrink-0 ${tone}`} />
              <div className="min-w-0">
                <p className="text-lg font-black tabular-nums tracking-tight text-slate-900">{value ?? 0}</p>
                <p className="truncate text-[10px] font-bold tracking-wide text-slate-400 uppercase">{label}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-3.5 lg:grid-cols-[1.6fr_1fr]">
        {/* ── Credentials form ── */}
        <section className={`${CARD} overflow-hidden`}>
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="flex items-center gap-1.5 text-[13px] font-black tracking-tight text-slate-900">
                <ShieldCheck className="h-4 w-4 text-orange-500" /> Service account key
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Replace the key to rotate credentials. Saved per hospital in the database.
              </p>
            </div>
            <span className="hidden shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-black tracking-wider text-slate-500 sm:inline-block">
              JSON
            </span>
          </div>

          <form onSubmit={handleSave}>
            <div className="space-y-4 p-4 sm:p-5">
              <div>
                <label className={LABEL}>
                  <FileJson className="h-3.5 w-3.5" /> Service account JSON
                </label>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed px-4 py-4 transition ${
                    uploadedFileName
                      ? 'border-emerald-300 bg-emerald-50/60'
                      : 'border-slate-200 bg-slate-50/60 hover:border-orange-300 hover:bg-orange-50/40'
                  }`}
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      uploadedFileName ? 'bg-emerald-100 text-emerald-600' : 'bg-white text-slate-400 shadow-sm'
                    }`}
                  >
                    {uploadedFileName ? <CheckCircle2 className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-black text-slate-800">
                      {uploadedFileName || 'Choose a serviceAccountKey.json file'}
                    </span>
                    <span className="mt-0.5 block text-[11px] font-medium text-slate-500">
                      {uploadedFileName
                        ? 'File parsed — press Save settings to apply'
                        : 'Drag it in or click to browse · .json only'}
                    </span>
                  </span>
                  <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="sr-only" />
                </label>

                <button
                  type="button"
                  onClick={() => setShowJsonInput((v) => !v)}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-orange-700 transition hover:text-orange-800 hover:underline"
                >
                  {showJsonInput ? 'Hide raw JSON editor' : 'Or paste the JSON manually'}
                </button>

                {showJsonInput && (
                  <textarea
                    rows={6}
                    value={jsonText}
                    onChange={(e) => {
                      setJsonText(e.target.value)
                      setUploadedFileName('')
                    }}
                    placeholder={'{\n  "type": "service_account",\n  "project_id": "…",\n  "client_email": "…",\n  "private_key": "…"\n}'}
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300 shadow-sm outline-none placeholder:text-slate-500 focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                  />
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={LABEL} htmlFor="project-id">
                    <Flame className="h-3.5 w-3.5" /> Project ID
                  </label>
                  <input
                    id="project-id"
                    value={firebaseStatus.projectId || 'lords-user'}
                    readOnly
                    className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3 py-2.5 text-[13px] font-bold text-slate-600 shadow-sm outline-none"
                  />
                  <p className="mt-1 text-[10px] font-medium text-slate-400">Detected from the service account JSON</p>
                </div>

                <div>
                  <label className={LABEL} htmlFor="database-url">
                    <Database className="h-3.5 w-3.5" /> Realtime database URL
                  </label>
                  <input
                    id="database-url"
                    type="url"
                    value={databaseURL}
                    onChange={(e) => setDatabaseURL(e.target.value)}
                    placeholder="https://your-project-default-rtdb.firebaseio.com"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-[12px] text-slate-800 shadow-sm outline-none transition hover:border-slate-300 focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-4">
                <h3 className="flex items-center gap-1.5 text-[12px] font-black text-amber-900">
                  <Info className="h-3.5 w-3.5" /> How to generate a new key
                </h3>
                <ol className="mt-2 space-y-1 pl-4 text-[11px] leading-relaxed text-amber-900/80">
                  <li className="list-decimal">
                    Open the{' '}
                    <a
                      href="https://console.firebase.google.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold underline decoration-amber-400 underline-offset-2"
                    >
                      Firebase console
                    </a>{' '}
                    and select the project.
                  </li>
                  <li className="list-decimal">
                    Project settings → <strong>Service accounts</strong> tab.
                  </li>
                  <li className="list-decimal">
                    Click <strong>Generate new private key</strong>.
                  </li>
                  <li className="list-decimal">Upload the downloaded JSON here and save.</li>
                </ol>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3.5 sm:px-5">
              <button
                type="submit"
                disabled={saving || (!jsonText.trim() && !configured)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 px-4 py-2.5 text-xs font-black text-white shadow-md shadow-orange-500/25 transition hover:-translate-y-0.5 hover:shadow-lg disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {saving ? 'Saving & verifying…' : 'Save settings'}
              </button>
              {!configured && !jsonText.trim() && (
                <span className="text-[11px] font-medium text-slate-500">
                  Select a JSON file to enable saving.
                </span>
              )}
            </div>
          </form>
        </section>

        {/* ── Right column ── */}
        <div className="space-y-3.5">
          <section className={`${CARD} overflow-hidden`}>
            <div className="border-b border-slate-100 px-4 py-3.5">
              <h2 className="flex items-center gap-1.5 text-[13px] font-black tracking-tight text-slate-900">
                <Send className="h-4 w-4 text-sky-500" /> Test push alert
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Verify end-to-end delivery to a real device.
              </p>
            </div>
            <div className="space-y-3 p-4">
              <div>
                <label className={LABEL} htmlFor="test-token">
                  Target FCM device token
                </label>
                <textarea
                  id="test-token"
                  rows={3}
                  value={testToken}
                  onChange={(e) => setTestToken(e.target.value)}
                  placeholder="Paste the device FCM token…"
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 font-mono text-[11px] leading-relaxed text-slate-700 shadow-sm outline-none transition hover:border-slate-300 focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
                />
                <p className="mt-1 text-[10px] font-medium text-slate-400">Pre-filled with the last test device token.</p>
              </div>

              <button
                type="button"
                onClick={() => handleTestNotification(false)}
                disabled={Boolean(testing) || !configured}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 px-4 py-2.5 text-xs font-black text-white shadow-md shadow-blue-500/25 transition hover:-translate-y-0.5 hover:shadow-lg disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {testing === 'live' ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
                {testing === 'live' ? 'Contacting Google FCM…' : 'Send live alert'}
              </button>

              <button
                type="button"
                onClick={() => handleTestNotification(true)}
                disabled={Boolean(testing) || !configured}
                title="Validates credentials, project ID and Google authorisation without a live device"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-black text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {testing === 'dry' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                {testing === 'dry' ? 'Verifying…' : 'Verify connection (dry run)'}
              </button>

              {!configured && (
                <p className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[10.5px] font-semibold text-amber-800">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Save service account credentials before testing.
                </p>
              )}
            </div>
          </section>

          <section className={`${CARD} p-4`}>
            <h2 className="flex items-center gap-1.5 text-[13px] font-black tracking-tight text-slate-900">
              <HeartPulse className="h-4 w-4 text-rose-500" /> Platform push statistics
            </h2>
            <div className="mt-3 space-y-2">
              {[
                { label: 'Registered patients', value: `${firebaseStatus.patientTokensCount} with push token`, tone: 'text-emerald-700' },
                { label: 'Registered doctors', value: `${firebaseStatus.doctorTokensCount} with push token`, tone: 'text-sky-700' },
                { label: 'Total active devices', value: String(firebaseStatus.totalActiveTokens), tone: 'text-violet-700' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
                  <span className="text-[11px] font-bold text-slate-500">{row.label}</span>
                  <span className={`text-[11px] font-black tabular-nums ${row.tone}`}>{row.value}</span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
                <span className="text-[11px] font-bold text-slate-500">Push engine</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
                    configured ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${configured ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  {configured ? 'Firebase v1 active' : 'Idle'}
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
