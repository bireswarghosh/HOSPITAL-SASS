import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Legacy `dietchart` master CRUD scoped strictly by `hospital_id`.
 * Complements `/api/diet-chart-docs/*` Google Docs templates.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const search = (searchParams.get('search') ?? '').trim()
  const page = Math.max(parseInt(searchParams.get('page') ?? '1', 10) || 1, 1)
  const limit = Math.min(Math.max(parseInt(searchParams.get('limit') ?? '50', 10) || 50, 1), 1000)
  const offset = (page - 1) * limit

  try {
    const where: string[] = ['"hospital_id" = $1::integer']
    const params: unknown[] = [tenant.hospitalId]
    if (search) {
      where.push(`("DietChart" ILIKE $2 OR "Description" ILIKE $2)`)
      params.push(`%${search}%`)
    }
    const whereSql = where.join(' AND ')

    const [rows, countRows] = await Promise.all([
      prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `SELECT "DietChartId", "hospital_id", "DietChart", "Description"
           FROM "dietchart"
          WHERE ${whereSql}
          ORDER BY "DietChartId" DESC
          LIMIT $${params.length + 1}::integer OFFSET $${params.length + 2}::integer`,
        ...params,
        limit,
        offset
      ),
      prisma.$queryRawUnsafe<{ total: number }[]>(
        `SELECT COUNT(*)::integer AS total FROM "dietchart" WHERE ${whereSql}`,
        ...params
      ),
    ])

    const total = countRows[0]?.total ?? 0
    return NextResponse.json({
      success: true,
      data: rows,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    })
  } catch (e) {
    console.error('dietchart list error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const dietChart = String(body.DietChart ?? '').trim()
  const description = String(body.Description ?? '').trim()
  if (!dietChart) {
    return NextResponse.json({ success: false, message: 'DietChart name is required' }, { status: 400 })
  }

  try {
    const nextRows = await prisma.$queryRawUnsafe<{ nextid: number }[]>(
      `SELECT COALESCE(MAX("DietChartId"), 0) + 1 AS nextid FROM "dietchart"`
    )
    const nextId = nextRows[0]?.nextid ?? 1

    await prisma.$executeRawUnsafe(
      `INSERT INTO "dietchart" ("DietChartId", "hospital_id", "DietChart", "Description")
       VALUES ($1::integer, $2::integer, $3, $4)`,
      nextId,
      tenant.hospitalId,
      dietChart.slice(0, 50),
      description.slice(0, 8000)
    )

    return NextResponse.json(
      { success: true, data: { DietChartId: nextId, hospital_id: tenant.hospitalId, DietChart: dietChart, Description: description } },
      { status: 201 }
    )
  } catch (e) {
    console.error('dietchart create error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}
