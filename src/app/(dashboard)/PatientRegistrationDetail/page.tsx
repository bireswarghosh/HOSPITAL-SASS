import { Suspense } from 'react'
import { AdmissionFormShell } from '@/components/admission-form-shell'

/**
 * Patient registration / admission detail.
 *
 * Shares the admission form shell with `/admissionreg`, so both routes show the
 * same chrome as the "Patient Admission — New" popup: emerald header with the
 * actions, light form body, and a scrollbar only when the form overflows.
 */
export default function PatientRegistrationDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-400">
          Loading admission…
        </div>
      }
    >
      <AdmissionFormShell />
    </Suspense>
  )
}
