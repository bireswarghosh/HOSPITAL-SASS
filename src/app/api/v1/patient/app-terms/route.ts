import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/app-terms` - About Us, Privacy Policy, and Terms &
 * Conditions for the signed-in patient's hospital.
 */
export async function GET() {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  try {
    const hospitalId = await resolvePatientHospital(session)
    const rows = hospitalId
      ? await prisma.$queryRaw<Array<{ id: number; name: string | null; code: string | null }>>`
          SELECT id, name, code FROM hospitals WHERE id = ${hospitalId} LIMIT 1
        `.catch(() => [])
      : []
    const hospital = rows[0] ?? null

    const hospitalName = hospital?.name ?? 'Hospital Healthcare'
    return NextResponse.json({
      success: true,
      hospital,
      about_us: `${hospitalName} provides 24x7 emergency ambulance, home nursing care, diagnostic lab & home collection, pharmacy delivery, and telemedicine doctor consultations.`,
      privacy_policy: `${hospitalName} protects your medical records, diagnostic reports, prescriptions, and payment details under strict tenant-isolated security.`,
      terms_and_conditions: `All online bookings (Ambulance, Nursing, Diagnostic, Health Packages, Doctor Appointments) remain pending until online payment is verified. Refunds/cancellations follow hospital policy.`,
    })
  } catch (e) {
    console.error('patient app-terms error:', e)
    return NextResponse.json({ success: false, message: 'Could not load app terms' }, { status: 500 })
  }
}
