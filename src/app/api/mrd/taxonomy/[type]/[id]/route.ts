import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'
import { optionalInt, optionalText } from '@/lib/mrd/documents'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ type: string; id: string }> }

const TYPES = new Set(['categories', 'subcategories', 'tags', 'stages', 'folders'])

/** PUT /api/mrd/taxonomy/[type]/[id] */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { type, id } = await params
  const itemId = Number(id)
  if (!TYPES.has(type) || !Number.isInteger(itemId)) return NextResponse.json({ success: false, message: 'Invalid item' }, { status: 400 })
  if (type === 'folders' ? !access.canManageFolders : !access.canManageTaxonomy) {
    return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  }

  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const hospitalId = access.hospitalId
  const title = optionalText(String(body.title ?? body.name ?? ''), 150)
  if (!title) return NextResponse.json({ success: false, message: 'Name is required' }, { status: 400 })

  try {
    if (type === 'categories') {
      await prisma.mrd_category.updateMany({ where: { id: itemId, hospital_id: hospitalId }, data: { title } })
    } else if (type === 'subcategories') {
      const categoryId = optionalInt(String(body.category_id ?? ''))
      if (!categoryId) return NextResponse.json({ success: false, message: 'Category is required' }, { status: 400 })
      await prisma.mrd_subcategory.updateMany({ where: { id: itemId, hospital_id: hospitalId }, data: { title, category_id: categoryId } })
    } else if (type === 'tags') {
      await prisma.mrd_tag.updateMany({ where: { id: itemId, hospital_id: hospitalId }, data: { title } })
    } else if (type === 'stages') {
      await prisma.mrd_stage.updateMany({ where: { id: itemId, hospital_id: hospitalId }, data: { title, color: optionalText(String(body.color ?? ''), 20) ?? '#6366f1' } })
    } else {
      const parent = optionalInt(String(body.parent_folder_id ?? ''))
      if (parent === itemId) return NextResponse.json({ success: false, message: 'A folder cannot be its own parent' }, { status: 400 })
      await prisma.mrd_folder.updateMany({ where: { id: itemId, hospital_id: hospitalId }, data: { name: title, parent_folder_id: parent, restricted: body.restricted === true } })
    }
    return NextResponse.json({ success: true, message: 'Updated' })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not update item' }, { status: 409 })
  }
}

/** DELETE /api/mrd/taxonomy/[type]/[id] — block deletion when documents still use the item. */
export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { type, id } = await params
  const itemId = Number(id)
  if (!TYPES.has(type) || !Number.isInteger(itemId)) return NextResponse.json({ success: false, message: 'Invalid item' }, { status: 400 })
  if (type === 'folders' ? !access.canManageFolders : !access.canManageTaxonomy) {
    return NextResponse.json({ success: false, message: 'Permission denied' }, { status: 403 })
  }

  const hospitalId = access.hospitalId
  try {
    if (type === 'categories') {
      const used = await prisma.mrd_document.count({ where: { hospital_id: hospitalId, category_id: itemId } })
      if (used) return NextResponse.json({ success: false, message: `${used} document(s) still use this category` }, { status: 409 })
      await prisma.mrd_subcategory.deleteMany({ where: { hospital_id: hospitalId, category_id: itemId } })
      await prisma.mrd_category.deleteMany({ where: { id: itemId, hospital_id: hospitalId } })
    } else if (type === 'subcategories') {
      const used = await prisma.mrd_document.count({ where: { hospital_id: hospitalId, subcategory_id: itemId } })
      if (used) return NextResponse.json({ success: false, message: `${used} document(s) still use this subcategory` }, { status: 409 })
      await prisma.mrd_subcategory.deleteMany({ where: { id: itemId, hospital_id: hospitalId } })
    } else if (type === 'tags') {
      await prisma.mrd_document_tag.deleteMany({ where: { hospital_id: hospitalId, tag_id: itemId } })
      await prisma.mrd_tag.deleteMany({ where: { id: itemId, hospital_id: hospitalId } })
    } else if (type === 'stages') {
      const used = await prisma.mrd_document.count({ where: { hospital_id: hospitalId, stage_id: itemId } })
      if (used) return NextResponse.json({ success: false, message: `${used} document(s) still use this stage` }, { status: 409 })
      await prisma.mrd_stage.deleteMany({ where: { id: itemId, hospital_id: hospitalId } })
    } else {
      const [children, documents] = await Promise.all([
        prisma.mrd_folder.count({ where: { hospital_id: hospitalId, parent_folder_id: itemId } }),
        prisma.mrd_document.count({ where: { hospital_id: hospitalId, folder_id: itemId } }),
      ])
      if (children) return NextResponse.json({ success: false, message: 'Delete or move the child folders first' }, { status: 409 })
      if (documents) return NextResponse.json({ success: false, message: `${documents} document(s) still use this folder` }, { status: 409 })
      await prisma.mrd_folder_member.deleteMany({ where: { hospital_id: hospitalId, folder_id: itemId } })
      await prisma.mrd_folder.deleteMany({ where: { id: itemId, hospital_id: hospitalId } })
    }
    return NextResponse.json({ success: true, message: 'Deleted' })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not delete item' }, { status: 409 })
  }
}
