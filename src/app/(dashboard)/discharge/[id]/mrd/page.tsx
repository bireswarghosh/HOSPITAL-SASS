'use client'

/**
 * `/discharge/[id]/mrd` - the medical record document list.
 *
 * Legacy `DischargeMrd.jsx` is 39 lines: eight grey boxes with no click
 * handler, no route and no data behind them. There is also no table in this
 * database for scanned documents, so this screen does not pretend to offer an
 * upload that would silently drop the file.
 *
 * What it does instead is list what actually exists for this certificate - the
 * clinical entries and the medicine lines that make up the record - and point
 * at the screens that can change them. When a document table is added, this is
 * the one page to extend.
 */

import { use } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Check,
  FileWarning,
  FolderOpen,
  FlaskConical,
  History,
  Loader2,
  MessageCircle,
  Pill,
  Printer,
  Stethoscope,
} from 'lucide-react'
import { DischargeHero, DischargeSteps, DischargeTypeBadge, fmtDate, initialsOf, toneFor } from '../../_components'
import { useCertificate } from '../../_cert'

type Entry = { key: string; label: string; table: string; items: string[]; icon: React.ReactNode; tone: string }

export default function DischargeMrdPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const disCerId = decodeURIComponent(id)
  const router = useRouter()
  const { cert, error, loading } = useCertificate(disCerId)

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
      </div>
    )
  }

  if (error || !cert) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="max-w-sm rounded-3xl bg-rose-50 px-5 py-4 text-center ring-1 ring-rose-200">
          <FileWarning className="mx-auto h-5 w-5 text-rose-500" />
          <p className="mt-2 text-xs font-black text-rose-700">{error ?? 'Certificate not found'}</p>
        </div>
      </div>
    )
  }

  const emr = cert.emr ?? { diagnosis: [], complaints: [], pastHistory: [], investigations: [] }
  const entries: Entry[] = [
    { key: 'diagnosis', label: 'Diagnoses', table: 'diadtl', items: emr.diagnosis, icon: <Stethoscope className="h-4 w-4" />, tone: 'from-amber-400 to-orange-500' },
    { key: 'complaints', label: 'Chief complaints', table: 'chiefdtl', items: emr.complaints, icon: <FileWarning className="h-4 w-4" />, tone: 'from-rose-500 to-pink-600' },
    { key: 'pastHistory', label: 'Past history', table: 'pasthistorydtl', items: emr.pastHistory, icon: <History className="h-4 w-4" />, tone: 'from-violet-500 to-purple-600' },
    { key: 'investigations', label: 'Investigations', table: 'invstdtl', items: emr.investigations, icon: <FlaskConical className="h-4 w-4" />, tone: 'from-sky-500 to-blue-600' },
  ]
  const medicines = (cert.medicines ?? []).filter((m) => (m.Medicine ?? '').trim() || (m.Type ?? '').trim())
  const totalEntries = entries.reduce((n, e) => n + e.items.length, 0)

  return (
    <div className="flex min-h-full flex-col gap-4 p-4 lg:p-6">
      <DischargeHero
        eyebrow="Medical record"
        title="MRD Documents"
        icon={<FolderOpen className="h-5 w-5" />}
        subtitle={
          <span className="font-mono">
            {cert.DisCerNo ?? disCerId} · {cert.PatientName ?? 'Unknown patient'}
          </span>
        }
      >
        <button
          type="button"
          onClick={() => router.push(`/discharge/${encodeURIComponent(disCerId)}`)}
          className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-3.5 text-[11px] font-black text-white transition-all hover:bg-white/20"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Summary
        </button>
      </DischargeHero>

      <DischargeSteps disCerId={disCerId} active="mrd" />

      {/* Honest about what this screen can and cannot do. */}
      <div className="rise-in flex items-start gap-2 rounded-2xl bg-sky-50 px-4 py-2.5 text-[11px] font-semibold text-sky-800 ring-1 ring-sky-200">
        <FileWarning className="mt-px h-3.5 w-3.5 shrink-0" />
        <span>
          No scanned-document storage exists for discharge certificates, so nothing can be attached or opened
          from here. What follows is the record that does exist for this certificate
          {totalEntries > 0 ? `: ${totalEntries} clinical entr${totalEntries === 1 ? 'y' : 'ies'}` : ''}
          {medicines.length > 0 ? ` and ${medicines.length} medicine line${medicines.length === 1 ? '' : 's'}` : ''}
          . Change it on the advice screen.
        </span>
      </div>

      {/* Legacy parity: the same eight boxes, but each one now does something. */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {entries.map((e) => (
          <Link
            key={e.key}
            href={`/discharge/${encodeURIComponent(disCerId)}/advice`}
            className="group overflow-hidden rounded-3xl border border-white bg-white p-3.5 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-24px_rgba(15,23,42,0.4)]"
          >
            <div className="flex items-center gap-2">
              <span className={`flex h-8 w-8 items-center justify-center rounded-2xl bg-gradient-to-br ${e.tone} text-white shadow-md`}>
                {e.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] font-black text-slate-800">{e.label}</span>
                <span className="block font-mono text-[9px] font-bold text-slate-400">{e.table}</span>
              </span>
              <span
                className={`text-lg font-black tabular-nums ${
                  e.items.length > 0 ? 'text-slate-700' : 'text-slate-200'
                }`}
              >
                {e.items.length}
              </span>
            </div>
            <ul className="mt-2 space-y-0.5">
              {e.items.slice(0, 3).map((t, i) => (
                <li key={i} className="truncate text-[10px] font-semibold text-slate-500" title={t}>
                  {t}
                </li>
              ))}
              {e.items.length > 3 ? (
                <li className="text-[10px] font-black text-amber-600">+{e.items.length - 3} more</li>
              ) : e.items.length === 0 ? (
                <li className="text-[10px] font-semibold text-slate-300">Nothing recorded</li>
              ) : null}
            </ul>
          </Link>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]">
          <div className="flex items-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2.5 text-white">
            <Pill className="h-4 w-4" />
            <h2 className="text-[11px] font-black uppercase tracking-[0.1em]">Medicine record</h2>
            <span className="ml-auto text-[10px] font-bold text-white/80">discertdtl</span>
          </div>
          {medicines.length === 0 ? (
            <p className="px-4 py-6 text-center text-[11px] font-semibold text-slate-300">
              No medicines recorded for this discharge.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {medicines.map((m, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[10px] font-black text-emerald-600">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11px] font-black text-slate-800">
                      {m.Type ? `${m.Type} - ` : ''}
                      {m.Medicine ?? ''}
                    </span>
                    <span className="block text-[10px] font-semibold text-slate-400">
                      {[m.dose, m.unit, m.days ? `${m.days} days` : ''].filter(Boolean).join(' · ') || 'no directions'}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-3">
          <section className="overflow-hidden rounded-3xl bg-[#0d0803] p-4 text-white shadow-[0_18px_50px_-24px_rgba(120,53,15,0.7)]">
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className="orb left-[-25%] top-[-70%] h-40 w-40 bg-amber-500/25" />
            </div>
            <div className="relative flex items-center gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-sm font-black text-white ${toneFor(
                  disCerId
                )}`}
              >
                {initialsOf(cert.PatientName)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-black">{cert.PatientName ?? 'Unnamed patient'}</span>
                <span className="block font-mono text-[10px] text-amber-200/70">{cert.AdmitionId ?? 'no admission'}</span>
              </span>
            </div>
            <div className="relative mt-3 flex flex-wrap items-center gap-1.5">
              <DischargeTypeBadge value={cert.DiscType} />
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-black text-amber-100 ring-1 ring-white/15">
                {fmtDate(cert.DisCerDate)}
              </span>
            </div>
            <div className="relative mt-3 space-y-2">
              <Link
                href={`/discharge/${encodeURIComponent(disCerId)}/advice`}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-[11px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110"
              >
                <MessageCircle className="h-3.5 w-3.5" /> Edit the record
              </Link>
              <Link
                href={`/discharge/${encodeURIComponent(disCerId)}/print`}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 text-[11px] font-black text-white transition-all hover:bg-white/20"
              >
                <Printer className="h-3.5 w-3.5" /> Print certificate
              </Link>
            </div>
          </section>

          <section className="rounded-3xl border border-white bg-white p-4 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]">
            <h3 className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.1em] text-slate-600">
              <Check className="h-3.5 w-3.5 text-emerald-500" /> What this screen covers
            </h3>
            <ul className="mt-2 space-y-1.5 text-[10px] font-semibold text-slate-500">
              <li className="flex gap-1.5">
                <Check className="mt-px h-3 w-3 shrink-0 text-emerald-500" /> Clinical entries stored against
                the discharge registration
              </li>
              <li className="flex gap-1.5">
                <Check className="mt-px h-3 w-3 shrink-0 text-emerald-500" /> Medicine lines on the certificate
              </li>
              <li className="flex gap-1.5">
                <FileWarning className="mt-px h-3 w-3 shrink-0 text-amber-500" /> Scans and PDFs, once a document
                table exists
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  )
}
