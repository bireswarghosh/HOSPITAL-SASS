import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import PatientPanelClient from './patient-panel-client'

export const dynamic = 'force-dynamic'

/**
 * The public patient portal (`/patient`). Guarded by the `patient_session`
 * cookie minted at `/patient-login` - hospital staff sessions cannot enter,
 * and every tab below reads only the signed-in patient's own rows.
 */
export default async function PatientPanelPage() {
  const session = await getPatientSession()
  if (!session) redirect('/patient-login')

  const patient = await prisma.appointment_booking_app_patient.findUnique({
    where: { id: session.patientId },
    select: {
      id: true,
      fullName: true,
      email: true,
      mobileNo: true,
      gender: true,
      bloodGroup: true,
      age: true,
      weight: true,
      image: true,
      createdAt: true,
    },
  })
  if (!patient) redirect('/patient-login')

  return (
    <PatientPanelClient
      initial={JSON.parse(JSON.stringify(patient))}
      impersonated={Boolean(session.impersonatedBy)}
    />
  )
}
