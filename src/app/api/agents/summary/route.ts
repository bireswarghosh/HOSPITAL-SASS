import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type Summary = {
  counts: { total: number; active: number; inactive: number }
  topPerformers: { AgentId: number; Agent: string | null; Active: number | null; cases: number; gross: number }[]
}

const TTL_MS = 60_000
// Keyed by hospital: one process serves every tenant, so an unkeyed cache would
// hand hospital A's rollup to hospital B.
let cache: { at: number; hospitalId: number; data: Summary } | null = null

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const limit = Math.min(
    20,
    Math.max(1, parseInt(new URL(request.url).searchParams.get('limit') ?? '5', 10) || 5)
  )

  // The case01 rollup scans ~200k rows, so hold it briefly. Status toggles and
  // edits can therefore take up to a minute to appear in the cards.
  if (
    cache &&
    cache.hospitalId === session.hospitalId &&
    Date.now() - cache.at < TTL_MS &&
    cache.data.topPerformers.length >= limit
  ) {
    return NextResponse.json({ success: true, ...trim(cache.data, limit), cached: true })
  }

  try {
    const [groups, top] = await Promise.all([
      prisma.$queryRawUnsafe<{ Active: number | null; c: number }[]>(
        `SELECT "Active", COUNT(*)::int AS c FROM agent WHERE "hospital_id" = $1::integer GROUP BY 1`,
        session.hospitalId
      ),
      prisma.$queryRawUnsafe<Summary['topPerformers']>(
        `SELECT a."AgentId",
                a."Agent",
                a."Active",
                COUNT(c."CaseNo")::int AS cases,
                COALESCE(SUM(c."GrossAmt"), 0)::float AS gross
         FROM case01 c
         JOIN agent a ON a."AgentId" = c."AgentId" AND a."hospital_id" = $2::integer
         WHERE c."AgentId" IS NOT NULL AND c."AgentId" <> 0
           AND c."hospital_id" = $2::integer
         GROUP BY a."AgentId", a."Agent", a."Active"
         ORDER BY gross DESC
         LIMIT $1`,
        limit,
        session.hospitalId
      ),
    ])

    const total = groups.reduce((n, g) => n + g.c, 0)
    const active = groups.find((g) => g.Active === 1)?.c ?? 0
    const summary: Summary = {
      counts: { total, active, inactive: total - active },
      topPerformers: top,
    }
    cache = { at: Date.now(), hospitalId: session.hospitalId, data: summary }
    return NextResponse.json({ success: true, ...summary, cached: false })
  } catch (e) {
    console.error('agents summary error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

function trim(s: Summary, limit: number): Summary {
  return { ...s, topPerformers: s.topPerformers.slice(0, limit) }
}
