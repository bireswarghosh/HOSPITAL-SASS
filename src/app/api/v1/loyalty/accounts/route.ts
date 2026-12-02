/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

// Helper: Generate unique loyalty card number (same format as the legacy API).
function generateCardNumber() {
  const dateStr = new Date().toISOString().slice(0, 7).replace('-', '')
  const randomNum = Math.floor(10000 + Math.random() * 90000)
  return `LHC-LP-${dateStr}-${randomNum}`
}

/**
 * `GET /api/v1/loyalty/accounts` - list loyalty accounts (cards) for the signed-in hospital.
 *
 * Staff session required; supports search/paging like the cards screen. The
 * search term can arrive as `query` (legacy React client) or `search`.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const search = searchParams.get('query') ?? searchParams.get('search') ?? ''
    const page = Math.max(1, parseInt(searchParams.get('page') || '1') || 1)
    const limit = Math.max(1, parseInt(searchParams.get('limit') || '20') || 20)
    const skip = (page - 1) * limit

    const where: any = { hospital_id: session.hospitalId }
    if (search.trim()) {
      const pattern = search.trim()
      where.OR = [
        { phone_no: { contains: pattern, mode: 'insensitive' } },
        { card_number: { contains: pattern, mode: 'insensitive' } },
        { patient_name: { contains: pattern, mode: 'insensitive' } },
        { patient_registration_id: { contains: pattern, mode: 'insensitive' } },
      ]
    }

    const [accounts, total] = await Promise.all([
      (prisma as any).loyalty_accounts.findMany({
        where,
        orderBy: { id: 'desc' },
        skip,
        take: limit,
      }),
      (prisma as any).loyalty_accounts.count({ where }),
    ])

    // Return both the legacy (`accounts` / `total`) and newer (`data` / `count`)
    // envelopes so every screen can consume the same response.
    return NextResponse.json({
      success: true,
      accounts,
      total,
      page,
      limit,
      data: accounts,
      count: total,
    })
  } catch (error: any) {
    console.error('Error searching loyalty accounts:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to search accounts' },
      { status: 500 }
    )
  }
}

/**
 * `POST /api/v1/loyalty/accounts` - open a loyalty account.
 *
 * Staff session required. Card number and tier are derived server-side from the
 * hospital's loyalty settings. Mirrors the legacy register endpoint: duplicate
 * phone numbers are rejected and the welcome bonus is logged in the ledger.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

    const body = await req.json()
    const {
      patient_name,
      phone_no,
      patient_registration_id = null,
      custom_card_number = null,
      initial_points = 0,
    } = body

    const trimmedName = patient_name ? String(patient_name).trim() : ''
    const trimmedPhone = phone_no ? String(phone_no).trim() : ''
    const cleanRegId =
      patient_registration_id && String(patient_registration_id).trim()
        ? String(patient_registration_id).trim()
        : null
    const bonusPoints = Math.max(0, parseFloat(initial_points) || 0)

    if (!trimmedName || !trimmedPhone) {
      return NextResponse.json(
        { success: false, message: 'Patient name and phone number are required' },
        { status: 400 }
      )
    }

    // Check if phone number already registered for this hospital.
    const existing = await (prisma as any).loyalty_accounts.findFirst({
      where: { phone_no: trimmedPhone, hospital_id: session.hospitalId },
    })
    if (existing) {
      return NextResponse.json(
        {
          success: false,
          message: `A loyalty card (${existing.card_number}) is already registered with phone number ${trimmedPhone}`,
          account: existing,
        },
        { status: 400 }
      )
    }

    let cardNumber = custom_card_number
      ? String(custom_card_number).trim()
      : generateCardNumber()

    // Ensure card number uniqueness.
    const cardCheck = await (prisma as any).loyalty_accounts.findFirst({
      where: { card_number: cardNumber },
      select: { id: true },
    })
    if (cardCheck) cardNumber = generateCardNumber()

    const account = await prisma.$transaction(async (tx) => {
      const created = await tx.loyalty_accounts.create({
        data: {
          card_number: cardNumber,
          patient_name: trimmedName,
          phone_no: trimmedPhone,
          patient_registration_id: cleanRegId,
          hospital_id: session.hospitalId,
          current_points_balance: bonusPoints,
          lifetime_points_earned: bonusPoints,
          // Legacy registration always starts every member on SILVER.
          current_tier: 'SILVER',
          status: 'ACTIVE',
        },
      })

      if (bonusPoints > 0) {
        await tx.loyalty_ledger.create({
          data: {
            loyalty_account_id: created.id,
            card_number: created.card_number,
            transaction_type: 'ADMIN_ADJUST',
            points: bonusPoints,
            balance_before: 0,
            balance_after: bonusPoints,
            bill_source: 'MANUAL',
            bill_no: null,
            bill_amount: 0,
            remarks: 'Welcome Bonus Points',
            created_by: session.userName || 'Admin',
            hospital_id: session.hospitalId,
          },
        })
      }

      return created
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Loyalty account registered successfully',
        card_number: account.card_number,
        account_id: account.id,
        data: account,
      },
      { status: 201 }
    )
  } catch (error: any) {
    console.error('Error registering loyalty account:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to register loyalty account' },
      { status: 500 }
    )
  }
}
