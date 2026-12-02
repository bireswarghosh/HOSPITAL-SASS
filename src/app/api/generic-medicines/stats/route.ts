import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

/** `GET /api/generic-medicines/stats` — formulary summary cards + filters. */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const [totalMedicines, activeCount, inactiveCount, genericGroups, manufacturerGroups, priceAgg] =
      await Promise.all([
        prisma.generic_medicines.count(),
        prisma.generic_medicines.count({ where: { is_active: true } }),
        prisma.generic_medicines.count({ where: { is_active: false } }),
        prisma.generic_medicines.groupBy({ by: ['generic_name'], _count: { _all: true } }),
        prisma.generic_medicines.groupBy({ by: ['manufacturer'], _count: { _all: true } }),
        prisma.generic_medicines.aggregate({
          _avg: { price: true },
          _min: { price: true },
          _max: { price: true },
        }),
      ])

    const dosageGroups = await prisma.generic_medicines.groupBy({
      by: ['dosage_form'],
      _count: { _all: true },
      orderBy: { _count: { dosage_form: 'desc' } },
    })

    return NextResponse.json({
      success: true,
      data: {
        totalMedicines,
        activeCount,
        inactiveCount,
        uniqueGenericsCount: genericGroups.length,
        uniqueManufacturersCount: manufacturerGroups.filter((m) => m.manufacturer).length,
        averagePrice: Number(priceAgg._avg.price ?? 0),
        minPrice: Number(priceAgg._min.price ?? 0),
        maxPrice: Number(priceAgg._max.price ?? 0),
        dosageForms: dosageGroups
          .filter((g) => g.dosage_form)
          .map((g) => ({ dosage_form: g.dosage_form, count: g._count._all })),
        manufacturers: manufacturerGroups
          .map((m) => m.manufacturer)
          .filter((m): m is string => Boolean(m))
          .sort((a, b) => a.localeCompare(b)),
      },
    })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/generic-medicines/stats',
      status: 500,
      message: e instanceof Error ? e.message : 'Medicine stats failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to fetch stats' }, { status: 500 })
  }
}
