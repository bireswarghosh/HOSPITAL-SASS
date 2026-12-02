import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import {
  categoryItemCounts,
  DEFAULT_CATEGORY_TYPE,
  findDuplicateCategory,
  nextCategoryId,
  sanitizeCategory,
} from '@/lib/category-fields'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  try {
    // The legacy screen loaded the whole list unpaginated; it is a small master.
    const [rows, counts] = await Promise.all([
      prisma.categorymst.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { CategoryId: 'asc' } }),
      categoryItemCounts(session.hospitalId),
    ])
    const data = rows.map((r) => ({ ...r, ItemCount: counts[r.CategoryId] ?? 0 }))
    return NextResponse.json({ success: true, data, total: data.length })
  } catch (e) {
    console.error('category list error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const parsed = sanitizeCategory(body)
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 })
  const { fields } = parsed

  try {
    const duplicate = await findDuplicateCategory(fields.Category, session.hospitalId)
    if (duplicate) {
      return NextResponse.json(
        { success: false, error: `Category "${fields.Category}" already exists` },
        { status: 409 }
      )
    }

    const category = await prisma.$transaction(async (tx) =>
      tx.categorymst.create({ data: { hospital_id: session.hospitalId, CategoryId: await nextCategoryId(tx),
          Category: fields.Category,
          // The legacy form posted CategoryType: '' from a commented-out text
          // input, which an integer column cannot store. Default it instead.
          CategoryType: fields.CategoryType ?? DEFAULT_CATEGORY_TYPE,
        },
      })
    )

    return NextResponse.json(
      { success: true, data: category, message: 'Category created successfully' },
      { status: 201 }
    )
  } catch (e) {
    console.error('category create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
