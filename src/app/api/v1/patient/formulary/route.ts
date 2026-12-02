import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'

export const dynamic = 'force-dynamic'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 100

/**
 * `GET /api/v1/patient/formulary?page=&limit=&search=`
 *
 * Read-only patient catalogue of the same generic formulary master used by the
 * staff `/GenericMedicineManagement` "Formulary" tab. Only active medicines
 * are returned; pricing is the formulary reference price, not a pharmacy sale
 * price. Platform-wide data (no hospital scoping).
 */
export async function GET(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const sp = request.nextUrl.searchParams
  const page = Math.max(1, Number(sp.get('page')) || 1)
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(sp.get('limit')) || DEFAULT_LIMIT))
  const search = (sp.get('search') ?? '').toString().trim()

  const where = {
    is_active: true,
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' as const } },
            { generic_name: { contains: search, mode: 'insensitive' as const } },
            { manufacturer: { contains: search, mode: 'insensitive' as const } },
            { strength: { contains: search, mode: 'insensitive' as const } },
            { dosage_form: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {}),
  }

  try {
    const [totalItems, rows] = await Promise.all([
      prisma.generic_medicines.count({ where }),
      prisma.generic_medicines.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          generic_name: true,
          manufacturer: true,
          strength: true,
          dosage_form: true,
          price: true,
          description: true,
        },
      }),
    ])
    return NextResponse.json({
      success: true,
      data: rows.map((m) => ({
        id: m.id,
        name: m.name,
        generic_name: m.generic_name,
        manufacturer: m.manufacturer ?? '',
        strength: m.strength ?? '',
        dosage_form: m.dosage_form ?? '',
        price: Number(m.price ?? 0),
        description: m.description ?? '',
      })),
      pagination: {
        currentPage: page,
        itemsPerPage: limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
    })
  } catch (e) {
    console.error('patient formulary error:', e)
    return NextResponse.json({ success: false, message: 'Could not load formulary' }, { status: 500 })
  }
}
