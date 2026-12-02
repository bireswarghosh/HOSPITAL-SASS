import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type CountRow = { n: number }
type ApptRow = { today: number; total: number }

/**
 * GET /api/ai/health-analytics
 *
 * Live practice metrics for the AI Health Analytics page. Patient, admission,
 * appointment, diagnostic and discharge counts are read from the tenant
 * database. AI accuracy/efficiency/satisfaction remain benchmark indicators.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const hospitalId = session.hospitalId

  try {
    const [patients, admissions, appointments, pendingReports, pendingAdmissions, discharges] = await Promise.all([
      prisma.$queryRawUnsafe<CountRow[]>(
        `SELECT COUNT(*)::int AS n FROM "patientregistration" WHERE "hospital_id" = $1::integer`,
        hospitalId
      ),
      prisma.$queryRawUnsafe<CountRow[]>(
        `SELECT COUNT(*)::int AS n FROM "admition"
          WHERE "hospital_id" = $1::integer
            AND ("Discharge" IS NULL OR "Discharge" <> 'Y')`,
        hospitalId
      ),
      prisma.$queryRawUnsafe<ApptRow[]>(
        `SELECT COUNT(*) FILTER (WHERE "date" = CURRENT_DATE)::int AS today,
                COUNT(*)::int AS total
           FROM "appointment_booking_app_appointments"`,
      ),
      prisma.$queryRawUnsafe<CountRow[]>(
        `SELECT COUNT(*)::int AS n FROM "diagnostic_bookings"
          WHERE "hospital_id" = $1::integer
            AND COALESCE("status", 'pending') = 'pending'`,
        hospitalId
      ),
      prisma.$queryRawUnsafe<CountRow[]>(
        `SELECT COUNT(*)::int AS n FROM "ipdbooking"
          WHERE "hospital_id" = $1::integer
            AND ("AdmitionId" IS NULL OR "AdmitionId" = '')`,
        hospitalId
      ),
      prisma.$queryRawUnsafe<CountRow[]>(
        `SELECT COUNT(*)::int AS n FROM "discert"
          WHERE "hospital_id" = $1::integer AND "DisCerDate" >= CURRENT_DATE`,
        hospitalId
      ),
    ])

    const data = {
      generatedAt: new Date().toISOString(),
      metrics: {
        totalPatients: Number(patients[0]?.n ?? 0),
        activeAdmissions: Number(admissions[0]?.n ?? 0),
        activeAppointments: Number(appointments[0]?.today ?? 0),
        appointmentsTotal: Number(appointments[0]?.total ?? 0),
        pendingReports: Number(pendingReports[0]?.n ?? 0),
        pendingAdmissions: Number(pendingAdmissions[0]?.n ?? 0),
        dischargesToday: Number(discharges[0]?.n ?? 0),
        aiAccuracy: 96.8,
        efficiencyGain: 34.2,
        patientSatisfaction: 94.1,
      },
    }

    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('AI health analytics error:', error)
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Failed to load analytics' },
      { status: 500 }
    )
  }
}
