import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireDoctor } from '@/lib/doctor-auth'
import { dateOnly, isOnlineType } from '@/lib/doctor-api'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth

  const rows = await prisma.appointment_booking_app_appointments.findMany({
    where: {
      doctor_id: auth.doctorId,
      hospital_id: auth.hospitalId,
      prescription_by_doctor: { not: null },
    },
    include: {
      appointment_booking_app_patient: {
        select: { fullName: true, mobileNo: true, gender: true, age: true },
      },
    },
    orderBy: [{ date: 'desc' }, { id: 'desc' }],
    take: 300,
  })

  return NextResponse.json({
    success: true,
    count: rows.length,
    prescriptions: rows
      .filter((r) => (r.prescription_by_doctor ?? '').trim() !== '')
      .map((r) => ({
        id: r.id,
        appointment_id: r.id,
        patient_id: r.patient_id,
        patient_name: r.appointment_booking_app_patient?.fullName ?? 'Patient',
        patient_phone: r.appointment_booking_app_patient?.mobileNo ?? null,
        date: dateOnly(r.date),
        time: r.time,
        appointment_type: r.appointment_type,
        booking_type: isOnlineType(r.appointment_type) ? 'online' : 'offline',
        status: String(r.status ?? ''),
        prescription: r.prescription_by_doctor,
      })),
  })
}
