import { Suspense } from 'react'
import { AdmissionFormShell } from '@/components/admission-form-shell'

export default async function PatientRegistrationDetailByIdPage({
  params,
}: {
  params: Promise<{ id: string[] }>
}) {
  const { id } = await params
  const admissionId = (id ?? []).map((part) => decodeURIComponent(part)).join('/')

  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading admission…</div>}>
      <AdmissionFormShell initialAdmissionId={admissionId} />
    </Suspense>
  )
}
