/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `PUT /api/v1/health-cards/plans/[id]` - update a health card plan.
 *
 * Staff session required. Supports a full edit or a partial patch (for example
 * `{ is_active: 0 }` from the Activate/Deactivate button). Fields that are not
 * present are left unchanged, matching the legacy `COALESCE` update.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getHospitalSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

    const { id } = await params
    const body = await req.json()

    const existing = await (prisma as any).health_card_plans.findFirst({
      where: { id: Number(id), hospital_id: session.hospitalId },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Plan not found' }, { status: 404 })
    }

    const data: Record<string, unknown> = {}
    const setIfPresent = (key: string, value: unknown, convert?: (v: unknown) => unknown) => {
      if (value === undefined || value === null) return
      data[key] = convert ? convert(value) : value
    }

    setIfPresent('plan_name', body.plan_name, (v) => String(v).trim())
    setIfPresent('card_price', body.card_price, (v) => parseFloat(String(v)) || 0)
    setIfPresent('renewal_price', body.renewal_price, (v) => parseFloat(String(v)) || 0)
    setIfPresent('validity_months', body.validity_months, (v) => parseInt(String(v)) || 12)
    setIfPresent('max_members_allowed', body.max_members_allowed, (v) => parseInt(String(v)) || 4)
    setIfPresent(
      'annual_coverage_limit',
      body.annual_coverage_limit,
      (v) => parseFloat(String(v)) || 0
    )
    setIfPresent('opd_discount_percent', body.opd_discount_percent, (v) => parseFloat(String(v)) || 0)
    setIfPresent(
      'ipd_bed_discount_percent',
      body.ipd_bed_discount_percent,
      (v) => parseFloat(String(v)) || 0
    )
    setIfPresent(
      'ipd_service_discount_percent',
      body.ipd_service_discount_percent,
      (v) => parseFloat(String(v)) || 0
    )
    setIfPresent(
      'diagnostic_discount_percent',
      body.diagnostic_discount_percent,
      (v) => parseFloat(String(v)) || 0
    )
    setIfPresent(
      'pharmacy_discount_percent',
      body.pharmacy_discount_percent,
      (v) => parseFloat(String(v)) || 0
    )
    setIfPresent('free_doctor_visits', body.free_doctor_visits, (v) => parseInt(String(v)) || 0)
    if (body.free_tests_included !== undefined) {
      data.free_tests_included = JSON.stringify(
        Array.isArray(body.free_tests_included) ? body.free_tests_included : []
      )
    }
    setIfPresent('description', body.description, (v) => String(v || '').trim())
    setIfPresent('terms_and_conditions', body.terms_and_conditions, (v) => String(v || '').trim())
    setIfPresent('is_active', body.is_active, (v) => (Number(v) ? 1 : 0))

    const plan = await (prisma as any).health_card_plans.update({
      where: { id: existing.id },
      data,
    })

    return NextResponse.json({ success: true, message: 'Plan updated successfully', data: plan })
  } catch (error: any) {
    console.error('Error updating plan:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to update plan' },
      { status: 500 }
    )
  }
}
