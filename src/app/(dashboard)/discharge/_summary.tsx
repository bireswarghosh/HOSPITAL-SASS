'use client'

/**
 * Discharge summary as a tabbed panel, shared by the `/discharge` register
 * popup and the `/discharge/[id]` route page.
 *
 * Tabs: medicines on discharge | summary blocks + clinical lists | linked
 * records found for the same admission (other certificates + lab cases).
 * Everything is read-only here — edits go through Edit / Advice.
 */

import { useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  BedDouble,
  BedIcon,
  CalendarDays,
  ClipboardList,
  FileText,
  FolderOpen,
  History,
  Loader2,
  MessageCircle,
  Phone,
  Pill,
  Printer,
  PencilLine,
  StickyNote,
  UserRound,
  X,
} from 'lucide-react'
import { isFinalDischarge } from '@/lib/discharge'
import {
  AgeText,
  DischargeHero,
  DischargeSteps,
  DischargeTypeBadge,
  SexText,
  TextBlock,
  fmtDate,
  initialsOf,
  toneFor,
} from './_components'
import { relativeDay, useCertificate, type EmrBlock } from './_cert'

type TabKey = 'meds' | 'summary' | 'linked'

const EMR_LISTS: { key: keyof EmrBlock; label: string }[] = [
  { key: 'diagnosis', label: 'Diagnosis' },
  { key: 'complaints', label: 'Present complaints' },
  { key: 'pastHistory', label: 'Past history' },
  { key: 'investigations', label: 'Treatment done' },
]

