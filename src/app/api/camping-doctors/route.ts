import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

async function ownedCamping(campingId: number, hospitalId: number) {
  return prisma.camping.findFirst({
    where: { camping_id: campingId, hospital_id: hospitalId },
    select: { camping_id: true },
  })
}

/**
 * `POST /api/camping-doctors` — attaches a doctor to a camping, mirroring
 * the legacy endpoint. Hospital doctors resolve by `doctor_id` (name and
 * speciality are read from doctormaster so the row stays truthful);
 * external doctors pass `doctor_name` (+ optional speciality/hospital).
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const camping_id = Number(body?.camping_id)
    if (!Number.isInteger(camping_id) || camping_id <= 0) {
      return NextResponse.json({ success: false, message: 'Camping is required' }, { status: 400 })
    }
    if (!(await ownedCamping(camping_id, session.hospitalId))) {
      return NextResponse.json({ success: false, message: 'Camping not found' }, { status: 404 })
    }

    const rawDoctorId = body?.doctor_id
    const doctor_id =
      rawDoctorId === null || rawDoctorId === undefined || rawDoctorId === '' ? null : Number(rawDoctorId)

    let doctor_name: string
    let speciality: string | null
    let hospital: string | null
    let is_external: number

    if (doctor_id !== null) {
      if (!Number.isInteger(doctor_id) || doctor_id <= 0) {
        return NextResponse.json({ success: false, message: 'Invalid doctor' }, { status: 400 })
      }
      const doc = await prisma.doctormaster.findFirst({
        where: { DoctorId: doctor_id },
        select: { DoctorId: true, Doctor: true, SpecialityId: true },
      })
      if (!doc) {
        return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
      }
      let specialityName: string | null = null
      if (doc.SpecialityId) {
        const spec = await prisma.speciality.findUnique({
          where: { SpecialityId: doc.SpecialityId },
          select: { Speciality: true },
        })
        specialityName = spec?.Speciality ?? null
      }
      doctor_name = doc.Doctor || `Doctor ${doc.DoctorId}`
      speciality = specialityName ?? 'N/A'
      hospital = null
      is_external = 0
    } else {
      doctor_name = typeof body?.doctor_name === 'string' ? body.doctor_name.trim().slice(0, 255) : ''
      if (!doctor_name) {
        return NextResponse.json({ success: false, message: 'Doctor name is required' }, { status: 400 })
      }
      speciality =
        typeof body?.speciality === 'string' && body.speciality.trim() !== ''
          ? body.speciality.trim().slice(0, 255)
          : null
      hospital =
        typeof body?.hospital === 'string' && body.hospital.trim() !== ''
          ? body.hospital.trim().slice(0, 255)
          : null
      is_external = 1
    }

    const created = await prisma.camping_doctors.create({
      data: {
        hospital_id: session.hospitalId,
        camping_id,
        doctor_id,
        doctor_name,
        speciality,
        hospital,
        is_external,
      },
    })
    return NextResponse.json(
      { success: true, message: 'Doctor added successfully', data: created },
      { status: 201 }
    )
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Camping doctor add failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to add doctor' }, { status: 500 })
  }
}
