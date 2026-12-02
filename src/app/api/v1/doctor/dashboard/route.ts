import { NextResponse, type NextRequest } from 'next/server'
import { requireDoctor } from '@/lib/doctor-auth'
import {
  doctorAppointmentStats,
  doctorProfile,
  listDoctorAppointments,
} from '@/lib/doctor-api'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth

  const [stats, profile, today, upcoming] = await Promise.all([
    doctorAppointmentStats(auth.doctorId, auth.hospitalId),
    doctorProfile(auth.doctorId, auth.hospitalId),
    listDoctorAppointments(auth.doctorId, auth.hospitalId, { scope: 'today', limit: 10 }),
    listDoctorAppointments(auth.doctorId, auth.hospitalId, { scope: 'upcoming', limit: 10 }),
  ])

  return NextResponse.json({
    success: true,
    stats,
    doctor: profile,
    todayAppointments: today,
    upcomingAppointments: upcoming,
  })
}