export function DischargeSummary({
  disCerId,
  onClose,
  embedded,
  onPrintPreview,
}: {
  disCerId: string
  onClose?: () => void
  /** Inside the register popup: the wizard steps are hidden (they would navigate away). */
  embedded?: boolean
  /** Inside the popup: print opens a preview popup instead of the print route. */
  onPrintPreview?: () => void
}) {
  const { cert, error, loading } = useCertificate(disCerId)
  const [tab, setTab] = useState<TabKey>('summary')

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
      </div>
    )
  }

  if (error || !cert) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center p-6">
        <div className="max-w-sm rounded-3xl bg-rose-50 px-5 py-4 text-center ring-1 ring-rose-200">
          <AlertTriangle className="mx-auto h-5 w-5 text-rose-500" />
          <p className="mt-2 text-xs font-black text-rose-700">{error ?? 'Certificate not found'}</p>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="mt-3 rounded-xl bg-rose-600 px-3 py-1.5 text-[10px] font-black text-white"
            >
              Close
            </button>
          ) : null}
        </div>
      </div>
    )
  }

  const today = new Date().toISOString().slice(0, 10)
  const emr = cert.emr ?? { diagnosis: [], complaints: [], pastHistory: [], investigations: [] }
  const medicines = cert.medicines ?? []
  const final = isFinalDischarge(cert.DiscType)
  const ageDays = relativeDay(cert.DisCerDate, today)
  const ageDaysAdmit = relativeDay(cert.AdmitionDate, today)
  const others = cert.related?.otherCertificates ?? []
  const labs = cert.related?.labCases ?? []
  const linkedCount = others.length + labs.length
  const enc = encodeURIComponent(disCerId)

  const blocks = [
    { label: 'Significant findings', value: cert.significantFindings, icon: <ClipboardList className="h-3.5 w-3.5" /> },
    { label: 'Investigation results', value: cert.investigationResults, icon: <FileText className="h-3.5 w-3.5" /> },
    { label: 'Condition at discharge', value: cert.conditionAtDischarge, icon: <BedIcon className="h-3.5 w-3.5" /> },
    { label: 'Follow up and instructions', value: cert.followUp, icon: <StickyNote className="h-3.5 w-3.5" /> },
  ]

  const tabs: { key: TabKey; label: string; count: number; icon: React.ReactNode }[] = [
    { key: 'summary', label: 'Summary & blocks', count: blocks.filter((b) => String(b.value ?? '').trim()).length, icon: <ClipboardList className="h-3.5 w-3.5" /> },
    { key: 'meds', label: 'Medicines on discharge', count: medicines.length, icon: <Pill className="h-3.5 w-3.5" /> },
    { key: 'linked', label: 'Linked records', count: linkedCount, icon: <History className="h-3.5 w-3.5" /> },
  ]

  return (
    <div className="flex min-h-full flex-col gap-4">
      {embedded ? null : <DischargeSteps disCerId={disCerId} active="detail" />}
      <DischargeHero
        eyebrow="Discharge certificate"
        title={cert.PatientName ?? 'Discharge summary'}
        icon={<ClipboardList className="h-5 w-5" />}
        subtitle={
          <span className="font-mono">
            {cert.DisCerNo ?? disCerId}
            {ageDays ? ` · ${ageDays}` : ''}
          </span>
        }
      >
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <Link
            href={`/discharge/${enc}/edit`}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-[10px] font-black text-white transition-all hover:bg-white/20"
          >
            <PencilLine className="h-3.5 w-3.5" /> Edit
          </Link>
          <Link
            href={`/discharge/${enc}/advice`}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-[10px] font-black text-white transition-all hover:bg-white/20"
          >
            <MessageCircle className="h-3.5 w-3.5" /> Advice
          </Link>
          {onPrintPreview ? (
            <button
              type="button"
              onClick={onPrintPreview}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 text-[10px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110"
            >
              <Printer className="h-3.5 w-3.5" /> Print preview
            </button>
          ) : (
            <Link
              href={`/discharge/${enc}/print`}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 text-[10px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </Link>
          )}
          <Link
            href={`/discharge/${enc}/mrd`}
            title="Medical record documents"
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-[10px] font-black text-white transition-all hover:bg-white/20"
          >
            <FolderOpen className="h-3.5 w-3.5" /> MRD
          </Link>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              title="Close"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-white transition-all hover:bg-white/25"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </DischargeHero>

      {final ? (
        <div className="rise-in flex shrink-0 items-start gap-2 rounded-2xl bg-rose-50 px-4 py-2.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
          {cert.DiscType === 3
            ? 'Recorded as expired. The bed is not released to another patient by this certificate.'
            : 'Recorded as leaving against advice. Check the patient has physically left before freeing the bed.'}
        </div>
      ) : null}

      {/* Tabs */}
      <div className="sticky top-0 z-10 -m-1 shrink-0 rounded-2xl bg-slate-100/95 p-1 backdrop-blur">
        <div className="flex gap-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-black transition-all ${
                tab === t.key
                  ? 'bg-white text-slate-900 shadow ring-1 ring-slate-200'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span className={tab === t.key ? 'text-amber-600' : 'text-slate-400'}>{t.icon}</span>
              <span className="truncate">{t.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-black tabular-nums ${
                  tab === t.key ? 'bg-amber-100 text-amber-700' : 'bg-slate-200 text-slate-500'
                }`}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {tab === 'meds' ? (
        <section className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]">
          <div className="flex items-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2.5 text-white">
            <Pill className="h-4 w-4" />
            <h2 className="text-[11px] font-black uppercase tracking-[0.1em]">Medicines on discharge</h2>
            <span className="ml-auto text-[10px] font-bold text-white/80">
              {medicines.length} line{medicines.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="p-4">
            {medicines.length === 0 ? (
              <p className="text-[11px] font-semibold text-slate-400">
                None recorded. The print certificate will show no advice table.
              </p>
            ) : (
              <ol className="flex flex-col gap-2">
                {medicines.map((m, i) => (
                  <li
                    key={i}
                    className="flex gap-2.5 rounded-2xl bg-slate-50/70 px-3 py-2 ring-1 ring-slate-100"
                  >
                    <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-lg bg-white text-[10px] font-black text-slate-500 ring-1 ring-slate-200">
                      {i + 1}
                    </span>
                    <span className="min-w-0 text-[11px] font-bold text-slate-800">
                      {m.Type ? `${m.Type} - ` : ''}
                      {m.Medicine ?? ''}
                      {m.dose || m.unit || m.days ? (
                        <span className="text-slate-500">
                          {' '}
                          — {[m.dose, m.unit, m.days ? `${m.days} days` : ''].filter(Boolean).join(', ')}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <Link
              href={`/discharge/${enc}/advice`}
              className="mt-3 inline-flex items-center gap-1.5 rounded-2xl border border-dashed border-amber-300 bg-amber-50 px-3.5 py-2 text-[11px] font-black text-amber-700 transition-all hover:bg-amber-100"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Edit in Advice
            </Link>
          </div>
        </section>
      ) : null}

      {tab === 'summary' ? (
        <div className="flex flex-col gap-4">
          {/* Patient strip */}
          <section className="rounded-3xl border border-white bg-white p-4 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-sm font-black text-white shadow-sm ring-1 ring-white/30 ${toneFor(
                  disCerId
                )}`}
              >
                {initialsOf(cert.PatientName)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-black text-slate-800">{cert.PatientName ?? 'Unnamed patient'}</p>
                <p className="text-[10px] font-bold text-slate-400">
                  <AgeText age={cert.Age} ageType={cert.AgeType} /> · <SexText sex={cert.Sex} />
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <DischargeTypeBadge value={cert.DiscType} />
              </div>
            </div>
            <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-4">
              <Fact icon={<UserRound className="h-3.5 w-3.5" />} label="Admission" value={cert.AdmitionId ?? '-'} mono />
              <Fact icon={<BedDouble className="h-3.5 w-3.5" />} label="Bed" value={cert.Bed ?? '-'} mono />
              <Fact icon={<Phone className="h-3.5 w-3.5" />} label="Phone" value={cert.PhoneNo ?? '-'} mono />
              <Fact
                icon={<CalendarDays className="h-3.5 w-3.5" />}
                label="Admitted"
                value={`${fmtDate(cert.AdmitionDate)}${cert.AdmitionTime ? ` ${cert.AdmitionTime}` : ''}${
                  ageDaysAdmit ? ` (${ageDaysAdmit})` : ''
                }`}
              />
            </div>
            {cert.Add1 || cert.Add2 || cert.Add3 ? (
              <p className="mt-2 text-[10px] font-semibold text-slate-500">
                {[cert.Add1, cert.Add2, cert.Add3].filter(Boolean).join(', ')}
              </p>
            ) : null}
          </section>

          {/* The four printed blocks */}
          {blocks.map((b) => (
            <section
              key={b.label}
              className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]"
            >
              <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                  {b.icon}
                </span>
                <h2 className="text-[11px] font-black uppercase tracking-[0.1em] text-slate-600">{b.label}</h2>
              </div>
              <div className="p-4">
                <TextBlock value={b.value} />
              </div>
            </section>
          ))}

          {cert.Remarks ? (
            <section className="rounded-3xl border border-amber-100 bg-amber-50/60 p-4">
              <h2 className="mb-1 text-[11px] font-black uppercase tracking-[0.1em] text-amber-700">Remarks</h2>
              <p className="whitespace-pre-wrap text-[11px] font-semibold text-amber-900">{cert.Remarks}</p>
            </section>
          ) : null}

          {/* Clinical lists */}
          <section className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]">
            <div className="border-b border-slate-100 px-4 py-2.5">
              <h2 className="text-[11px] font-black uppercase tracking-[0.1em] text-slate-600">Clinical entries</h2>
            </div>
            <div className="grid gap-px bg-slate-100 sm:grid-cols-2">
              {EMR_LISTS.map((l) => (
                <div key={l.key} className="bg-white px-4 py-2.5">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">{l.label}</p>
                  {(emr[l.key] ?? []).length === 0 ? (
                    <p className="mt-0.5 text-[11px] font-medium text-slate-300">Not recorded</p>
                  ) : (
                    <ol className="mt-0.5 list-decimal space-y-0.5 pl-5">
                      {(emr[l.key] ?? []).map((t, i) => (
                        <li key={i} className="whitespace-pre-wrap break-words text-[11px] font-semibold text-slate-700">
                          {String(t).replace(/^\s*\d+\.\s*/, '')}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {tab === 'linked' ? (
        <section className="overflow-hidden rounded-3xl border border-sky-200 bg-sky-50/50">
          <div className="flex items-center gap-2 bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2.5 text-white">
            <History className="h-4 w-4" />
            <h2 className="text-[11px] font-black uppercase tracking-[0.1em]">Linked records for this admission</h2>
            <span className="ml-auto text-[10px] font-bold text-white/80">{linkedCount} source{linkedCount === 1 ? '' : 's'}</span>
          </div>
          <div className="flex flex-col gap-2 p-4">
            {linkedCount === 0 ? (
              <p className="text-[11px] font-semibold text-slate-500">
                Nothing else on file for admission {cert.AdmitionId ?? '—'} — no other certificates and no lab cases.
              </p>
            ) : null}
            {others.map((o) => (
              <div key={o.disCerId} className="rounded-2xl border border-white bg-white p-3 shadow-sm">
                <p className="font-mono text-[10px] font-black text-slate-700">
                  {o.disCerNo ?? o.disCerId}
                  {o.disCerDate ? <span className="text-slate-400"> · {o.disCerDate}</span> : null}
                </p>
                {(Object.keys({ diagnosis: 1, complaints: 1, pastHistory: 1, investigations: 1 }) as (keyof EmrBlock)[]).map((k) =>
                  o.emr[k].length > 0 ? (
                    <div key={k} className="mt-1.5">
                      <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">
                        {EMR_LISTS.find((l) => l.key === k)?.label} ({o.emr[k].length})
                      </p>
                      <ol className="mt-0.5 list-decimal space-y-0.5 pl-5 text-[11px] font-semibold text-slate-600">
                        {o.emr[k].map((l, i) => (
                          <li key={i} className="break-words">{l}</li>
                        ))}
                      </ol>
                    </div>
                  ) : null
                )}
                <Link
                  href={`/discharge/${encodeURIComponent(o.disCerId)}`}
                  className="mt-2 inline-block text-[10px] font-black text-sky-700 hover:underline"
                >
                  Open certificate →
                </Link>
              </div>
            ))}
            {labs.map((c) => (
              <div key={c.caseId} className="rounded-2xl border border-white bg-white p-3 shadow-sm">
                <p className="font-mono text-[10px] font-black text-slate-700">
                  {c.caseNo ?? c.caseId}
                  {c.caseDate ? <span className="text-slate-400"> · {c.caseDate}</span> : null}
                  <span className="ml-1 rounded bg-violet-100 px-1.5 py-0.5 font-sans text-[9px] font-black uppercase text-violet-700">
                    lab case
                  </span>
                </p>
                <p className="mt-1 break-words text-[11px] font-semibold text-slate-600">{c.tests.join(' · ')}</p>
              </div>
            ))}
            <Link
              href={`/discharge/${enc}/advice`}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-dashed border-sky-300 bg-white px-3.5 py-2 text-[11px] font-black text-sky-700 transition-all hover:bg-sky-50"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Copy from linked records in Advice
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  )
}

function Fact({
  icon,
  label,
  value,
  mono,
}: {
  icon: React.ReactNode
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-slate-50 px-3 py-2">
      <span className="text-slate-400">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[9px] font-black uppercase tracking-wider text-slate-400">{label}</span>
        <span className={`block truncate text-[11px] font-black text-slate-700 ${mono ? 'font-mono' : ''}`}>{value}</span>
      </span>
    </div>
  )
}
