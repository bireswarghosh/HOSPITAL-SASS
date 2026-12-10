import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireDoctor } from '@/lib/doctor-auth'
import { dateOnly, isOnlineType } from '@/lib/doctor-api'
import { ensurePrescriptionsTable, normalizeMedicines } from '@/lib/doctor-prescriptions'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth

  await ensurePrescriptionsTable()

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

  const rxRows = await prisma.$queryRawUnsafe<
    Array<{
      id: number
      appointment_id: number
      diagnosis: string | null
      consultation_notes: string | null
      follow_up_date: Date | null
      medicines: unknown
      advice: string | null
      pdf_url: string | null
    }>
  >(
    `SELECT id, appointment_id, diagnosis, consultation_notes, follow_up_date, medicines, advice, pdf_url
       FROM doctor_prescriptions
      WHERE hospital_id = $1 AND doctor_id = $2
      ORDER BY id DESC
      LIMIT 300`,
    auth.hospitalId,
    auth.doctorId
  ).catch(() => [])
  const rxByAppt = new Map(rxRows.map((p) => [p.appointment_id, p]))

  const list = rows
    .filter((r) => (r.prescription_by_doctor ?? '').trim() !== '' || rxByAppt.has(r.id))
    .map((r) => {
      const rx = rxByAppt.get(r.id)
      return {
        id: rx?.id ?? r.id,
        prescription_id: rx?.id ?? null,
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
        diagnosis: rx?.diagnosis ?? null,
        consultation_notes: rx?.consultation_notes ?? r.prescription_by_doctor,
        follow_up_date: rx?.follow_up_date ? rx.follow_up_date.toISOString().slice(0, 10) : null,
        medicines: rx ? normalizeMedicines(rx.medicines) : [],
        advice: rx?.advice ?? null,
        pdf_url: rx?.pdf_url ?? null,
      }
    })

  return NextResponse.json({
    success: true,
    count: list.length,
    prescriptions: list,
  })
}
