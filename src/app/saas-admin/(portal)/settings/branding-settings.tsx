'use client'

import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, ImagePlus, Loader2, Save, Upload } from 'lucide-react'
import { buttonClass, inputClass, labelClass } from '@/components/saas-admin/ui'

type Branding = { appName: string; primaryColor: string; navColor: string; logoPath: string | null }

const PRIMARY_COLORS = [
  '#ef4444',
  '#f97316',
  '#f59e0b',
  '#eab308',
  '#84cc16',
  '#22c55e',
  '#14b8a6',
  '#06b6d4',
  '#3b82f6',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
]

const SURFACE_COLORS = [
  '#070a16',
  '#0f172a',
  '#111827',
  '#1e1b4b',
  '#1f2937',
  '#312e81',
  '#3b0764',
  '#450a0a',
  '#052e2b',
  '#0c4a6e',
  '#18181b',
  '#292524',
]

function HexPalette({
  colors,
  value,
  onPick,
}: {
  colors: readonly string[]
  value: string
  onPick: (color: string) => void
}) {
  return (
    <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
      {colors.map((color) => {
        const selected = value.toLowerCase() === color
        return (
          <button
            key={color}
            type="button"
            title={`Use ${color}`}
            onClick={() => onPick(color)}
            className={`overflow-hidden rounded-lg border text-left transition hover:-translate-y-0.5 hover:shadow-sm ${
              selected ? 'border-slate-900 ring-2 ring-slate-300' : 'border-slate-200'
            }`}
          >
            <span className="flex h-7 items-end justify-end p-1" style={{ background: color }}>
              {selected ? <CheckCircle2 className="h-3 w-3 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" /> : null}
            </span>
            <span className="block bg-white px-1.5 py-1 font-mono text-[8px] font-black uppercase tracking-tight text-slate-600">
              {color}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export default function BrandingSettings() {
  const [branding, setBranding] = useState<Branding | null>(null)
  const [appName, setAppName] = useState('')
  const [primaryColor, setPrimaryColor] = useState('#ef4444')
  const [navColor, setNavColor] = useState('#070a16')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  async function load() {
    try {
      const response = await fetch('/api/saas-admin/branding', { cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not load branding')
      const next = json.data as Branding
      setBranding(next)
      setAppName(next.appName)
      setPrimaryColor(next.primaryColor)
      setNavColor(next.navColor || '#070a16')
      document.documentElement.style.setProperty('--saas-primary', next.primaryColor)
      document.documentElement.style.setProperty('--saas-nav', next.navColor || '#070a16')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load branding')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function save() {
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      const response = await fetch('/api/saas-admin/branding', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ appName, primaryColor, navColor }),
      })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Save failed')
      setBranding(json.data as Branding)
      document.documentElement.style.setProperty('--saas-primary', primaryColor)
      document.documentElement.style.setProperty('--saas-nav', navColor)
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setBusy(false)
    }
  }

  async function uploadLogo(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const data = new FormData()
      data.append('logo', file)
      const response = await fetch('/api/saas-admin/branding/logo', { method: 'POST', body: data })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Logo upload failed')
      setBranding((current) => current ? { ...current, logoPath: json.data.logoPath } : current)
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logo upload failed')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-black uppercase tracking-wide text-slate-500">Platform name</p>
          <input value={appName} onChange={(event) => { setAppName(event.target.value); setSaved(false) }} className={`${inputClass} mt-2`} placeholder="Appstromed" />
          <p className="mt-1 text-[10px] text-slate-400">Shown in the console shell and login pages.</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-black uppercase tracking-wide text-slate-500">Primary colour</p>
          <div className="mt-2 flex items-center gap-2">
            <input type="color" value={primaryColor} onChange={(event) => { setPrimaryColor(event.target.value); document.documentElement.style.setProperty('--saas-primary', event.target.value); setSaved(false) }} className="h-10 w-12 cursor-pointer rounded-lg border border-slate-200 bg-white p-1" />
            <input
              value={primaryColor}
              onChange={(event) => {
                const value = event.target.value
                setPrimaryColor(value)
                if (/^#[0-9a-fA-F]{6}$/.test(value)) {
                  document.documentElement.style.setProperty('--saas-primary', value)
                }
                setSaved(false)
              }}
              className={`${inputClass} font-mono uppercase`}
              maxLength={7}
            />
          </div>
          <div className="mt-3">
            <p className={labelClass}>Hex colour palette</p>
            <HexPalette
              colors={PRIMARY_COLORS}
              value={primaryColor}
              onPick={(color) => {
                setPrimaryColor(color)
                document.documentElement.style.setProperty('--saas-primary', color)
                setSaved(false)
              }}
            />
          </div>
          <p className="mt-2 text-[10px] text-slate-400">Applied to login buttons, links, sidebar accents and scrollbars.</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-2">
          <p className="text-xs font-black uppercase tracking-wide text-slate-500">Sidebar &amp; topbar colour</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <input
              type="color"
              value={navColor}
              onChange={(event) => {
                setNavColor(event.target.value)
                document.documentElement.style.setProperty('--saas-nav', event.target.value)
                setSaved(false)
              }}
              className="h-10 w-12 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
            />
            <input
              value={navColor}
              onChange={(event) => {
                const value = event.target.value
                setNavColor(value)
                if (/^#[0-9a-fA-F]{6}$/.test(value)) {
                  document.documentElement.style.setProperty('--saas-nav', value)
                }
                setSaved(false)
              }}
              className={`${inputClass} max-w-[170px] font-mono uppercase`}
              maxLength={7}
            />
            <div
              className="flex h-10 min-w-[190px] flex-1 items-center gap-2 overflow-hidden rounded-lg px-3 text-white shadow-inner ring-1 ring-black/10"
              style={{ background: navColor }}
            >
              <span className="h-2.5 w-2.5 rounded-full bg-white/80" />
              <span className="text-[11px] font-semibold">Sidebar + topbar preview</span>
            </div>
          </div>
          <div className="mt-3">
            <p className={labelClass}>Hex surface palette</p>
            <HexPalette
              colors={SURFACE_COLORS}
              value={navColor}
              onPick={(color) => {
                setNavColor(color)
                document.documentElement.style.setProperty('--saas-nav', color)
                setSaved(false)
              }}
            />
          </div>
          <p className="mt-2 text-[10px] text-slate-400">
            Changes the console sidebar and topbar surfaces. Pick a dark colour to keep white navigation text readable.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-slate-500"><ImagePlus className="h-3.5 w-3.5" /> Platform logo</p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <div className="flex h-24 w-48 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-200 bg-slate-50">
            {branding?.logoPath ? <img src={branding.logoPath} alt="Platform logo" className="max-h-full max-w-full object-contain p-2" /> : <ImagePlus className="h-8 w-8 text-slate-300" />}
          </div>
          <div>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => void uploadLogo(event.target.files?.[0])} />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className={buttonClass}>
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} {uploading ? 'Uploading…' : 'Upload logo'}
            </button>
            <p className="mt-1 text-[10px] text-slate-400">PNG, JPG or WebP · max 2 MB. Used on both login pages and the console sidebar.</p>
          </div>
        </div>
      </div>

      {error ? <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</p> : null}
      {saved ? <p className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Branding saved.</p> : null}

      <div className="flex justify-end">
        <button type="button" onClick={() => void save()} disabled={busy} className={buttonClass}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} {busy ? 'Saving…' : 'Save branding'}
        </button>
      </div>
    </div>
  )
}
