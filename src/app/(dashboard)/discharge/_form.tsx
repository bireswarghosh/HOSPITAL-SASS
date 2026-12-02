'use client'

/**
 * The discharge certificate form, shared by `/discharge/add` and
 * `/discharge/[id]/edit` (legacy `DischargeDetails.jsx`).
 *
 * Two things differ from legacy and both are deliberate:
 *
 *  - Only the four text blocks the print certificate actually shows are
 *    editable. The other single-letter columns (A, B, D, N, M, O, P, Q, Diet)
 *    carry data on 11,005 older rows but are read by no page in either
 *    codebase, so a form that edited them would look supported and quietly
 *    blank them.
 *  - Edit sends only the fields the user touched. Legacy's PUT sent the whole
 *    form, so a block the user never scrolled to was written back as empty.
 */

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  BedDouble,
  CalendarDays,
  Check,
  ClipboardList,
  DoorOpen,
  FlaskConical,
  Loader2,
  Save,
  Search,
  Stethoscope,
  UserPlus,
  X,
} from 'lucide-react'
import { DISCHARGE_TYPES, isFinalDischarge } from '@/lib/discharge'
import { DischargeHero, DischargeSteps, DischargeTypeBadge, SexText, filterLabel, fmtDate, inputCls, initialsOf, toneFor } from './_components'
import type { Certificate } from './_cert'
import { useCertificate } from './_cert'

type Admission = {
  AdmitionId: string
  AdmitionNo?: string | null
  PatientName?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  PhoneNo?: string | null
  Bed?: string | null
  DepartmentName?: string | null
  Status?: string | null
}

export type FormState = {
  AdmitionId: string
  DisCerDate: string
  DisCerTime: string
  DiscType: string
  Remarks: string
  significantFindings: string
  investigationResults: string
  conditionAtDischarge: string
  followUp: string
}

const emptyForm = (): FormState => {
  const d = new Date()
  return {
    AdmitionId: '',
    DisCerDate: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    DisCerTime: '',
    DiscType: '0',
    Remarks: '',
    significantFindings: '',
    investigationResults: '',
    conditionAtDischarge: '',
    followUp: '',
  }
}

function todayLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function readJson(res: Response) {
  const text = await res.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return { success: false, message: 'Unexpected response from the server' }
  }
}

/** Discharge time is a free string in the database (legacy sends "12:00PM"). */
function normaliseTime(v: string): string {
  const s = v.trim()
  if (!s) return ''
  const ampm = /am|pm/i
  if (ampm.test(s)) {
    const m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?$/i)
    if (m) {
      let h = Number(m[1]) % 12
      if (m[3].toLowerCase() === 'p') h += 12
      return `${String(h).padStart(2, '0')}:${(m[2] ?? '00').padStart(2, '0')}${m[3].toUpperCase()}`
    }
  }
  const hm = s.match(/^(\d{1,2})(?::(\d{2}))?$/)
  if (hm) {
    const h = Math.min(23, Number(hm[1]))
    return `${String(h).padStart(2, '0')}:${(hm[2] ?? '00').padStart(2, '0')}`
  }
  return s.slice(0, 10)
}

/** Edit mode seeds straight from the loaded certificate. */
function seedFrom(cert: Certificate): { form: FormState; picked: Admission } {
  return {
    form: {
      AdmitionId: cert.AdmitionId ?? '',
      DisCerDate: cert.DisCerDate ? String(cert.DisCerDate).slice(0, 10) : todayLocal(),
      DisCerTime: cert.DisCerTime ?? '',
      DiscType: String(cert.DiscType ?? 0),
      Remarks: cert.Remarks ?? '',
      significantFindings: cert.significantFindings ?? '',
      investigationResults: cert.investigationResults ?? '',
      conditionAtDischarge: cert.conditionAtDischarge ?? '',
      followUp: cert.followUp ?? '',
    },
    picked: {
      AdmitionId: cert.AdmitionId ?? '',
      PatientName: cert.PatientName,
      Age: cert.Age,
      AgeType: cert.AgeType,
      Sex: cert.Sex,
      PhoneNo: cert.PhoneNo,
      Bed: cert.Bed,
      DepartmentName: cert.DepartmentName,
    },
  }
}

