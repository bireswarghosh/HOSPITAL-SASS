/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `GET /api/v1/health-cards/list` - issued health cards with plan details and
 * enrolled-member counts.
 *
 * Staff session required. Mirrors the legacy list endpoint used by the
 * directory and the daily sales/revenue audit report:
 * `?query=&status=&fromDate=&toDate=&page=&limit=`. Returns `cards`, `total`,
 * `totalRevenue`, `totalEnrolledMembers`, `page` and `limit`.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const query = (searchParams.get('query') || '').trim()
    const status = (searchParams.get('status') || '').trim()
    const fromDate = (searchParams.get('fromDate') || '').trim()
    const toDate = (searchParams.get('toDate') || '').trim()
    const page = Math.max(1, parseInt(searchParams.get('page') || '1') || 1)
    const limit = Math.min(Math.max(1, parseInt(searchParams.get('limit') || '20') || 20), 500)
    const skip = (page - 1) * limit

    const where: any = { hospital_id: session.hospitalId }
    if (query) {
      where.OR = [
        { card_number: { contains: query, mode: 'insensitive' } },
        { primary_holder_name: { contains: query, mode: 'insensitive' } },
        { primary_phone_no: { contains: query, mode: 'insensitive' } },
      ]
    }
    if (status) where.status = status
    if (fromDate || toDate) {
      where.purchase_date = {
        ...(fromDate ? { gte: new Date(fromDate) } : {}),
        ...(toDate ? { lte: new Date(toDate) } : {}),
      }
    }

    const cards = await (prisma as any).health_cards.findMany({
      where,
      orderBy: { id: 'desc' },
      skip,
      take: limit,
    })

    const planIds = [...new Set(cards.map((c: any) => c.plan_id).filter((v: any) => v != null))]
    const cardIds = cards.map((c: any) => c.id)
    const [plans, memberCounts] = await Promise.all([
      planIds.length
        ? (prisma as any).health_card_plans.findMany({
            where: { id: { in: planIds }, hospital_id: session.hospitalId },
          })
        : [],
      cardIds.length
        ? (prisma as any).health_card_members.groupBy({
            by: ['health_card_id'],
            where: { health_card_id: { in: cardIds } },
            _count: { id: true },
          })
        : [],
    ])
    const planById = new Map(plans.map((p: any) => [p.id, p]))
    const memberCount = new Map(
      memberCounts.map((m: any) => [m.health_card_id, m._count?.id ?? 0])
    )

    // Summary over the full filtered set (not only the current page), matching
    // the legacy `COUNT/SUM` query.
    const conditions = ['hc.hospital_id = $1']
    const args: any[] = [session.hospitalId]
    if (query) {
      const n = args.push(`%${query}%`)
      conditions.push(
        `(hc.card_number ILIKE $${n} OR hc.primary_holder_name ILIKE $${n} OR hc.primary_phone_no ILIKE $${n})`
      )
    }
    if (status) {
      const n = args.push(status)
      conditions.push(`hc.status = $${n}`)
    }
    if (fromDate) {
      const n = args.push(fromDate)
      conditions.push(`hc.purchase_date >= $${n}::date`)
    }
    if (toDate) {
      const n = args.push(toDate)
      conditions.push(`hc.purchase_date <= $${n}::date`)
    }

    const summaryRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT COUNT(*)::int AS total,
              COALESCE(SUM(hc.purchase_amount_paid), 0) AS total_revenue,
              COALESCE(SUM((SELECT COUNT(*) FROM health_card_members m WHERE m.health_card_id = hc.id)), 0)::int AS total_enrolled_members
         FROM health_cards hc
        WHERE ${conditions.join(' AND ')}`,
      ...args
    )
    const summary = summaryRows[0] || {}

    const data = cards.map((c: any) => {
      const plan = planById.get(c.plan_id) as any
      return {
        ...c,
        plan_name: plan?.plan_name ?? null,
        plan_code: plan?.plan_code ?? null,
        max_members_allowed: plan?.max_members_allowed ?? null,
        enrolled_members_count: memberCount.get(c.id) ?? 0,
        plan: plan ?? null,
      }
    })

    return NextResponse.json({
      success: true,
      cards: data,
      data,
      total: Number(summary.total || 0),
      totalRevenue: Number(summary.total_revenue || 0),
      totalEnrolledMembers: Number(summary.total_enrolled_members || 0),
      page,
      limit,
    })
  } catch (error: any) {
    console.error('health-cards list error:', error)
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to list health cards' },
      { status: 500 }
    )
  }
}
