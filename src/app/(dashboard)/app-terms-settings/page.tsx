'use client'

/**
 * Ported from legacy `components/bookingApp/AppTermsSettings.jsx`
 * (route `/app-terms-settings`).
 *
 * Legacy shape kept: three rich-text editors (Terms & Conditions, Privacy
 * Policy, About Us) with the same toolbar, all-required validation after
 * stripping tags, Refresh/Reset/Save actions, and the mobile-app note.
 *
 * Legacy differences worth naming:
 *
 * 1. The editor is Quill 2 instantiated directly instead of the
 *    `react-quill` wrapper, which relies on APIs removed in React 19.
 *    Toolbar and formats match the legacy screen exactly.
 * 2. Data comes from the tenant-gated `/api/app-terms` endpoints, which
 *    upsert the single app-content row.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import Quill from 'quill'
import 'quill/dist/quill.snow.css'
import { FileText, RefreshCw, Save, ScrollText, X } from 'lucide-react'

const TOOLBAR = [
  [{ header: [1, 2, 3, false] }],
  ['bold', 'italic', 'underline', 'strike'],
  [{ list: 'ordered' }, { list: 'bullet' }],
  [{ indent: '-1' }, { indent: '+1' }],
  ['link'],
  ['clean'],
]

// Quill 2 registers list items under the single `list` format; `bullet` and
// `ordered` are toolbar values, not standalone formats. Passing `bullet` here
// throws: Cannot register "bullet" specified in "formats" config.
const FORMATS = [
  'header',
  'bold',
  'italic',
  'underline',
  'strike',
  'list',
  'indent',
  'link',
]

type Field = 'terms_content' | 'privacy_policy' | 'about_us'

const FIELDS: { key: Field; label: string; placeholder: string }[] = [
  { key: 'terms_content', label: 'Terms & Conditions', placeholder: 'Enter Terms & Conditions...' },
  { key: 'privacy_policy', label: 'Privacy Policy', placeholder: 'Enter Privacy Policy...' },
  { key: 'about_us', label: 'About Us', placeholder: 'Enter About Us...' },
]

function stripTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim()
}

function QuillEditor({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string
  onChange: (html: string) => void
  placeholder: string
  label: string
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const quillRef = useRef<Quill | null>(null)
  const onChangeRef = useRef(onChange)

  // Latest callback without re-creating the editor.
  useEffect(() => {
    onChangeRef.current = onChange
  })

  // Create once. Quill touches the DOM, so construction lives in the effect.
  useEffect(() => {
    if (!containerRef.current || quillRef.current) return
    const quill = new Quill(containerRef.current, {
      theme: 'snow',
      placeholder,
      modules: { toolbar: TOOLBAR },
      formats: FORMATS,
    })
    quill.on('text-change', () => {
      onChangeRef.current(quill.root.innerHTML)
    })
    quillRef.current = quill
    return () => {
      quill.off('text-change')
      quillRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Push outside edits (initial load, refresh, reset) into the editor. The
  // focus guard keeps this from yanking the caret while the user types:
  // keystrokes flow editor -> parent, and this path only runs unfocused.
  useEffect(() => {
    const quill = quillRef.current
    if (quill && quill.root.innerHTML !== value && !quill.hasFocus()) {
      quill.root.innerHTML = value
    }
  }, [value])

  return (
    <div>
      <span className="mb-1.5 block text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
        {label} <span className="text-red-500">*</span>
      </span>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm focus-within:border-sky-400 focus-within:ring-4 focus-within:ring-sky-100 [&_.ql-container]:border-0 [&_.ql-editor]:min-h-[180px] [&_.ql-editor]:max-h-[320px] [&_.ql-toolbar]:border-x-0 [&_.ql-toolbar]:border-t-0 [&_.ql-toolbar]:bg-slate-50/60">
        <div ref={containerRef} />
      </div>
    </div>
  )
}

export default function AppTermsSettingsPage() {
  const [values, setValues] = useState<Record<Field, string>>({
    terms_content: '',
    privacy_policy: '',
    about_us: '',
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const fetchSettings = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const r = await fetch('/api/app-terms').then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to load settings')
      setValues({
        terms_content: r.data?.terms_content ?? '',
        privacy_policy: r.data?.privacy_policy ?? '',
        about_us: r.data?.about_us ?? '',
      })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // Initial load only; Refresh/Reset buttons refetch on demand.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchSettings()
  }, [fetchSettings])

  const set = (key: Field) => (html: string) =>
    setValues((prev) => (prev[key] === html ? prev : { ...prev, [key]: html }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)
    for (const f of FIELDS) {
      if (!stripTags(values[f.key])) {
        setError(`${f.label} is required`)
        return
      }
    }
    setSaving(true)
    try {
      const r = await fetch('/api/app-terms', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to update settings')
      setNotice(r.message || 'Terms updated successfully')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg p-1 hover:bg-red-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800">
          {notice}
        </div>
      )}

      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-indigo-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-violet-600/40" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/60 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-400 shadow-lg shadow-indigo-500/40">
              <ScrollText className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.28em] text-indigo-300">Booking App</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">
                App Terms{' '}
                <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-purple-300 bg-clip-text text-transparent">
                  & Settings
                </span>
              </h1>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-300">
                Manage Terms & Conditions, Privacy Policy, and About Us content
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void fetchSettings()}
            disabled={loading || saving}
            className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-5 py-2.5 text-[13px] font-bold text-slate-200 backdrop-blur hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Editors */}
      <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        {loading ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            <p className="mt-3 text-sm text-slate-500">Loading...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6 p-6">
            {FIELDS.map((f) => (
              <QuillEditor
                key={f.key}
                label={f.label}
                placeholder={f.placeholder}
                value={values[f.key]}
                onChange={set(f.key)}
              />
            ))}

            <div className="flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-[13px] leading-relaxed text-sky-800">
              <FileText className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                <strong>Note:</strong> This content will appear in your mobile app. Please ensure
                accuracy and compliance.
              </p>
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => void fetchSettings()}
                disabled={loading || saving}
                className="rounded-2xl border border-slate-300 bg-white px-6 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                Reset
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-500 px-6 py-2.5 text-sm font-black text-white shadow-lg shadow-indigo-500/30 hover:brightness-110 disabled:opacity-60"
              >
                <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