export function CertificateForm({
  mode,
  cert,
  disCerId,
  onClose,
  onSaved,
  embedded,
}: {
  mode: 'add' | 'edit'
  /**
   * Present in edit mode. The caller only renders this once it has loaded, so
   * the form seeds from it on mount rather than re-seeding in an effect.
   */
  cert?: Certificate | null
  disCerId?: string
  /** Inside a popup: Close dismisses instead of routing to the register. */
  onClose?: () => void
  /** Inside a popup: called with the saved id instead of routing to it. */
  onSaved?: (id: string) => void
  /** Inside a popup: the wizard steps are hidden (they would navigate away). */
  embedded?: boolean
}) {
  const router = useRouter()
  const isEdit = mode === 'edit'
  const seed = isEdit && cert ? seedFrom(cert) : null

  const [form, setForm] = useState<FormState>(() => seed?.form ?? emptyForm())
  const [picked, setPicked] = useState<Admission | null>(() => seed?.picked ?? null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const [query, setQuery] = useState('')
  // Results are tagged with the term they answer, so a stale response cannot
  // be shown under a newer search box.
  const [results, setResults] = useState<{ term: string; hits: Admission[] }>({ term: '', hits: [] })
  const [searching, setSearching] = useState(false)
  const term = query.trim()
  const hits = !isEdit && term.length >= 2 && results.term === term ? results.hits : []

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setSaved(false)
    setForm((f) => ({ ...f, [k]: v }))
  }

  // Runs in a debounce timer rather than in the effect body, so the state
  // update belongs to the network, not to the render pass.
  useEffect(() => {
    if (isEdit || term.length < 2) return
    const t = setTimeout(async () => {
      setSearching(true)
      try {
        const params = new URLSearchParams({ search: term, limit: '25' })
        const j = await readJson(await fetch(`/api/admissions?${params.toString()}`))
        setResults({ term, hits: Array.isArray(j.data) ? j.data : [] })
      } catch {
        setResults({ term, hits: [] })
      } finally {
        setSearching(false)
      }
    }, 280)
    return () => clearTimeout(t)
  }, [term, isEdit])

  // Deep link (parity with the legacy admission-driven entry):
  // `/discharge/add?admissionId=<id>` preselects that admission, e.g. from
  // PatientWiseDueDetails. Runs once on mount in add mode.
  useEffect(() => {
    if (isEdit) return
    let id = ''
    try {
      id = new URLSearchParams(window.location.search).get('admissionId')?.trim() ?? ''
    } catch {
      return
    }
    if (!id) return
    ;(async () => {
      try {
        const params = new URLSearchParams({ search: id, limit: '5' })
        const j = await readJson(await fetch(`/api/admissions?${params.toString()}`))
        const hits: Admission[] = Array.isArray(j.data) ? j.data : []
        const hit = hits.find((h) => h.AdmitionId === id) ?? hits[0]
        if (hit) {
          setForm((f) => ({ ...f, AdmitionId: hit.AdmitionId }))
          setPicked(hit)
        }
      } catch {
        // The admission picker still works by hand.
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const patient = picked
  const typeNum = Number(form.DiscType)
  const final = isFinalDischarge(typeNum)
  const missingAdmission = !isEdit && !form.AdmitionId

  const warnings = useMemo(() => {
    const out: string[] = []
    if (!form.significantFindings.trim()) out.push('Significant findings are empty - the certificate prints an empty section.')
    if (!form.conditionAtDischarge.trim()) out.push('Condition at discharge is empty.')
    if (final && form.significantFindings.trim() && !form.significantFindings.trim().endsWith('.')) {
      out.push('Significant findings does not end with a full stop.')
    }
    return out
  }, [form.significantFindings, form.conditionAtDischarge, final])

  const save = async () => {
    setError(null)
    if (missingAdmission) {
      setError('Choose the admission this discharge belongs to.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        AdmitionId: form.AdmitionId,
        DisCerDate: form.DisCerDate,
        DisCerTime: normaliseTime(form.DisCerTime),
        DiscType: typeNum,
        Remarks: form.Remarks.trim(),
        significantFindings: form.significantFindings.trim(),
        investigationResults: form.investigationResults.trim(),
        conditionAtDischarge: form.conditionAtDischarge.trim(),
        followUp: form.followUp.trim(),
      }
      const res = await fetch(isEdit ? `/api/discert/${encodeURIComponent(disCerId ?? '')}` : '/api/discert', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const j = await readJson(res)
      if (!res.ok || !j.success) {
        setError(j.message ?? 'The certificate could not be saved.')
        return
      }
      setSaved(true)
      const id = isEdit ? (disCerId ?? '') : String(j.data?.DisCerId ?? '')
      // The print certificate and the advice editor both want a real record,
      // so the next screen is the summary rather than an empty form again.
      // Inside a popup the caller takes over (close + reload the register).
      if (onSaved) {
        onSaved(id)
      } else {
        router.push(id ? `/discharge/${encodeURIComponent(id)}` : '/discharge')
        router.refresh()
      }
    } catch {
      setError('Network error while saving. The certificate was not changed.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex min-h-full flex-col gap-4 p-4 lg:p-6">
      {embedded ? null : (
        <DischargeSteps disCerId={isEdit ? disCerId : undefined} active={isEdit ? 'edit' : 'list'} />
      )}
      <DischargeHero
        eyebrow={isEdit ? 'Amend a certificate' : 'New medical record'}
        title={isEdit ? 'Edit Discharge' : 'Add Discharge'}
        icon={isEdit ? <ClipboardList className="h-5 w-5" /> : <DoorOpen className="h-5 w-5" />}
        subtitle={
          isEdit ? (
            <span className="font-mono">
              {cert?.DisCerNo ?? disCerId} · {cert?.PatientName ?? 'Unknown patient'}
            </span>
          ) : (
            'The discharge number is allocated automatically from the financial year sequence'
          )
        }
      >
        <button
          type="button"
          onClick={() => (onClose ? onClose() : router.push('/discharge'))}
          className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-3.5 text-[11px] font-black text-white transition-all hover:bg-white/20"
        >
          <X className="h-3.5 w-3.5" /> {onClose ? 'Close' : 'Cancel'}
        </button>
      </DischargeHero>

      {error ? (
        <div className="rise-in flex items-start gap-2 rounded-2xl bg-rose-50 px-4 py-2.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Left: patient + certificate fields */}
        <div className="flex flex-col gap-4">
          {/* Admission */}
          <section className="rounded-3xl border border-white bg-white p-4 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]">
            <h2 className="mb-3 flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.1em] text-slate-500">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-white">
                <UserPlus className="h-3.5 w-3.5" />
              </span>
              Patient and admission
            </h2>

            {isEdit ? (
              <ReadOnlyPatient patient={patient} />
            ) : (
              <div className="flex flex-col gap-2">
                <label className={filterLabel}>Search by name, phone, admission no or id</label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    className={`${inputCls} pl-10`}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Start typing a name or admission number"
                    autoComplete="off"
                  />
                  {searching ? (
                    <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-amber-500" />
                  ) : null}
                </div>

                {picked ? (
                  <div className="rise-in mt-1 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-black text-white shadow-sm ${toneFor(
                        picked.AdmitionId
                      )}`}
                    >
                      {initialsOf(picked.PatientName)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-black text-slate-800">
                        {picked.PatientName ?? 'Unnamed patient'}
                      </span>
                      <span className="block text-[10px] font-semibold text-slate-500">
                        {picked.Age ?? '-'} {picked.AgeType ?? ''} · <SexText sex={picked.Sex} /> ·{' '}
                        {picked.PhoneNo ?? 'no phone'}
                      </span>
                    </span>
                    <span className="rounded-lg bg-white px-2 py-1 font-mono text-[10px] font-black text-emerald-700 ring-1 ring-emerald-200">
                      {picked.AdmitionId}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPicked(null)
                        setForm((f) => ({ ...f, AdmitionId: '' }))
                        setQuery('')
                      }}
                      className="rounded-lg p-1 text-emerald-600 transition-all hover:bg-emerald-100"
                      title="Choose a different admission"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : hits.length > 0 ? (
                  <div className="scroll-warm mt-1 max-h-64 overflow-auto rounded-2xl border border-slate-100">
                    {hits.map((h) => (
                      <button
                        key={h.AdmitionId}
                        type="button"
                        onClick={() => {
                          setPicked(h)
                          setForm((f) => ({ ...f, AdmitionId: h.AdmitionId }))
                          setResults({ term, hits: [] })
                        }}
                        className="flex w-full items-center gap-3 border-b border-slate-100 px-3 py-2 text-left transition-colors last:border-0 hover:bg-amber-50"
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-[10px] font-black text-white ${toneFor(
                            h.AdmitionId
                          )}`}
                        >
                          {initialsOf(h.PatientName)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[11px] font-black text-slate-800">
                            {h.PatientName ?? 'Unnamed patient'}
                          </span>
                          <span className="block text-[10px] font-semibold text-slate-400">
                            {h.Age ?? '-'} {h.AgeType ?? ''} · <SexText sex={h.Sex} /> · {h.Bed || 'no bed'} ·{' '}
                            {h.DepartmentName || 'no department'}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] font-black text-indigo-600">
                          {h.AdmitionNo || h.AdmitionId}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : query.trim().length >= 2 && !searching ? (
                  <p className="rounded-2xl bg-slate-50 px-3 py-2 text-[10px] font-semibold text-slate-400">
                    No admission matches “{query.trim()}”.
                  </p>
                ) : null}
              </div>
            )}
          </section>

          {/* Header fields */}
          <section className="rounded-3xl border border-white bg-white p-4 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]">
            <h2 className="mb-3 flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.1em] text-slate-500">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-white">
                <CalendarDays className="h-3.5 w-3.5" />
              </span>
              Certificate details
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={filterLabel} htmlFor="dcd">Discharge date</label>
                <input
                  id="dcd"
                  type="date"
                  className={`${inputCls} tabular-nums`}
                  value={form.DisCerDate}
                  onChange={(e) => set('DisCerDate', e.target.value)}
                />
              </div>
              <div>
                <label className={filterLabel} htmlFor="dct">Discharge time</label>
                <input
                  id="dct"
                  className={`${inputCls} font-mono`}
                  value={form.DisCerTime}
                  onChange={(e) => set('DisCerTime', e.target.value)}
                  placeholder="e.g. 12:00PM"
                  maxLength={10}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={filterLabel}>Type of discharge</label>
                <div className="flex flex-wrap gap-1.5">
                  {DISCHARGE_TYPES.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => set('DiscType', String(t.value))}
                      className={`rounded-xl px-2.5 py-1.5 text-[10px] font-black transition-all ${
                        form.DiscType === String(t.value)
                          ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {final ? (
                  <p className="mt-2 flex items-start gap-1.5 text-[10px] font-semibold text-rose-600">
                    <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
                    {typeNum === 3
                      ? 'Expired ends the admission rather than releasing the bed to another patient.'
                      : 'Left against advice. The bed stays blocked until the patient physically leaves.'}
                  </p>
                ) : null}
              </div>
              <div className="sm:col-span-2">
                <label className={filterLabel} htmlFor="rem">Remarks</label>
                <textarea
                  id="rem"
                  rows={2}
                  className="w-full resize-y rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-[11px] font-semibold text-slate-700 outline-none transition-all placeholder:text-slate-300 focus:border-amber-400 focus:ring-4 focus:ring-amber-100"
                  value={form.Remarks}
                  onChange={(e) => set('Remarks', e.target.value)}
                  placeholder="Anything the certificate should carry above the signed section"
                  maxLength={100}
                />
              </div>
            </div>
          </section>

          {/* The four printed blocks */}
          <Block
            tone="amber"
            icon={<Stethoscope className="h-3.5 w-3.5" />}
            title="Significant findings"
            hint="Column G on the printed certificate. Clinical picture at the time of discharge."
            value={form.significantFindings}
            onChange={(v) => set('significantFindings', v)}
            rows={7}
          />
          <Block
            tone="sky"
            icon={<FlaskConical className="h-3.5 w-3.5" />}
            title="Investigation results"
            hint="Column C. Reports and values, one per line."
            value={form.investigationResults}
            onChange={(v) => set('investigationResults', v)}
            rows={6}
          />
          <Block
            tone="emerald"
            icon={<Check className="h-3.5 w-3.5" />}
            title="Condition at discharge"
            hint="Column F. How the patient is right now, not the admission diagnosis."
            value={form.conditionAtDischarge}
            onChange={(v) => set('conditionAtDischarge', v)}
            rows={4}
          />
          <Block
            tone="violet"
            icon={<CalendarDays className="h-3.5 w-3.5" />}
            title="Follow up and instructions"
            hint="Column E. Date and what to do about it, one line per item."
            value={form.followUp}
            onChange={(v) => set('followUp', v)}
            rows={4}
          />
        </div>

        {/* Right: preview and save */}
        <aside className="flex flex-col gap-3">
          <section className="sticky top-4 overflow-hidden rounded-3xl bg-[#0d0803] text-white shadow-[0_18px_50px_-24px_rgba(120,53,15,0.7)]">
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className="orb left-[-20%] top-[-60%] h-40 w-40 bg-amber-500/25" />
            </div>
            <div className="relative px-4 py-3.5">
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-300/80">Preview</p>
              <p className="mt-1 text-sm font-black leading-tight">
                {patient?.PatientName ?? 'No patient selected'}
              </p>
              <p className="mt-0.5 text-[10px] font-semibold text-amber-100/70">
                {isEdit ? (
                  <span className="font-mono">{cert?.DisCerNo ?? disCerId}</span>
                ) : (
                  'Number allocated on save'
                )}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <DischargeTypeBadge value={typeNum} />
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-black text-amber-100 ring-1 ring-white/15">
                  <CalendarDays className="h-3 w-3" />
                  {fmtDate(form.DisCerDate)}
                </span>
                {form.DisCerTime ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] font-black text-amber-100 ring-1 ring-white/15">
                    {form.DisCerTime}
                  </span>
                ) : null}
              </div>
              {patient?.Bed ? (
                <p className="mt-2 flex items-center gap-1 text-[10px] font-bold text-amber-200/80">
                  <BedDouble className="h-3 w-3" /> Bed {patient.Bed} · {patient.DepartmentName ?? 'no department'}
                </p>
              ) : null}
            </div>
            <div className="relative space-y-2 px-4 pb-4">
              <div className="grid grid-cols-2 gap-2 text-center">
                <Stat label="Findings" value={form.significantFindings.trim() ? 'Set' : 'Empty'} tone={form.significantFindings.trim() ? 'ok' : 'warn'} />
                <Stat label="Investigations" value={form.investigationResults.trim() ? 'Set' : 'Empty'} tone={form.investigationResults.trim() ? 'ok' : 'warn'} />
                <Stat label="Condition" value={form.conditionAtDischarge.trim() ? 'Set' : 'Empty'} tone={form.conditionAtDischarge.trim() ? 'ok' : 'warn'} />
                <Stat label="Follow up" value={form.followUp.trim() ? 'Set' : 'Empty'} tone={form.followUp.trim() ? 'ok' : 'warn'} />
              </div>
              <button
                type="button"
                onClick={save}
                disabled={saving || missingAdmission}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-[11px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {isEdit ? 'Save changes' : 'Create certificate'}
              </button>
              {saved ? (
                <p className="text-center text-[10px] font-bold text-emerald-300">Saved. Opening the summary…</p>
              ) : null}
            </div>
          </section>

          {warnings.length > 0 ? (
            <section className="rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200">
              <p className="mb-1 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-700">
                <AlertTriangle className="h-3 w-3" /> Before you print
              </p>
              <ul className="space-y-1">
                {warnings.map((w) => (
                  <li key={w} className="text-[10px] font-semibold text-amber-800">
                    {w}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone: 'ok' | 'warn' }) {
  return (
    <div className="rounded-xl bg-white/10 px-2 py-1.5 ring-1 ring-white/10">
      <p className="truncate text-[9px] font-black uppercase tracking-wider text-amber-200/70">{label}</p>
      <p className={`text-[11px] font-black ${tone === 'ok' ? 'text-emerald-300' : 'text-amber-300'}`}>{value}</p>
    </div>
  )
}

function ReadOnlyPatient({ patient }: { patient: Admission | Certificate | null }) {
  if (!patient || !('AdmitionId' in patient)) {
    return (
      <p className="rounded-2xl bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-700">
        This certificate is not linked to an admission. The patient details below stay empty until it is.
      </p>
    )
  }
  const admId = patient.AdmitionId ?? ''
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-black text-white shadow-sm ${toneFor(
          admId
        )}`}
      >
        {initialsOf(patient.PatientName)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-black text-slate-800">{patient.PatientName ?? 'Unnamed patient'}</span>
        <span className="block text-[10px] font-semibold text-slate-500">
          {patient.Age ?? '-'} {patient.AgeType ?? ''} · <SexText sex={patient.Sex} /> · {patient.PhoneNo ?? 'no phone'}
        </span>
      </span>
      <span className="rounded-lg bg-white px-2 py-1 font-mono text-[10px] font-black text-slate-600 ring-1 ring-slate-200">
        {admId || 'no admission'}
      </span>
    </div>
  )
}

const BLOCK_TONE: Record<string, { bar: string; icon: string }> = {
  amber: { bar: 'from-amber-400 to-orange-500', icon: 'bg-amber-50 text-amber-600' },
  sky: { bar: 'from-sky-400 to-blue-500', icon: 'bg-sky-50 text-sky-600' },
  emerald: { bar: 'from-emerald-400 to-teal-500', icon: 'bg-emerald-50 text-emerald-600' },
  violet: { bar: 'from-violet-400 to-purple-500', icon: 'bg-violet-50 text-violet-600' },
}

function Block({
  title,
  hint,
  value,
  onChange,
  rows,
  tone = 'amber',
  icon,
}: {
  title: string
  hint: string
  value: string
  onChange: (v: string) => void
  rows: number
  tone?: 'amber' | 'sky' | 'emerald' | 'violet'
  icon: React.ReactNode
}) {
  const t = BLOCK_TONE[tone]
  return (
    <section className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]">
      <div className={`h-1 w-full bg-gradient-to-r ${t.bar}`} />
      <div className="p-4">
        <div className="mb-2 flex items-start gap-2">
          <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${t.icon}`}>{icon}</span>
          <span className="min-w-0">
            <span className="block text-[11px] font-black uppercase tracking-[0.1em] text-slate-600">{title}</span>
            <span className="block text-[10px] font-semibold text-slate-400">{hint}</span>
          </span>
        </div>
        <textarea
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`Nothing recorded yet`}
          className="w-full resize-y rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-[11px] font-semibold leading-relaxed text-slate-700 outline-none transition-all placeholder:font-medium placeholder:text-slate-300 focus:border-amber-400 focus:ring-4 focus:ring-amber-100"
        />
      </div>
    </section>
  )
}

/**
 * Edit loader for popups: fetches the certificate, then renders the shared
 * form. The route page (`[id]/edit`) does the same inline.
 */
export function EditCertificate({
  disCerId,
  onClose,
  onSaved,
}: {
  disCerId: string
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const { cert, error, loading } = useCertificate(disCerId)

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
          <p className="mt-2 text-xs font-black text-rose-700">{error ?? 'Certificate not found'}</p>
          <button
            type="button"
            onClick={onClose}
            className="mt-3 rounded-xl bg-rose-600 px-3 py-1.5 text-[10px] font-black text-white"
          >
            Close
          </button>
        </div>
      </div>
    )
  }

  return (
    <CertificateForm
      mode="edit"
      cert={cert}
      disCerId={disCerId}
      embedded
      onClose={onClose}
      onSaved={onSaved}
    />
  )
}
