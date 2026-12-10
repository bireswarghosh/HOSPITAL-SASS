import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { DOCTOR_TOKEN_TTL_SECONDS, signinDoctor } from '@/lib/doctor-auth'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/v1/doctor-auth/signin`
 *
 * Booking App doctor login. Credentials are the Email/Password a hospital
 * admin sets for the doctor on `/doctor`. Optional `hospital_code` picks the
 * tenant when the same email exists at more than one hospital.
 */
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const rawEmail =
    typeof body.email === 'string'
      ? body.email
      : typeof body.identifier === 'string'
        ? body.identifier
        : typeof body.phone === 'string'
          ? body.phone
          : typeof body.mobileNo === 'string'
            ? body.mobileNo
            : ''
  const email = rawEmail.trim()
  const password = typeof body.password === 'string' ? body.password : ''
  const hospitalCode =
    typeof body.hospital_code === 'string'
      ? body.hospital_code
      : typeof body.hospitalCode === 'string'
        ? body.hospitalCode
        : ''

  if (!email || !password) {
    return NextResponse.json(
      { success: false, message: 'Email or mobile number and password are required' },
      { status: 400 }
    )
  }

  const ip = clientIp(request)
  const limit = rateLimit(`doctor-signin:${ip}:${email.toLowerCase()}`, 10, 15 * 60_000)
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  try {
    const result = await signinDoctor({ email, password, hospitalCode })
    if (!result.ok) {
      return NextResponse.json(
        {
          success: false,
          message: result.message,
          ...(result.hospitals ? { hospitals: result.hospitals } : {}),
        },
        { status: result.status }
      )
    }

    const doctor = await prisma.doctormaster.findUnique({
      where: { DoctorId: result.doctor.DoctorId },
      select: {
        DoctorId: true,
        Doctor: true,
        Email: true,
        Phone: true,
        Qualification: true,
        SpecialityId: true,
        OnlineTeleRate: true,
        OfflineTeleRate: true,
        Status: true,
        TelemedicineYN: true,
        OPDYN: true,
        IndoorYN: true,
        hospital_id: true,
        fcm_token: true,
      },
    })

    const speciality =
      doctor?.SpecialityId != null
        ? await prisma.$queryRawUnsafe<Array<{ Speciality: string | null }>>(
            `SELECT "Speciality" FROM speciality WHERE "SpecialityId" = $1 LIMIT 1`,
            doctor.SpecialityId
          )
        : []

    return NextResponse.json({
      success: true,
      message: 'Doctor sign-in successful',
      token: result.token,
      token_type: 'Bearer',
      expires_in: DOCTOR_TOKEN_TTL_SECONDS,
      doctor: {
        id: result.doctor.DoctorId,
        name: doctor?.Doctor ?? result.doctor.Doctor ?? 'Doctor',
        email: doctor?.Email ?? result.doctor.Email,
        phone: doctor?.Phone ?? null,
        qualification: doctor?.Qualification ?? null,
        speciality: speciality[0]?.Speciality ?? null,
        onlineRate: doctor?.OnlineTeleRate ?? 0,
        offlineRate: doctor?.OfflineTeleRate ?? 0,
        status: doctor?.Status ?? null,
        telemedicine: doctor?.TelemedicineYN === 'Y',
        opd: doctor?.OPDYN === 'Y',
        indoor: doctor?.IndoorYN === 'Y',
        photoUrl: `/api/v1/doctor/me/photo`,
      },
      hospital: {
        id: result.hospital.hospitalId,
        code: result.hospital.hospitalCode,
        name: result.hospital.hospitalName,
      },
    })
  } catch (e) {
    console.error('doctor signin error:', e)
    return NextResponse.json({ success: false, message: 'Doctor sign-in failed' }, { status: 500 })
  }
}
