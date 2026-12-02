'use client'

import { useState } from 'react'
import { X, MapPin, ExternalLink, ClipboardPaste } from 'lucide-react'

export type FoundPlace = { placeId: string; name: string; address: string }

const FINDER_URL =
  'https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder'

/**
 * Place-ID finder popup — needs NO api key.
 *
 * Opens Google's own Place ID Finder tool in a new tab (search the hospital
 * on its map, click the marker, copy the Place ID), then the ID is pasted
 * back here and fills the form.
 */
export default function PlaceFinderModal({
  initialQuery,
  onSelect,
  onClose,
}: {
  initialQuery: string
  onSelect: (place: FoundPlace) => void
  onClose: () => void
}) {
  const [pasted, setPasted] = useState('')
  const [error, setError] = useState<string | null>(null)

  const use = () => {
    const id = pasted.trim()
    if (!/^ChIJ[a-zA-Z0-9_-]{20,}$/.test(id)) {
      setError('That doesn’t look like a Place ID — it starts with “ChIJ”. Copy it exactly from the Finder tool.')
      return
    }
    onSelect({ placeId: id, name: '', address: '' })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between bg-gradient-to-r from-teal-700 to-emerald-600 px-5 py-4 text-white">
          <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wider">
            <MapPin className="h-4 w-4" /> Find Google Place ID
          </h2>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 transition hover:bg-white/20">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <ol className="list-decimal space-y-1.5 rounded-2xl bg-slate-50 p-4 pl-9 text-[13px] leading-relaxed text-slate-600">
            <li>
              Open Google’s <b>Place ID Finder</b> tool:
            </li>
          </ol>
          <a
            href={FINDER_URL}
            target="_blank"
            rel="noreferrer"
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-500 px-4 py-3 text-sm font-black text-white shadow transition hover:brightness-110"
          >
            <ExternalLink className="h-4 w-4" /> Open Place ID Finder
          </a>
          <ol className="list-decimal space-y-1.5 rounded-2xl bg-slate-50 p-4 pl-9 text-[13px] leading-relaxed text-slate-600" start={2}>
            <li>
              Search <b>{initialQuery || 'the hospital name'}</b>, click its marker on the map.
            </li>
            <li>
              Copy the <b>Place ID</b> shown in the info window (starts with <span className="font-mono">ChIJ</span>).
            </li>
            <li>Paste it below — the review link fills automatically.</li>
          </ol>

          {error ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-600">{error}</p>
          ) : null}

          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <ClipboardPaste className="h-3.5 w-3.5" /> Paste Place ID here
            </span>
            <input
              value={pasted}
              onChange={(e) => {
                setPasted(e.target.value)
                setError(null)
              }}
              placeholder="ChIJ…"
              spellCheck={false}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm outline-none placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            />
          </label>
          <button
            onClick={use}
            disabled={!pasted.trim()}
            className="w-full rounded-xl bg-gradient-to-r from-teal-600 to-emerald-500 px-4 py-2.5 text-sm font-black text-white shadow transition hover:brightness-110 disabled:opacity-50"
          >
            Use this Place ID — fill review link
          </button>
        </div>
      </div>
    </div>
  )
}
