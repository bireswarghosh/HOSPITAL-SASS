import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireDoctor } from '@/lib/doctor-auth'
import { dateOnly, isOnlineType } from '@/lib/doctor-api'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth

  const rows = await prisma.appointment_booking_app_appointments.findMany({
    where: { doctor_id: auth.doctorId, hospital_id: auth.hospitalId },
    include: {
      appointment_booking_app_patient: {
        select: { fullName: true, mobileNo: true, gender: true, age: true },
      },
    },
    orderBy: [{ date: 'desc' }, { id: 'desc' }],
    take: 1000,
  })

  const byPatient = new Map<
    number,
    {
      id: number
      name: string
      phone: string | null
      gender: string | null
      age: number | null
      visits: number
      lastVisit: string
      lastType: 'online' | 'offline'
      lastStatus: string
    }
  >()

  for (const row of rows) {
    if (byPatient.has(row.patient_id)) {
      const existing = byPatient.get(row.patient_id)!
      existing.visits += 1
      continue
    }
    byPatient.set(row.patient_id, {
      id: row.patient_id,
      name: row.appointment_booking_app_patient?.fullName ?? 'Patient',
      phone: row.appointment_booking_app_patient?.mobileNo ?? null,
      gender: row.appointment_booking_app_patient?.gender ?? null,
      age:
        row.appointment_booking_app_patient?.age == null
          ? null
          : Number(row.appointment_booking_app_patient.age),
      visits: 1,
      lastVisit: dateOnly(row.date),
      lastType: isOnlineType(row.appointment_type) ? 'online' : 'offline',
      lastStatus: String(row.status ?? 'pending'),
    })
  }

  return NextResponse.json({
    success: true,
    count: byPatient.size,
    patients: [...byPatient.values()],
  })
}
