import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { catalogScope, legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/health-card-plans` - health card plans available for
 * request in the patient portal (`/patient` "My Cards" tab). Same master rows
 * as the staff `/cards/health-plans` screen, active plans only, cheapest
 * first. Hospital-scoped via `?hospital_id` (defaults to the patient's home
 * hospital): this hospital's plans plus platform-shared entries. Public route
 * (portal session only, no hospital login).
 */
export async function GET(request: Request) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const requested = Number(new URL(request.url).searchParams.get('hospital_id'))
  const hospitalId = await resolveCatalogHospital(
    session,
    Number.isInteger(requested) && requested > 0 ? requested : null
  )

  try {
    const rows = await (prisma as any).health_card_plans.findMany({
      where: { is_active: 1, ...catalogScope(hospitalId, await legacyCatalogBelongsTo(hospitalId)) },
      orderBy: { card_price: 'asc' },
    })
    return NextResponse.json({
      success: true,
      plans: rows.map((p: any) => ({
        id: p.id,
        plan_code: p.plan_code,
        plan_name: p.plan_name,
        card_price: p.card_price,
        renewal_price: p.renewal_price,
        validity_months: p.validity_months ?? 12,
        max_members_allowed: p.max_members_allowed ?? 4,
        annual_coverage_limit: p.annual_coverage_limit,
        opd_discount_percent: p.opd_discount_percent,
        ipd_bed_discount_percent: p.ipd_bed_discount_percent,
        ipd_service_discount_percent: p.ipd_service_discount_percent,
        diagnostic_discount_percent: p.diagnostic_discount_percent,
        pharmacy_discount_percent: p.pharmacy_discount_percent,
        free_doctor_visits: p.free_doctor_visits ?? 0,
        free_tests_included: p.free_tests_included,
        description: p.description,
      })),
    })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not load health plans' }, { status: 500 })
  }
}
