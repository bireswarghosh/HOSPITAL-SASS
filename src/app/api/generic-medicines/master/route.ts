import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

const MAX_LIMIT = 100

/**
 * GET /api/generic-medicines/master
 *
 * Paginated India generic-medicine reference master imported from the
 * generic_medicine_master workbook. Requires a signed-in hospital user.
 * Query: page, limit, q, form, category, prescription, verification.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const params = request.nextUrl.searchParams
  const page = Math.max(1, Number(params.get('page')) || 1)
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(params.get('limit')) || 25))
  const q = (params.get('q') ?? '').trim()
  const form = (params.get('form') ?? '').trim()
  const category = (params.get('category') ?? '').trim()
  const prescription = (params.get('prescription') ?? '').trim()
  const verification = (params.get('verification') ?? '').trim()

  const where: Prisma.generic_medicine_masterWhereInput = {
    ...(form ? { form } : {}),
    ...(category ? { category } : {}),
    ...(prescription ? { prescription_required: prescription } : {}),
    ...(verification ? { verification_status: verification } : {}),
    ...(q
      ? {
          OR: [
            { generic_name: { contains: q, mode: 'insensitive' } },
            { brand_name: { contains: q, mode: 'insensitive' } },
            { composition: { contains: q, mode: 'insensitive' } },
            { manufacturer: { contains: q, mode: 'insensitive' } },
            { category: { contains: q, mode: 'insensitive' } },
            { strength: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  }

  try {
    const [rows, total, forms, categories] = await Promise.all([
      prisma.generic_medicine_master.findMany({
        where,
        orderBy: { medicine_id: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.generic_medicine_master.count({ where }),
      prisma.generic_medicine_master.findMany({
        where: { form: { not: null } },
        distinct: ['form'],
        select: { form: true },
        orderBy: { form: 'asc' },
      }),
      prisma.generic_medicine_master.findMany({
        where: { category: { not: null } },
        distinct: ['category'],
        select: { category: true },
        orderBy: { category: 'asc' },
      }),
    ])

    const [totalAll, genericCount, prescriptions] = await Promise.all([
      prisma.generic_medicine_master.count(),
      prisma.$queryRaw<{ count: bigint }[]>`SELECT COUNT(DISTINCT generic_name)::bigint AS count FROM "Generic_Medicine_Master"`,
      prisma.generic_medicine_master.groupBy({
        by: ['prescription_required'],
        _count: { _all: true },
      }),
    ])

    return NextResponse.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      stats: {
        totalAll,
        genericCount: Number(genericCount[0]?.count ?? 0),
        prescriptions: prescriptions.map((row) => ({
          label: row.prescription_required ?? 'Unknown',
          count: row._count._all,
        })),
      },
      filters: {
        forms: forms.map((row) => row.form).filter(Boolean),
        categories: categories.map((row) => row.category).filter(Boolean),
      },
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not load Generic Medicine Master' }, { status: 500 })
  }
}
