import { Suspense } from 'react'
import { AdmissionFormShell } from '@/components/admission-form-shell'

export default function AdmissionRegPage() {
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
