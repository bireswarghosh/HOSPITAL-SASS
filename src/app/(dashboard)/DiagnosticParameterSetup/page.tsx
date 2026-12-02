'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Printer,
  RotateCcw,
  Save,
  Settings2,
  TestTube2,
  X,
} from 'lucide-react'
import { SECTIONS, type Field, type FieldType } from '@/lib/diagnostic-parameter-fields'

type Row = Record<string, unknown>

/** API returns an ISO timestamp; <input type="date"> wants yyyy-mm-dd. */
function toDateInput(v: unknown): string {
  if (!v) return ''
  const d = new Date(String(v))
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
}

export default function DiagnosticParameterSetupPage() {
  const [saved, setSaved] = useState<Row>({})
  const [draft, setDraft] = useState<Row>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const fetchParams = useCallback(async (signal?: AbortSignal) => {
    const r = await fetch('/api/diagnostic-parameters', { signal }).then((x) => x.json())
    if (!r.success) throw new Error(r.message || 'Failed to load parameters')
    const row: Row = r.data ?? {}
    setSaved(row)
    setDraft(row)
    return row
  }, [])

  useEffect(() => {
    const ctrl = new AbortController()
    void (async () => {
      try {
        await fetchParams(ctrl.signal)
        setError(null)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError((e as Error).message)
      } finally {
        setLoading(false)
      }
    })()
    return () => ctrl.abort()
  }, [fetchParams])

  const dirty = useMemo(() => {
    const keys = new Set([...Object.keys(saved), ...Object.keys(draft)])
    for (const k of keys) {
      if (k === 'ParamiterId') continue
      if (String(saved[k] ?? '') !== String(draft[k] ?? '')) return true
    }
    return false
  }, [saved, draft])

  const changeCount = useMemo(() => {
    let n = 0
    for (const sec of SECTIONS) {
      for (const f of sec.fields) {
        if (String(saved[f.col] ?? '') !== String(draft[f.col] ?? '')) n++
      }
    }
    return n
  }, [saved, draft])

  const set = (col: string, value: unknown) => setDraft((d) => ({ ...d, [col]: value }))

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const r = await fetch('/api/diagnostic-parameters', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      }).then((x) => x.json())
      if (r.success) {
        setNotice(r.message ?? 'Saved successfully')
        await fetchParams()
      } else {
        setError(r.message || 'Failed to save')
      }
    } catch {
      setError('Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const handleReset = () => {
    setDraft(saved)
    setNotice(null)
    setError(null)
  }

  return (
    <div className="space-y-5" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {loading && (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-500">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-600" />
          Loading diagnostic parameters…
        </div>
      )}
      {/* Header */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-slate-50 to-emerald-50/40 p-5 shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-emerald-100 opacity-50 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-slate-800 to-emerald-700 text-white shadow-lg">
              <Settings2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-900">
                Diagnostic Parameter Setup
              </h1>
              <p className="text-xs text-slate-500">
                {Object.keys(saved).length
                  ? `Single settings record — ParamiterId ${saved.ParamiterId as number}`
                  : 'No settings record yet — saving will create one'}
                {dirty && (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                    {changeCount} unsaved change{changeCount === 1 ? '' : 's'}
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleReset}
              disabled={!dirty || saving}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !dirty}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-emerald-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
            </span>
            <button onClick={() => setError(null)} className="rounded-lg p-1 hover:bg-red-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {notice && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
            </span>
            <button onClick={() => setNotice(null)} className="rounded-lg p-1 hover:bg-emerald-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Sections */}
      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {SECTIONS.map((sec) => {
          const changed = sec.fields.filter(
            (f) => String(saved[f.col] ?? '') !== String(draft[f.col] ?? '')
          ).length
          return (
            <div
              key={sec.title}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className={`flex items-center gap-3 bg-gradient-to-r ${sec.accent} px-4 py-3 text-white`}>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/20 backdrop-blur">
                  <SectionIcon title={sec.title} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-black tracking-wide">{sec.title}</h2>
                  <p className="truncate text-[11px] text-white/70">{sec.blurb}</p>
                </div>
                {changed > 0 && (
                  <span className="shrink-0 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-amber-950">
                    {changed}
                  </span>
                )}
              </div>

              <div className="divide-y divide-slate-100">
                {sec.fields.map((f) => (
                  <FieldRow
                    key={f.col}
                    field={f}
                    value={draft[f.col]}
                    changed={String(saved[f.col] ?? '') !== String(draft[f.col] ?? '')}
                    onChange={(v) => set(f.col, v)}
                  />
                ))}
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          onClick={handleSave}
          disabled={saving || !dirty}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-bold text-white hover:bg-black disabled:opacity-50"
        >
          <Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save All Parameters'}
        </button>
        <button
          onClick={handleReset}
          disabled={!dirty || saving}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
        >
          <RotateCcw className="h-4 w-4" /> Discard Changes
        </button>
      </div>
    </div>
  )
}

function SectionIcon({ title }: { title: string }) {
  if (title.includes('Barcode') || title.includes('Printing')) return <Printer className="h-4 w-4" />
  if (title.includes('Lab')) return <TestTube2 className="h-4 w-4" />
  return <Settings2 className="h-4 w-4" />
}

function FieldRow({
  field,
  value,
  changed,
  onChange,
}: {
  field: Field
  value: unknown
  changed: boolean
  onChange: (v: unknown) => void
}) {
  return (
    <div className={`flex items-center justify-between gap-3 px-4 py-2 ${changed ? 'bg-amber-50/60' : ''}`}>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-[13px] font-medium text-slate-700">{field.label}</span>
        {changed && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />}
      </span>
      <Control
        type={field.type}
        max={field.max}
        value={value}
        onChange={onChange}
        label={field.label}
      />
    </div>
  )
}

function Control({
  type,
  max,
  value,
  onChange,
  label,
}: {
  type: FieldType
  max?: number
  value: unknown
  onChange: (v: unknown) => void
  label: string
}) {
  const cls =
    'rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[13px] outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100'

  if (type === 'yn') {
    const on = String(value ?? '').toUpperCase() === 'Y'
    return (
      <button
        type="button"
        onClick={() => onChange(on ? 'N' : 'Y')}
        aria-label={label}
        aria-pressed={on}
        title={label}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
          on ? 'bg-emerald-500' : 'bg-slate-300'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
            on ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
        <span className="sr-only">{on ? 'Yes' : 'No'}</span>
      </button>
    )
  }

  if (type === 'area') {
    return (
      <textarea
        aria-label={label}
        value={String(value ?? '')}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        maxLength={max}
        className="w-full max-w-[240px] resize-y leading-snug"
      />
    )
  }

  if (type === 'int' || type === 'float') {
    return (
      <input
        type="number"
        aria-label={label}
        step={type === 'float' ? '0.01' : 1}
        value={String(value ?? '')}
        onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        className={`${cls} w-28 text-right`}
      />
    )
  }

  if (type === 'date') {
    return (
      <input
        type="date"
        aria-label={label}
        value={toDateInput(value)}
        onChange={(e) => onChange(e.target.value || null)}
        className={`${cls} w-36`}
      />
    )
  }

  return (
    <input
      type="text"
      aria-label={label}
      value={String(value ?? '')}
      onChange={(e) => onChange(e.target.value)}
      maxLength={max}
      className={`${cls} w-44`}
    />
  )
}
