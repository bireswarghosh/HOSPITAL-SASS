/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/** Parse the JSON screenings list stored in `free_tests_included`. */
function parseFreeTests(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v))
  if (typeof value !== 'string' || !value.trim()) return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : []
  } catch {
    return []
  }
}

/**
 * `GET /api/v1/health-cards/plans` - health card plans for the signed-in hospital.
 *
 * Staff session required. The legacy admin screen calls
 * `?includeInactive=true` and reads `plans`; `free_tests_included` is returned
 * as an array, exactly like the production controller.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const includeInactive = searchParams.get('includeInactive') === 'true'

    const plans = await (prisma as any).health_card_plans.findMany({
      where: {
        hospital_id: session.hospitalId,
        ...(includeInactive ? {} : { is_active: 1 }),
      },
      orderBy: { card_price: 'asc' },
    })

    const formatted = plans.map((plan: any) => ({
      ...plan,
      free_tests_included: parseFreeTests(plan.free_tests_included),
    }))

    return NextResponse.json({ success: true, plans: formatted, data: formatted })
  } catch (error: any) {
    console.error('Error fetching health card plans:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to fetch plans' },
      { status: 500 }
    )
  }
}

/**
 * `POST /api/v1/health-cards/plans` - create a health card plan.
 *
 * Staff session required. Mirrors the legacy validations: plan code and name
 * are required, prices must be numeric, and plan codes are unique.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

    const body = await req.json()
    const {
      plan_code,
      plan_name,
      card_price,
      renewal_price,
      validity_months = 12,
      max_members_allowed = 4,
      annual_coverage_limit = 0,
      opd_discount_percent = 20,
      ipd_bed_discount_percent = 15,
      ipd_service_discount_percent = 10,
      diagnostic_discount_percent = 25,
      pharmacy_discount_percent = 10,
      free_doctor_visits = 2,
      free_tests_included = [],
      description = '',
      terms_and_conditions = '',
    } = body

    const cleanCode = plan_code ? String(plan_code).trim() : ''
    const cleanName = plan_name ? String(plan_name).trim() : ''
    const parsedCardPrice = parseFloat(card_price)
    const parsedRenewalPrice = parseFloat(renewal_price)

    if (!cleanCode || !cleanName || isNaN(parsedCardPrice) || isNaN(parsedRenewalPrice)) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Plan code, name, valid card price, and valid renewal price are required',
        },
        { status: 400 }
      )
    }

    // plan_code is globally unique in the database; check before inserting so
    // the caller gets the legacy message instead of a Prisma error.
    const existing = await (prisma as any).health_card_plans.findFirst({
      where: { plan_code: cleanCode },
      select: { id: true },
    })
    if (existing) {
      return NextResponse.json(
        {
          success: false,
          message: `Plan with code "${cleanCode}" already exists. Please choose a different plan code.`,
        },
        { status: 400 }
      )
    }

    const freeTestsJson = JSON.stringify(
      Array.isArray(free_tests_included) ? free_tests_included : []
    )

    const plan = await (prisma as any).health_card_plans.create({
      data: {
        hospital_id: session.hospitalId,
        plan_code: cleanCode,
        plan_name: cleanName,
        card_price: parsedCardPrice,
        renewal_price: parsedRenewalPrice,
        validity_months: parseInt(validity_months) || 12,
        max_members_allowed: parseInt(max_members_allowed) || 4,
        annual_coverage_limit: parseFloat(annual_coverage_limit) || 0,
        opd_discount_percent: parseFloat(opd_discount_percent) || 0,
        ipd_bed_discount_percent: parseFloat(ipd_bed_discount_percent) || 0,
        ipd_service_discount_percent: parseFloat(ipd_service_discount_percent) || 0,
        diagnostic_discount_percent: parseFloat(diagnostic_discount_percent) || 0,
        pharmacy_discount_percent: parseFloat(pharmacy_discount_percent) || 0,
        free_doctor_visits: parseInt(free_doctor_visits) || 0,
        free_tests_included: freeTestsJson,
        description: description ? String(description).trim() : '',
        terms_and_conditions: terms_and_conditions
          ? String(terms_and_conditions).trim()
          : '',
        is_active: 1,
      },
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Health card plan created successfully',
        plan_id: plan.id,
        data: plan,
      },
      { status: 201 }
    )
  } catch (error: any) {
    console.error('Error creating plan:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to create plan' },
      { status: 500 }
    )
  }
}
