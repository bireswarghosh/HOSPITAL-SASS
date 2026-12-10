import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import { DOCTOR_TOKEN_TTL_SECONDS, signDoctorToken } from '@/lib/doctor-auth'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/telemedicine/doctors/[id]/login-as`
 * Allows an authenticated Hospital Admin to open the Doctor Portal directly as
 * one of their hospital's telemedicine doctors (`Login As`). Strictly scoped to
 * `session.hospitalId`.
 */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const doctorRowId = Number((await params).id)
  if (!Number.isInteger(doctorRowId) || doctorRowId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid doctor id' }, { status: 400 })
  }

  const rows = await prisma.$queryRawUnsafe<
    Array<{
      id: number
      doctor_name: string
      qualification: string | null
      department_name: string | null
      email: string | null
      phone: string | null
      password: string | null
      online_rate: number | null
      offline_rate: number | null
      status: string | null
      legacy_doctor_id: number | null
      hospital_id: number | null
    }>
  >(
    `SELECT id, doctor_name, qualification, department_name, email, phone, password,
            online_rate, offline_rate, status, legacy_doctor_id, hospital_id
       FROM telemedicine_doctors
      WHERE id = $1 AND hospital_id = $2
      LIMIT 1`,
    doctorRowId,
    session.hospitalId
  )
  const td = rows[0]
  if (!td) {
    return NextResponse.json({ success: false, message: 'Telemedicine doctor not found' }, { status: 404 })
  }

  let effectiveDoctorId = td.legacy_doctor_id
  if (effectiveDoctorId) {
    const exists = await prisma.doctormaster.findFirst({
      where: { DoctorId: effectiveDoctorId, hospital_id: session.hospitalId },
      select: { DoctorId: true },
    })
    if (!exists) effectiveDoctorId = null
  }

  if (!effectiveDoctorId) {
    const created = await prisma.doctormaster.create({
      data: {
        Doctor: td.doctor_name,
        Qualification: td.qualification,
        Phone: td.phone,
        Email: td.email?.trim().toLowerCase() || null,
        Password: td.password || null,
        OnlineTeleRate: td.online_rate ?? 0,
        OfflineTeleRate: td.offline_rate ?? 0,
        TelemedicineYN: 'Y',
        Status: td.status === 'off' ? 'off' : 'on',
        hospital_id: session.hospitalId,
      },
      select: { DoctorId: true },
    })
    effectiveDoctorId = created.DoctorId
    await prisma.$executeRawUnsafe(
      `UPDATE telemedicine_doctors SET legacy_doctor_id = $1 WHERE id = $2`,
      effectiveDoctorId,
      td.id
    )
  }

  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: session.hospitalId },
    select: { hospital_id: true, hospital_code: true, hospital_name: true },
  })

  const token = await signDoctorToken(effectiveDoctorId, session.hospitalId)

  return NextResponse.json({
    success: true,
    token,
    token_type: 'Bearer',
    expires_in: DOCTOR_TOKEN_TTL_SECONDS,
    doctor: {
      id: effectiveDoctorId,
      telemedicine_id: td.id,
      name: td.doctor_name,
      email: td.email,
      phone: td.phone,
      qualification: td.qualification,
      speciality: td.department_name,
      onlineRate: Number(td.online_rate ?? 0),
      offlineRate: Number(td.offline_rate ?? 0),
      status: td.status ?? 'on',
    },
    hospital: {
      id: session.hospitalId,
      code: hospital?.hospital_code ?? null,
      name: hospital?.hospital_name ?? 'Hospital',
    },
  })
}
