import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'
import { deletePackageImage, savePackageImage } from '@/lib/package-upload'
import { parseActive, parsePrice, parseServices } from '@/lib/health-packages'

type Ctx = { params: Promise<{ id: string }> }

async function packageId(params: Ctx['params']) {
  const { id } = await params
  const n = Number(id)
  return Number.isInteger(n) ? n : null
}

/** `GET /api/health-packages/[id]` — single package with services. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await packageId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid package id' }, { status: 400 })
  }
  try {
    const pkg = await prisma.appointment_booking_app_health_packages.findFirst({
      where: { id, hospital_id: session.hospitalId },
      include: {
        appointment_booking_app_package_services: {
          select: { serviceName: true, serviceDescription: true },
        },
      },
    })
    if (!pkg) {
      return NextResponse.json({ success: false, message: 'Package not found' }, { status: 404 })
    }
    const { appointment_booking_app_package_services, ...rest } = pkg
    const packageType =
      rest.packageType === 'diagnostic' || rest.isDiagnostic === 1 ? 'diagnostic' : 'normal'
    return NextResponse.json({
      success: true,
      package: {
        ...rest,
        packageType,
        isDiagnostic: packageType === 'diagnostic' ? 1 : 0,
        services: appointment_booking_app_package_services,
      },
    })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Health package read failed',
    })
    return NextResponse.json({ success: false, message: 'Health package read failed' }, { status: 500 })
  }
}

/**
 * `PUT /api/health-packages/[id]` — multipart partial update (only keys
 * present are written). A `services` payload replaces the whole service
 * list, like the legacy endpoint's delete-and-reinsert. `isActive`
 * accepts 1/0/true/false/active/inactive.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await packageId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid package id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_health_packages.findFirst({ where: { id, hospital_id: session.hospitalId } })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Package not found' }, { status: 404 })
    }
    const form = await request.formData()
    const data: Record<string, unknown> = {}

    const rawName = form.get('packageName')
    if (rawName !== null) {
      const name = String(rawName).trim()
      if (!name) {
        return NextResponse.json({ success: false, message: 'Package name is required' }, { status: 400 })
      }
      data.packageName = name.slice(0, 255)
    }
    if (form.get('packagePrice') !== null) {
      const price = parsePrice(form.get('packagePrice'))
      if (price !== null && typeof price === 'object') {
        return NextResponse.json({ success: false, message: price.error }, { status: 400 })
      }
      data.packagePrice = price ?? 0
    }
    if (form.get('packageDescription') !== null) {
      const desc = String(form.get('packageDescription') ?? '').trim()
      data.packageDescription = desc === '' ? null : desc
    }
    if (form.get('isActive') !== null) {
      const active = parseActive(form.get('isActive'))
      if (active !== undefined && typeof active === 'object') {
        return NextResponse.json({ success: false, message: active.error }, { status: 400 })
      }
      if (active !== undefined) data.isActive = active
    }

    if (form.get('packageType') !== null || form.get('isDiagnostic') !== null) {
      const rawType = form.get('packageType')
      const rawDiag = form.get('isDiagnostic')
      const packageType = rawType === 'diagnostic' || rawDiag === '1' ? 'diagnostic' : 'normal'
      data.packageType = packageType
      data.isDiagnostic = packageType === 'diagnostic' ? 1 : 0
    }

    const file = form.get('packageImage')
    if (file instanceof File && file.size > 0) {
      try {
        data.packageImage = await savePackageImage(file)
      } catch (err) {
        return NextResponse.json(
          { success: false, message: err instanceof Error ? err.message : 'Invalid image file' },
          { status: 400 }
        )
      }
    }

    const hasServices =
      form.get('services') !== null || form.get('services[0][serviceName]') !== null
    const services = hasServices ? parseServices(form) : null

    const pkg = await prisma.$transaction(async (tx) => {
      const updated = await tx.appointment_booking_app_health_packages.update({
        where: { id },
        data: data as never,
      })
      if (services !== null) {
        await tx.appointment_booking_app_package_services.deleteMany({ where: { packageId: id } })
        if (services.length > 0) {
          await tx.appointment_booking_app_package_services.createMany({
            data: services.map((s) => ({
              packageId: id,
              serviceName: s.serviceName,
              serviceDescription: s.serviceDescription,
            })),
          })
        }
      }
      return updated
    })
    if (data.packageImage && existing.packageImage !== data.packageImage) {
      await deletePackageImage(existing.packageImage)
    }
    return NextResponse.json({ success: true, message: 'Package updated successfully', package: pkg })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Health package update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update package' }, { status: 500 })
  }
}

/**
 * `DELETE /api/health-packages/[id]` — removes services, then the package
 * (purchases cascade via FK). Mirrors the legacy delete order.
 */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = await packageId(params)
  if (id === null) {
    return NextResponse.json({ success: false, message: 'Invalid package id' }, { status: 400 })
  }
  try {
    const existing = await prisma.appointment_booking_app_health_packages.findFirst({
      where: { id, hospital_id: session.hospitalId },
      select: { id: true, packageImage: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Package not found' }, { status: 404 })
    }
    await prisma.$transaction(async (tx) => {
      await tx.appointment_booking_app_package_services.deleteMany({ where: { packageId: id } })
      await tx.appointment_booking_app_health_packages.delete({ where: { id } })
    })
    await deletePackageImage(existing.packageImage)
    return NextResponse.json({ success: true, message: 'Package deleted successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Health package delete failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to delete package' }, { status: 500 })
  }
}
