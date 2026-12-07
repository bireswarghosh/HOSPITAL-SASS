'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { PatientAdmissionForm, type AdmissionFormApi } from '@/components/patient-admission-form'

/**
 * Shared chrome for the admission form pages (`/admissionreg` and
 * `/PatientRegistrationDetail`).
 *
 * Mirrors the "Patient Admission — New" popup: a dark emerald header with the
 * Edit / Save / Undo / Print actions, then the form body in its light
 * `embedded` theme. The card is sized to the viewport and the form's own
 * scroll container (`.theme-scroll`) takes over, so a scrollbar appears only
 * when the form is actually taller than the card.
 */
export function AdmissionFormShell({
  backHref = '/PatientRegistrationList',
  initialAdmissionId,
}: {
  backHref?: string
  initialAdmissionId?: string
}) {
  const [formApi, setFormApi] = useState<AdmissionFormApi | null>(null)
  const params = useSearchParams()
  const admissionId = initialAdmissionId || params.get('admissionId') || ''
  const hasRegistration = Boolean(admissionId || params.get('registrationId'))
  const viewing = params.get('mode') === 'view'
  const label = viewing ? 'View' : hasRegistration ? 'Edit' : 'New'

  return (
    <div className="rise-in flex h-[calc(100vh-82px)] w-full flex-col overflow-hidden rounded-2xl border border-white/60 bg-white/70 shadow-[0_24px_60px_-30px_rgba(15,23,42,0.5)] ring-1 ring-slate-900/5 backdrop-blur-xl lg:h-[calc(100vh-102px)]">
      <div className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 overflow-hidden bg-gradient-to-r from-emerald-950 via-teal-900 to-emerald-900 px-4 py-2.5 text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(90deg, rgba(16,185,129,0.14), transparent 55%)' }}
        />
        <h2 className="relative flex min-w-0 items-center gap-2 text-sm font-black tracking-wide">
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 shrink-0" aria-hidden>
            <path d="M12 2a1 1 0 0 1 1 1v8h8a1 1 0 1 1 0 2h-8v8a1 1 0 1 1-2 0v-8H3a1 1 0 1 1 0-2h8V3a1 1 0 0 1 1-1z" />
          </svg>
          <span className="truncate">Patient Admission — {label}</span>
        </h2>
        <div className="relative flex flex-wrap items-center justify-end gap-2">
          <Link
            href={backHref}
            className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-white/25"
          >
            Back
          </Link>
          <button
            type="button"
            onClick={() => formApi?.setMode('edit')}
            disabled={!formApi || formApi.mode === 'create'}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              !formApi || formApi.mode === 'create'
                ? 'cursor-not-allowed bg-white/10 text-white/40'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => formApi?.save()}
            disabled={!formApi || formApi.saving || formApi.mode === 'view'}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              !formApi || formApi.saving || formApi.mode === 'view'
                ? 'cursor-not-allowed bg-white/10 text-white/40'
                : 'bg-emerald-500 text-white hover:bg-emerald-400'
            }`}
          >
            {formApi?.saving ? 'Saving...' : 'Save'}
          </button>
          <button
            type="button"
            onClick={() => formApi?.setMode('view')}
            disabled={!formApi || formApi.mode === 'create'}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              !formApi || formApi.mode === 'create'
                ? 'cursor-not-allowed bg-white/10 text-white/40'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            Undo
          </button>
          <button
            type="button"
            onClick={() => formApi?.print()}
            className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-white/25"
          >
            Print
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <PatientAdmissionForm
          embedded
          initialAdmissionId={initialAdmissionId || admissionId || undefined}
          onApiChange={setFormApi}
        />
      </div>
    </div>
  )
}
