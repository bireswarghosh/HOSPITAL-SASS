'use client'

import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  BadgeCheck,
  Building2,
  CheckCircle2,
  CloudUpload,
  Eye,
  FileText,
  Globe,
  Images,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Printer,
  Save,
  Sparkles,
  X,
} from 'lucide-react'
import type { HospitalSettings, HospitalSettingsTextFields } from '@/lib/hospital-settings'
import type { LogoType } from '@/lib/hospital-settings'

/**
 * Print header form and the seven branding uploads.
 *
 * There is no toast library in this project, so both halves report through the
 * same inline notice the Access Control screen uses. The logo list is passed in
 * rather than imported from the catalogue because `hospital-settings.ts` pulls
 * in `node:fs`, which cannot be bundled for the browser.
 */

export type LogoAssetView = {
  type: LogoType
  label: string
  description: string
  path: string
}

type Props = {
  initialSettings: HospitalSettings | null
  logos: LogoAssetView[]
  canEdit: boolean
  authError: string | null
}

type TextState = HospitalSettingsTextFields

const EMPTY_TEXT: TextState = {
  hospitalName: '',
  address: '',
  phone: '',
  email: '',
  website: '',
}

const FIELD_LABELS: Record<keyof TextState, string> = {
  hospitalName: 'Hospital Name',
  address: 'Hospital Address (Multiple Lines)',
  phone: 'Contact / Phone Numbers',
  email: 'Email Address',
  website: 'Website URL',
}

const FIELD_HINTS: Record<keyof TextState, string> = {
  hospitalName: 'Printed at the top of every report, receipt and letterhead.',
  address: 'Use separate lines for street, area, city and PIN.',
  phone: 'Separate multiple numbers with a pipe, e.g. 8272904444 | 1800-309-0895.',
  email: 'Shown to patients on reports and invoices.',
  website: 'Optional. Leave blank to hide it from the print header.',
}

const FIELD_ICONS: Record<keyof TextState, typeof Building2> = {
  hospitalName: Building2,
  address: MapPin,
  phone: Phone,
  email: Mail,
  website: Globe,
}

