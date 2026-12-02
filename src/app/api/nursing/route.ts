import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'
import { saveNursingLogo } from '@/lib/nursing-upload'

/**
 * `GET /api/nursing` — nursing categories, newest first.
 * (Legacy: `GET /nursing` → `{ success, categories }`.)
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const categories = await prisma.appointment_booking_app_nursing_category.findMany({
      where: { hospital_id: session.hospitalId },
      orderBy: { id: 'desc' },
    })
    return NextResponse.json({ success: true, categories })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/nursing',
      status: 500,
      message: e instanceof Error ? e.message : 'Nursing category list failed',
    })
    return NextResponse.json({ success: false, message: 'Nursing category list failed' }, { status: 500 })
  }
}

/**
 * `POST /api/nursing` — multipart `name` (required) + `logo` (optional),
 * mirroring the legacy create endpoint.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const form = await request.formData()
    const name = String(form.get('name') ?? '').trim()
    if (!name) {
      return NextResponse.json(
        { success: false, message: 'Category name is required' },
        { status: 400 }
      )
    }
    let logo: string | null = null
    const file = form.get('logo')
    if (file instanceof File && file.size > 0) {
      try {
        logo = await saveNursingLogo(file)
      } catch (err) {
        return NextResponse.json(
          { success: false, message: err instanceof Error ? err.message : 'Invalid logo file' },
          { status: 400 }
        )
      }
    }
    const category = await prisma.appointment_booking_app_nursing_category.create({
      data: { hospital_id: session.hospitalId, name: name.slice(0, 100), logo },
    })
    return NextResponse.json(
      { success: true, message: 'Category added successfully', category },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Nursing category create failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to add category' }, { status: 500 })
  }
}
