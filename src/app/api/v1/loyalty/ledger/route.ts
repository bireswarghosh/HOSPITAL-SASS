/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * Recent loyalty ledger (point transactions).
 * GET /api/v1/loyalty/ledger            → latest transactions
 * GET /api/v1/loyalty/ledger?account=3  → transactions for one account
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const limit = Math.min(parseInt(searchParams.get('limit') || '10') || 10, 50)
    const account = searchParams.get('account')

    if (account) {
      const owner = await prisma.loyalty_accounts.findFirst({
        where: { id: Number(account), hospital_id: session.hospitalId },
        select: { id: true },
      })
      if (!owner) return NextResponse.json({ success: false, message: 'Account not found' }, { status: 404 })
    }

    const where: any = { hospital_id: session.hospitalId }
    if (account) where.loyalty_account_id = Number(account)

    const rows = await prisma.loyalty_ledger.findMany({
      where,
      orderBy: { created_at: 'desc' },
      take: limit,
    })

    // The client's loyalty_ledger model has no relation to loyalty_accounts,
    // so resolve member names with a second cheap query.
    const ids = [...new Set(rows.map((r) => r.loyalty_account_id))]
    const accounts = ids.length
      ? await prisma.loyalty_accounts.findMany({
          where: { id: { in: ids }, hospital_id: session.hospitalId },
          select: { id: true, patient_name: true, phone_no: true },
        })
      : []
    const nameById = new Map(accounts.map((a: any) => [a.id, a]))

    const data = rows.map((r: any) => ({
      ...r,
      account: nameById.get(r.loyalty_account_id) ?? null,
    }))

    return NextResponse.json({ success: true, data })
  } catch {
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
