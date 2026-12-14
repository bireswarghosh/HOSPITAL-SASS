'use client'

import { useCallback, useEffect, useState } from 'react'
import { Crosshair, MapPin, Navigation, RefreshCw, Save } from 'lucide-react'

export default function ServiceRadiusSettings() {
  const [radiusKm, setRadiusKm] = useState('5')
  const [lat, setLat] = useState('22.5697')
  const [lng, setLng] = useState('88.318')
  const [address, setAddress] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setNotice(null)
    try {
      const res = await fetch('/api/v1/admin/service-radius', { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to load radius settings')
      const d = json.data
      setRadiusKm(String(d.home_collection_radius_km ?? 5))
      setLat(String(d.hospital_lat ?? 22.5697))
      setLng(String(d.hospital_lng ?? 88.318))
      setAddress(d.hospital_address ?? '')
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Failed to load settings' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const useBrowserLocation = () => {
    if (!navigator.geolocation) {
      setNotice({ ok: false, text: 'Browser geolocation is not supported on this device' })
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6))
        setLng(pos.coords.longitude.toFixed(6))
        setNotice({ ok: true, text: 'Current GPS coordinates captured. Click Save Settings to apply.' })
      },
      (err) => {
        setNotice({ ok: false, text: err.message || 'Could not detect current location' })
      }
    )
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setNotice(null)
    try {
      const res = await fetch('/api/v1/admin/service-radius', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          home_collection_radius_km: Number(radiusKm),
          hospital_lat: Number(lat),
          hospital_lng: Number(lng),
          hospital_address: address,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to save radius settings')
      setNotice({ ok: true, text: json.message || 'Service radius settings saved for this hospital.' })
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Save failed' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Navigation className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-black text-slate-900">
                Home Collection &amp; Medico Pharmacy Service Radius
              </h2>
              <p className="text-xs text-slate-500">
                Hospital-wise dynamic radius (default 5 km) used by Lab Diagnostic Home Collection &amp; Pharmacy Delivery.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        {notice && (
          <div
            className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              notice.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {notice.text}
          </div>
        )}

        <form onSubmit={save} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-600">
                Service Radius (KM) *
              </span>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="500"
                required
                value={radiusKm}
                onChange={(e) => setRadiusKm(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-600">
                Hospital Latitude *
              </span>
              <input
                type="number"
                step="any"
                required
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-600">
                Hospital Longitude *
              </span>
              <input
                type="number"
                step="any"
                required
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-slate-600">
              <MapPin className="h-3.5 w-3.5 text-emerald-600" /> Hospital Pickup / Dispatch Address
            </span>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Hospital full address shown when user is outside radius"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={useBrowserLocation}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-bold text-sky-700 hover:bg-sky-100"
            >
              <Crosshair className="h-3.5 w-3.5" /> Use Current GPS Location
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white shadow hover:bg-emerald-700 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" /> {saving ? 'Saving…' : 'Save Radius Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
