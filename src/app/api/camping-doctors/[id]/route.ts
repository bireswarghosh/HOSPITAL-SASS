import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

/** `GET /api/camping-doctors/[id]` — doctors attached to a camping (id = camping_id). */
export async function GET(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { id: campingId } = await params
  const id = Number(campingId)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid camping id' }, { status: 400 })
  }
  try {
    const camping = await prisma.camping.findFirst({
      where: { camping_id: id, hospital_id: session.hospitalId },
      select: { camping_id: true },
    })
    if (!camping) {
      return NextResponse.json({ success: false, message: 'Camping not found' }, { status: 404 })
    }
    const rows = await prisma.camping_doctors.findMany({
      where: { camping_id: id, hospital_id: session.hospitalId },
      orderBy: { id: 'asc' },
    })
    return NextResponse.json({
      success: true,
      data: rows.map((r) => ({
        id: r.id,
        doctor_id: r.doctor_id,
        DoctorName: r.doctor_name,
        Speciality: r.speciality,
        hospital: r.hospital,
        is_external: (r.is_external ?? 0) === 1,
      })),
    })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Camping doctors read failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to load doctors' }, { status: 500 })
  }
}

/** `DELETE /api/camping-doctors/[id]` — detaches a doctor (tenant-scoped). */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params
  const rowId = Number(id)
  if (!Number.isInteger(rowId) || rowId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }
  try {
    const existing = await prisma.camping_doctors.findFirst({
      where: { id: rowId, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Record not found' }, { status: 404 })
    }
    await prisma.camping_doctors.delete({ where: { id: rowId } })
    return NextResponse.json({ success: true, message: 'Doctor removed successfully' })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Camping doctor remove failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to remove doctor' }, { status: 500 })
  }
}
