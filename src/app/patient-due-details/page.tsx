import { redirect } from 'next/navigation'

/**
 * The full IPD patient-wise due screen lives at `/PatientWiseDueDetails`
 * (legacy route name). Keep the old kebab-case link working.
 */
export default function PatientDueDetailsRedirect() {
  redirect('/PatientWiseDueDetails')
}
