/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

type Ctx = { params: Promise<{ identifier: string }> }

/**
 * `GET /api/v1/loyalty/account/[identifier]` - one loyalty wallet and its
 * ledger.
 *
 * `identifier` can be a card number or a phone number, matching the legacy
 * `/loyalty/account/:identifier` endpoint. Returns up to 500 ledger rows plus
 * the active programme settings.
 */
export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const session = await getHospitalSession()
    if (!session) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    }

    const { identifier: rawIdentifier } = await params
    const identifier = decodeURIComponent(rawIdentifier || '').trim()
    if (!identifier) {
      return NextResponse.json({ success: false, message: 'Identifier required' }, { status: 400 })
    }

    const account = await (prisma as any).loyalty_accounts.findFirst({
      where: {
        hospital_id: session.hospitalId,
        OR: [{ card_number: identifier }, { phone_no: identifier }],
      },
    })

    if (!account) {
      return NextResponse.json(
        { success: false, message: 'Loyalty account not found' },
        { status: 404 }
      )
    }

    const [ledger, settings] = await Promise.all([
      (prisma as any).loyalty_ledger.findMany({
        where: { loyalty_account_id: account.id, hospital_id: session.hospitalId },
        orderBy: { id: 'desc' },
        take: 500,
      }),
      prisma.loyalty_settings.findFirst({
        where: { hospital_id: session.hospitalId },
        orderBy: { id: 'desc' },
      }),
    ])

    return NextResponse.json({
      success: true,
      account,
      ledger,
      settings: settings ?? null,
    })
  } catch (error: any) {
    console.error('Error fetching loyalty account:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to fetch account' },
      { status: 500 }
    )
  }
}
