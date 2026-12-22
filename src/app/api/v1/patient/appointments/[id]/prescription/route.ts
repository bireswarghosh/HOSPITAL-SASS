import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { getPrescriptionByAppointmentForRole } from '@/lib/doctor-prescriptions'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/appointments/[id]/prescription` - returns the doctor's
 * structured prescription, clinical notes, or uploaded file URL for an appointment owned by the
 * signed-in patient.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const { id } = await context.params
  const appointmentId = Number(id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }

  const hospitalId = await resolvePatientHospital(session)
  if (!hospitalId) {
    return NextResponse.json({ success: false, message: 'Hospital not resolved' }, { status: 400 })
  }

  try {
    const appt = await prisma.appointment_booking_app_appointments.findFirst({
      where: { id: appointmentId, patient_id: session.patientId, hospital_id: hospitalId },
      include: { doctormaster: { select: { Doctor: true, Qualification: true } } },
    })
    if (!appt) {
      return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
    }

    const structured = await getPrescriptionByAppointmentForRole({
      appointmentId,
      hospitalId,
      userId: session.patientId,
      role: 'patient',
    }).catch(() => null)

    const rawRx = appt.prescription_by_doctor?.trim() || null
    const isFile = Boolean(rawRx && (rawRx.startsWith('http') || rawRx.startsWith('/') || rawRx.startsWith('uploads/')))
    const uploadedFileUrl =
      structured?.prescription_file_url ||
      (isFile && rawRx
        ? (rawRx.startsWith('http') || rawRx.startsWith('/') ? rawRx : `/${rawRx}`)
        : null)

    return NextResponse.json({
      success: true,
      has_prescription: Boolean(rawRx || structured),
      prescription_id: structured?.id ?? null,
      appointment_id: appt.id,
      doctor_id: appt.doctor_id,
      doctor_name: appt.doctormaster?.Doctor ?? 'Doctor',
      doctor_qualification: appt.doctormaster?.Qualification ?? '',
      date: appt.date,
      time: appt.time,
      appointment_type: appt.appointment_type,
      status: appt.status,
      diagnosis: structured?.diagnosis ?? null,
      consultation_notes: structured?.consultation_notes ?? rawRx,
      follow_up_date: structured?.follow_up_date ?? null,
      medicines: structured?.medicines ?? [],
      advice: structured?.advice ?? null,
      pdf_url: structured?.pdf_url ?? null,
      prescription_by_doctor: rawRx,
      prescription_file_url: uploadedFileUrl,
      prescription: structured,
    })
  } catch (e) {
    console.error('patient appointment prescription error:', e)
    return NextResponse.json({ success: false, message: 'Could not load prescription' }, { status: 500 })
  }
}
