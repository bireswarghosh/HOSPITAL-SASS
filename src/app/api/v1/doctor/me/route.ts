import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireDoctor } from '@/lib/doctor-auth'
import { doctorProfile } from '@/lib/doctor-api'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth

  const profile = await doctorProfile(auth.doctorId, auth.hospitalId)
  if (!profile) {
    return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
  }
  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: auth.hospitalId },
    select: { hospital_id: true, hospital_code: true, hospital_name: true, hospital_logo: true },
  })
  return NextResponse.json({
    success: true,
    doctor: profile,
    hospital: hospital
      ? {
          id: hospital.hospital_id,
          code: hospital.hospital_code,
          name: hospital.hospital_name,
          logo: hospital.hospital_logo,
        }
      : null,
  })
}

export async function PUT(request: NextRequest) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ success: false, message: 'Invalid body' }, { status: 400 })

  const data: Record<string, unknown> = {}
  if (typeof body.phone === 'string') data.Phone = body.phone.trim() || null
  if (typeof body.qualification === 'string') data.Qualification = body.qualification.trim() || null
  if (typeof body.address === 'string') data.Add1 = body.address.trim() || null

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ success: false, message: 'No fields to update' }, { status: 400 })
  }
  await prisma.doctormaster.update({ where: { DoctorId: auth.doctorId }, data: data as never })
  const profile = await doctorProfile(auth.doctorId, auth.hospitalId)
  return NextResponse.json({ success: true, message: 'Profile updated', doctor: profile })
}
