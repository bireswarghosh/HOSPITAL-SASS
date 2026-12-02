import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import {
  categoryItemCounts,
  categoryReferenceCounts,
  findDuplicateCategory,
  sanitizeCategory,
} from '@/lib/category-fields'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const CategoryId = Number(id)
  if (!Number.isInteger(CategoryId)) {
    return NextResponse.json({ success: false, error: 'Invalid category id' }, { status: 400 })
  }
  const category = await prisma.categorymst.findUnique({ where: { hospital_id: session.hospitalId, CategoryId } })
  if (!category) return NextResponse.json({ success: false, error: 'Category not found' }, { status: 404 })
  const counts = await categoryItemCounts(session.hospitalId)
  return NextResponse.json({
    success: true,
    data: { ...category, ItemCount: counts[CategoryId] ?? 0 },
  })
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const CategoryId = Number(id)
  if (!Number.isInteger(CategoryId)) {
    return NextResponse.json({ success: false, error: 'Invalid category id' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const parsed = sanitizeCategory(body)
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 })
  const { fields } = parsed

  try {
    const exists = await prisma.categorymst.findUnique({ where: { hospital_id: session.hospitalId, CategoryId }, select: { CategoryId: true } })
    if (!exists) return NextResponse.json({ success: false, error: 'Category not found' }, { status: 404 })

    const duplicate = await findDuplicateCategory(fields.Category, session.hospitalId, CategoryId)
    if (duplicate) {
      return NextResponse.json(
        { success: false, error: `Category "${fields.Category}" already exists` },
        { status: 409 }
      )
    }

    // CategoryType stays untouched when the client omits it, so an edit that
    // only renames the category cannot silently reset its type.
    const data: { Category: string; CategoryType?: number | null } = { Category: fields.Category }
    if (fields.CategoryType !== undefined) data.CategoryType = fields.CategoryType

    const category = await prisma.categorymst.update({ where: { hospital_id: session.hospitalId, CategoryId }, data })
    return NextResponse.json({
      success: true,
      data: category,
      message: 'Category updated successfully',
    })
  } catch (e) {
    console.error('category update error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const CategoryId = Number(id)
  if (!Number.isInteger(CategoryId)) {
    return NextResponse.json({ success: false, error: 'Invalid category id' }, { status: 400 })
  }

  try {
    const exists = await prisma.categorymst.findUnique({ where: { hospital_id: session.hospitalId, CategoryId },
      select: { CategoryId: true, Category: true },
    })
    if (!exists) return NextResponse.json({ success: false, error: 'Category not found' }, { status: 404 })

    // Products are real inventory rows with no FK to categorymst. 34 of the 35
    // categories are in use (9,492 items), so deleting anyway would orphan most
    // of the catalogue. It is refused rather than cascaded.
    const refs = await categoryReferenceCounts(CategoryId, session.hospitalId)
    if (refs.items > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `"${exists.Category}" is used by ${refs.items} item${refs.items === 1 ? '' : 's'}. Move those items to another category before deleting it.`,
          references: refs,
        },
        { status: 409 }
      )
    }

    await prisma.categorymst.delete({ where: { hospital_id: session.hospitalId, CategoryId } })
    return NextResponse.json({ success: true, message: 'Category deleted successfully' })
  } catch (e) {
    console.error('category delete error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
