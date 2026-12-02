import { NextResponse, type NextRequest } from 'next/server'
import { requireDoctor } from '@/lib/doctor-auth'
import { listDoctorAppointments } from '@/lib/doctor-api'
import type { DoctorAppointmentFilter } from '@/lib/doctor-api'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth

  const params = request.nextUrl.searchParams
  const scope = (params.get('scope') ?? 'all') as DoctorAppointmentFilter['scope']
  const type = (params.get('type') ?? 'all') as DoctorAppointmentFilter['type']
  const status = (params.get('status') ?? 'all').toLowerCase()
  const appointments = await listDoctorAppointments(auth.doctorId, auth.hospitalId, {
    scope,
    type,
    status,
    limit: Number(params.get('limit') ?? 200),
  })
  return NextResponse.json({ success: true, count: appointments.length, appointments })
}