const PLACEHOLDER_IMAGE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80">' +
      '<rect width="80" height="80" fill="#1e293b"/>' +
      '<text x="40" y="44" fill="#94a3b8" font-family="sans-serif" font-size="9" ' +
      'text-anchor="middle">No image</text>' +
      '</svg>'
  )

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`
}

export default function HospitalSettingsClient({
  initialSettings,
  logos,
  canEdit,
  authError,
}: Props) {
  const [text, setText] = useState<TextState>(
    initialSettings
      ? {
          hospitalName: initialSettings.hospitalName,
          address: initialSettings.address,
          phone: initialSettings.phone,
          email: initialSettings.email,
          website: initialSettings.website,
        }
      : EMPTY_TEXT
  )
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState(authError ?? '')

  const [logoTimestamp, setLogoTimestamp] = useState(
    initialSettings?.logoTimestamp ?? 0
  )
  const [pending, setPending] = useState<Partial<Record<LogoType, File>>>({})
  const [uploading, setUploading] = useState<Partial<Record<LogoType, boolean>>>({})
  const [logoNotice, setLogoNotice] = useState('')
  const [logoError, setLogoError] = useState('')
  const fileInputs = useRef<Partial<Record<LogoType, HTMLInputElement | null>>>({})

  function change(field: keyof TextState, value: string) {
    setText((prev) => ({ ...prev, [field]: value }))
    setDirty(true)
    setNotice('')
    setError('')
  }

  async function saveDetails(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    setNotice('')
    setError('')
    try {
      const res = await fetch('/api/hospital-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(text),
      }).then((r) => r.json())

      if (!res.success) {
        setError(res.message || 'Failed to update hospital details')
        return
      }

      if (res.data) {
        setText({
          hospitalName: res.data.hospitalName,
          address: res.data.address,
          phone: res.data.phone,
          email: res.data.email,
          website: res.data.website,
        })
      }
      setDirty(false)
      setNotice(res.message || 'Hospital details updated successfully')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update hospital details')
    } finally {
      setSaving(false)
    }
  }

  async function uploadLogo(logoType: LogoType) {
    const file = pending[logoType]
    if (!file) {
      setLogoError('Please choose a file to upload.')
      return
    }

    const form = new FormData()
    form.append('logoFile', file)
    form.append('logoType', logoType)

    setUploading((prev) => ({ ...prev, [logoType]: true }))
    setLogoNotice('')
    setLogoError('')
    try {
      const res = await fetch('/api/hospital-settings/upload-logo', {
        method: 'POST',
        body: form,
      }).then((r) => r.json())

      if (!res.success) {
        setLogoError(res.message || 'Failed to upload logo')
        return
      }

      setLogoTimestamp(res.logoTimestamp ?? Date.now())
      setPending((prev) => ({ ...prev, [logoType]: undefined }))
      if (fileInputs.current[logoType]) fileInputs.current[logoType]!.value = ''
      setLogoNotice(res.message || `Logo [${logoType}] updated successfully`)
    } catch (e) {
      setLogoError(e instanceof Error ? e.message : 'Failed to upload logo')
    } finally {
      setUploading((prev) => ({ ...prev, [logoType]: false }))
    }
  }

  function clearPending(logoType: LogoType) {
    setPending((prev) => ({ ...prev, [logoType]: undefined }))
    if (fileInputs.current[logoType]) fileInputs.current[logoType]!.value = ''
    setLogoNotice('')
    setLogoError('')
  }

  const previewLogo = useMemo(() => {
    const main = logos.find((l) => l.type === 'lords') ?? logos[0]
    if (!main) return ''
    return logoTimestamp > 0 ? `${main.path}?t=${logoTimestamp}` : main.path
  }, [logos, logoTimestamp])

  const addressLines = useMemo(
    () =>
      text.address
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    [text.address]
  )

  return (
    <div className="space-y-5">
      {!canEdit && !authError && (
        <div className="rise-in flex items-center gap-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 px-4 py-3 text-sm font-medium text-amber-800 shadow-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30">
            <Lock className="h-4 w-4" />
          </span>
          <span>
            You can view the hospital details but not change them. Ask an
            administrator with the User Management permission to make a change.
          </span>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-12">
        {/* Print header & contact details */}
        <div className="lg:col-span-5">
          <section className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
            <header className="flex items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/60 px-5 py-4">
              <h2 className="flex items-center gap-2.5 text-sm font-black tracking-tight text-slate-900">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/30">
                  <FileText className="h-4 w-4" />
                </span>
                Print Header and Contact
              </h2>
              {dirty ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-amber-700">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" /> Unsaved
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-700">
                  <BadgeCheck className="h-3 w-3" /> Saved
                </span>
              )}
            </header>

            <form onSubmit={saveDetails} className="space-y-4 p-5">
              {notice && !error && (
                <div className="rise-in flex items-center gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 px-4 py-3 text-[13px] font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{notice}</span>
                </div>
              )}
              {error && (
                <div className="rise-in flex items-center gap-3 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 text-[13px] font-medium text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {(['hospitalName', 'address', 'phone', 'email', 'website'] as const).map(
                (field) => {
                  const isLong = field === 'address'
                  const FieldIcon = FIELD_ICONS[field]
                  const shared = {
                    id: `field-${field}`,
                    name: field,
                    value: text[field],
                    disabled: !canEdit,
                    onChange: (
                      e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
                    ) => change(field, e.target.value),
                    className:
                      'w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
                  }

                  return (
                    <div key={field}>
                      <label
                        htmlFor={`field-${field}`}
                        className="mb-1.5 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.14em] text-slate-400"
                      >
                        {FIELD_LABELS[field]}
                        {field !== 'website' && (
                          <span className="text-rose-500">*</span>
                        )}
                      </label>
                      <div className="relative">
                        <FieldIcon className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 shrink-0 text-emerald-500" />
                        {isLong ? (
                          <textarea {...shared} rows={4} required={canEdit} className={`${shared.className} min-h-[96px] resize-y`} />
                        ) : (
                          <input
                            {...shared}
                            type={field === 'email' ? 'email' : 'text'}
                            required={canEdit && field !== 'website'}
                          />
                        )}
                      </div>
                      <p className="mt-1 text-[11px] font-medium text-slate-400">
                        {FIELD_HINTS[field]}
                      </p>
                    </div>
                  )
                }
              )}

              {canEdit && (
                <button
                  type="submit"
                  disabled={saving || !dirty}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-3 text-sm font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving Details...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      Save Header Details
                    </>
                  )}
                </button>
              )}
            </form>
          </section>
        </div>

        {/* Live preview + logo uploaders */}
        <div className="space-y-5 lg:col-span-7">
          {/* Live letterhead preview */}
          <section className="rise-in overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
            <header className="flex items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-br from-indigo-50/80 via-white to-cyan-50/60 px-5 py-4">
              <h2 className="flex items-center gap-2.5 text-sm font-black tracking-tight text-slate-900">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-md shadow-indigo-500/30">
                  <Eye className="h-4 w-4" />
                </span>
                Live Letterhead Preview
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-indigo-700">
                <Printer className="h-3 w-3" /> Print view
              </span>
            </header>
            <div className="bg-slate-100/70 p-5">
              <div className="overflow-hidden rounded-2xl bg-white shadow-md ring-1 ring-slate-200">
                <div className="h-1.5 bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400" />
                <div className="flex items-start gap-4 p-5">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-slate-900 p-1.5 shadow-inner">
                    {previewLogo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={previewLogo}
                        alt="Print logo preview"
                        className="max-h-full max-w-full object-contain"
                        onError={(e) => {
                          e.currentTarget.onerror = null
                          e.currentTarget.src = PLACEHOLDER_IMAGE
                        }}
                      />
                    ) : (
                      <Building2 className="h-6 w-6 text-slate-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 text-center">
                    <p className="truncate text-lg font-black tracking-tight text-slate-900">
                      {text.hospitalName || 'Your Hospital Name'}
                    </p>
                    {addressLines.length > 0 ? (
                      addressLines.map((line, i) => (
                        <p key={i} className="truncate text-[11px] font-medium text-slate-500">
                          {line}
                        </p>
                      ))
                    ) : (
                      <p className="text-[11px] text-slate-300">Street, Area, City — PIN</p>
                    )}
                    <p className="mt-1.5 truncate text-[11px] font-bold text-slate-600">
                      {[text.phone, text.email, text.website].filter(Boolean).join('  •  ') ||
                        'Phone  •  Email  •  Website'}
                    </p>
                  </div>
                  <div className="hidden h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-slate-900 p-1.5 shadow-inner sm:flex">
                    {previewLogo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={previewLogo}
                        alt=""
                        aria-hidden
                        className="max-h-full max-w-full object-contain opacity-90"
                        onError={(e) => {
                          e.currentTarget.onerror = null
                          e.currentTarget.src = PLACEHOLDER_IMAGE
                        }}
                      />
                    ) : (
                      <Building2 className="h-6 w-6 text-slate-500" />
                    )}
                  </div>
                </div>
                <div className="border-t border-dashed border-slate-200 px-5 py-2.5">
                  <p className="text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-300">
                    Updates live as you type
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Logo uploaders */}
          <section className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
            <header className="flex items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-br from-amber-50/70 via-white to-orange-50/50 px-5 py-4">
              <h2 className="flex items-center gap-2.5 text-sm font-black tracking-tight text-slate-900">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30">
                  <Images className="h-4 w-4" />
                </span>
                Brand Assets
              </h2>
              <span className="rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-black tabular-nums text-white">
                {logos.length}
              </span>
            </header>

            <div className="space-y-4 p-5">
              <div className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50 to-cyan-50 px-4 py-3 text-xs font-medium text-sky-800">
                <Sparkles className="h-4 w-4 shrink-0 text-sky-500" />
                <span>
                  File names stay constant so print templates, the sidebar and the
                  login screen keep working. Uploading overwrites the current file
                  and refreshes it everywhere immediately.
                </span>
              </div>

              {logoNotice && !logoError && (
                <div className="rise-in flex items-center gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 px-4 py-3 text-[13px] font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{logoNotice}</span>
                </div>
              )}
              {logoError && (
                <div className="rise-in flex items-center gap-3 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 text-[13px] font-medium text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{logoError}</span>
                </div>
              )}

              <ul className="grid gap-3 sm:grid-cols-2">
                {logos.map((logo) => {
                  const busy = Boolean(uploading[logo.type])
                  const selected = pending[logo.type]

                  return (
                    <li
                      key={logo.type}
                      className={`group overflow-hidden rounded-2xl border bg-white transition-all hover:-translate-y-0.5 hover:shadow-[0_16px_44px_-20px_rgba(15,23,42,0.35)] ${
                        selected
                          ? 'border-emerald-300 shadow-[0_16px_44px_-20px_rgba(16,185,129,0.5)]'
                          : 'border-slate-150'
                      }`}
                    >
                      <div className="relative flex h-28 items-center justify-center overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-3">
                        <div aria-hidden className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-cyan-400/20 blur-2xl" />
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={
                            logoTimestamp > 0
                              ? `${logo.path}?t=${logoTimestamp}`
                              : logo.path
                          }
                          alt={`${logo.label} preview`}
                          className="relative max-h-full max-w-full object-contain drop-shadow-lg"
                          onError={(e) => {
                            e.currentTarget.onerror = null
                            e.currentTarget.src = PLACEHOLDER_IMAGE
                          }}
                        />
                        <span className="absolute left-2.5 top-2.5 rounded-lg bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-white/80 ring-1 ring-white/20 backdrop-blur">
                          {logo.type}
                        </span>
                      </div>

                      <div className="p-3.5">
                        <h3 className="truncate text-[13px] font-black tracking-tight text-slate-900" title={logo.label}>
                          {logo.label}
                        </h3>
                        <p className="mt-0.5 line-clamp-2 min-h-[2rem] text-[11px] leading-snug text-slate-500">
                          {logo.description}
                        </p>

                        {canEdit && (
                          <div className="mt-2.5 space-y-2">
                            <input
                              id={`file-input-${logo.type}`}
                              type="file"
                              accept=".png,.jpg,.jpeg,.gif,.ico"
                              disabled={busy}
                              onChange={(e) => {
                                const file = e.target.files?.[0]
                                setPending((prev) => ({
                                  ...prev,
                                  [logo.type]: file ?? undefined,
                                }))
                                setLogoNotice('')
                                setLogoError('')
                              }}
                              ref={(el) => {
                                fileInputs.current[logo.type] = el
                              }}
                              className="w-full cursor-pointer rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-2.5 py-2 text-[11px] font-medium text-slate-600 transition-colors file:mr-2 file:cursor-pointer file:rounded-lg file:border-0 file:bg-slate-900 file:px-2.5 file:py-1.5 file:text-[11px] file:font-bold file:text-white hover:border-emerald-300 hover:bg-emerald-50/40 hover:file:bg-emerald-600"
                            />
                            {selected && (
                              <div className="fade-in flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800">
                                <FileText className="h-3.5 w-3.5 shrink-0" />
                                <span className="min-w-0 flex-1 truncate" title={selected.name}>
                                  {selected.name}
                                </span>
                                <span className="shrink-0 tabular-nums text-emerald-600">
                                  {formatBytes(selected.size)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => clearPending(logo.type)}
                                  title="Remove selected file"
                                  aria-label="Remove selected file"
                                  className="shrink-0 rounded-lg p-0.5 text-emerald-500 transition-colors hover:bg-emerald-200 hover:text-emerald-800"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => uploadLogo(logo.type)}
                              disabled={busy || !selected}
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-black text-white shadow-md transition-all hover:bg-gradient-to-r hover:from-emerald-500 hover:to-teal-500 hover:shadow-emerald-500/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                            >
                              {busy ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  Uploading...
                                </>
                              ) : (
                                <>
                                  <CloudUpload className="h-3.5 w-3.5" />
                                  Upload and Overwrite
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
