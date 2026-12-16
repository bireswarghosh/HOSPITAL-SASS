import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_request: NextRequest, ctx: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await ctx.params
  const dietChartId = parseInt(id, 10)
  if (!Number.isFinite(dietChartId)) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }

  const rows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT "DietChartId", "hospital_id", "DietChart", "Description"
       FROM "dietchart"
      WHERE "DietChartId" = $1::integer AND "hospital_id" = $2::integer
      LIMIT 1`,
    dietChartId,
    tenant.hospitalId
  )
  if (!rows[0]) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  return NextResponse.json({ success: true, data: rows[0] })
}

export async function PUT(request: NextRequest, ctx: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await ctx.params
  const dietChartId = parseInt(id, 10)
  if (!Number.isFinite(dietChartId)) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const dietChart = body.DietChart !== undefined ? String(body.DietChart).trim().slice(0, 50) : null
  const description = body.Description !== undefined ? String(body.Description).trim().slice(0, 8000) : null

  const updated = await prisma.$executeRawUnsafe(
    `UPDATE "dietchart"
        SET "DietChart" = COALESCE($1, "DietChart"),
            "Description" = COALESCE($2, "Description")
      WHERE "DietChartId" = $3::integer AND "hospital_id" = $4::integer`,
    dietChart,
    description,
    dietChartId,
    tenant.hospitalId
  )
  if (updated === 0) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })

  const rows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT "DietChartId", "hospital_id", "DietChart", "Description"
       FROM "dietchart"
      WHERE "DietChartId" = $1::integer AND "hospital_id" = $2::integer`,
    dietChartId,
    tenant.hospitalId
  )
  return NextResponse.json({ success: true, data: rows[0] })
}

export async function DELETE(_request: NextRequest, ctx: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await ctx.params
  const dietChartId = parseInt(id, 10)
  if (!Number.isFinite(dietChartId)) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }

  const deleted = await prisma.$executeRawUnsafe(
    `DELETE FROM "dietchart" WHERE "DietChartId" = $1::integer AND "hospital_id" = $2::integer`,
    dietChartId,
    tenant.hospitalId
  )
  if (deleted === 0) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  return NextResponse.json({ success: true, message: 'Deleted' })
}
