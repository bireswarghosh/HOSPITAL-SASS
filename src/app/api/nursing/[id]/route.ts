import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'
import { deleteNursingLogo, saveNursingLogo } from '@/lib/nursing-upload'

type Ctx = { params: Promise<{ id: string }> }

async function categoryId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

/** `GET /api/nursing/[id]` — single category. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await categoryId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid category id' }, { status: 400 })
  }
  try {
    const category = await prisma.appointment_booking_app_nursing_category.findFirst({ where: { id, hospital_id: session.hospitalId } })
    if (!category) {
      return NextResponse.json({ success: false, message: 'Category not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, category })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Nursing category read failed',
    })
    return NextResponse.json({ success: false, message: 'Nursing category read failed' }, { status: 500 })
  }
}

/**
 * `PUT /api/nursing/[id]` — multipart `name` + optional replacement `logo`.
 * A replaced logo's old file is removed best-effort.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await categoryId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid category id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_nursing_category.findFirst({ where: { id, hospital_id: session.hospitalId } })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Category not found' }, { status: 404 })
    }
    const form = await request.formData()
    const data: { name?: string; logo?: string | null } = {}
    const rawName = form.get('name')
    if (rawName !== null) {
      const name = String(rawName).trim()
      if (!name) {
        return NextResponse.json(
          { success: false, message: 'Category name is required' },
          { status: 400 }
        )
      }
      data.name = name.slice(0, 100)
    }
    const file = form.get('logo')
    if (file instanceof File && file.size > 0) {
      try {
        data.logo = await saveNursingLogo(file)
      } catch (err) {
        return NextResponse.json(
          { success: false, message: err instanceof Error ? err.message : 'Invalid logo file' },
          { status: 400 }
        )
      }
    }
    const category = await prisma.appointment_booking_app_nursing_category.update({
      where: { id },
      data,
    })
    if (data.logo && existing.logo !== data.logo) {
      await deleteNursingLogo(existing.logo)
    }
    return NextResponse.json({ success: true, message: 'Category updated successfully', category })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Nursing category update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update category' }, { status: 500 })
  }
}

/**
 * `DELETE /api/nursing/[id]` — removes the row and its logo file. Packages
 * still pointing at the category keep their `nursing_category_id` (no FK),
 * so the package list is unaffected structurally.
 */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await categoryId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid category id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_nursing_category.findFirst({ where: { id, hospital_id: session.hospitalId } })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Category not found' }, { status: 404 })
    }
    await prisma.appointment_booking_app_nursing_category.delete({ where: { id } })
    await deleteNursingLogo(existing.logo)
    return NextResponse.json({ success: true, message: 'Deleted successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Nursing category delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to delete category' }, { status: 500 })
  }
}
