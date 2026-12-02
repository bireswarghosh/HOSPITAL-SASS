import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'
import { optionalInt, optionalText } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ type: string }> }

const TYPES = new Set(['categories', 'subcategories', 'tags', 'stages', 'folders'])

/**
 * GET /api/mrd/taxonomy/[type]
 * type = categories | subcategories | tags | stages | folders
 */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { type } = await params
  if (!TYPES.has(type)) return NextResponse.json({ success: false, message: 'Unknown taxonomy type' }, { status: 404 })

  const hospitalId = access.hospitalId
  const data =
    type === 'categories'
      ? await prisma.mrd_category.findMany({ where: { hospital_id: hospitalId }, orderBy: { title: 'asc' } })
      : type === 'subcategories'
        ? await prisma.mrd_subcategory.findMany({ where: { hospital_id: hospitalId }, orderBy: { title: 'asc' } })
        : type === 'tags'
          ? await prisma.mrd_tag.findMany({ where: { hospital_id: hospitalId }, orderBy: { title: 'asc' } })
          : type === 'stages'
            ? await prisma.mrd_stage.findMany({ where: { hospital_id: hospitalId }, orderBy: { title: 'asc' } })
            : await prisma.mrd_folder.findMany({ where: { hospital_id: hospitalId }, orderBy: { name: 'asc' } })

  return NextResponse.json({ success: true, data, canManage: type === 'folders' ? access.canManageFolders : access.canManageTaxonomy }, { headers: { 'Cache-Control': 'no-store' } })
}

/** POST /api/mrd/taxonomy/[type] */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { type } = await params
  if (!TYPES.has(type)) return NextResponse.json({ success: false, message: 'Unknown taxonomy type' }, { status: 404 })
  if (type === 'folders' ? !access.canManageFolders : !access.canManageTaxonomy) {
    return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  }

  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const hospitalId = access.hospitalId

  try {
    if (type === 'categories') {
      const title = optionalText(String(body.title ?? ''), 150)
      if (!title) return NextResponse.json({ success: false, message: 'Category name is required' }, { status: 400 })
      const data = await prisma.mrd_category.create({ data: { hospital_id: hospitalId, title } })
      return NextResponse.json({ success: true, data }, { status: 201 })
    }
    if (type === 'subcategories') {
      const title = optionalText(String(body.title ?? ''), 150)
      const categoryId = optionalInt(String(body.category_id ?? ''))
      if (!title || !categoryId) return NextResponse.json({ success: false, message: 'Subcategory name and category are required' }, { status: 400 })
      const category = await prisma.mrd_category.findFirst({ where: { id: categoryId, hospital_id: hospitalId } })
      if (!category) return NextResponse.json({ success: false, message: 'Category not found' }, { status: 404 })
      const data = await prisma.mrd_subcategory.create({ data: { hospital_id: hospitalId, category_id: categoryId, title } })
      return NextResponse.json({ success: true, data }, { status: 201 })
    }
    if (type === 'tags') {
      const title = optionalText(String(body.title ?? ''), 100)
      if (!title) return NextResponse.json({ success: false, message: 'Tag name is required' }, { status: 400 })
      const data = await prisma.mrd_tag.create({ data: { hospital_id: hospitalId, title } })
      return NextResponse.json({ success: true, data }, { status: 201 })
    }
    if (type === 'stages') {
      const title = optionalText(String(body.title ?? ''), 100)
      const color = optionalText(String(body.color ?? ''), 20) ?? '#6366f1'
      if (!title) return NextResponse.json({ success: false, message: 'Stage name is required' }, { status: 400 })
      const data = await prisma.mrd_stage.create({ data: { hospital_id: hospitalId, title, color } })
      return NextResponse.json({ success: true, data }, { status: 201 })
    }
    const name = optionalText(String(body.name ?? ''), 150)
    if (!name) return NextResponse.json({ success: false, message: 'Folder name is required' }, { status: 400 })
    const parent = optionalInt(String(body.parent_folder_id ?? ''))
    if (parent) {
      const found = await prisma.mrd_folder.findFirst({ where: { id: parent, hospital_id: hospitalId } })
      if (!found) return NextResponse.json({ success: false, message: 'Parent folder not found' }, { status: 404 })
    }
    const data = await prisma.mrd_folder.create({
      data: { hospital_id: hospitalId, name, parent_folder_id: parent, restricted: body.restricted === true, created_by: access.userId },
    })
    return NextResponse.json({ success: true, data }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error && error.message.includes('Unique constraint') ? 'An item with this name already exists' : 'Could not save item'
    return NextResponse.json({ success: false, message }, { status: 409 })
  }
}
