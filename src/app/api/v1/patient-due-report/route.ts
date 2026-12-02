import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { buildPatientDueReport, getNowIST } from '@/lib/patient-due-report'

/**
 * `GET /api/v1/patient-due-report` - the IPD patient-wise due report.
 *
 * New style: `?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&filterMode=active|dateRange|saved&search=`
 * returns the five censuses (current in bed, admissions/discharges/final bills
 * in the period, discharged pending bill), per-patient bill breakdown, the
 * summary counters and the department breakdown - the payload the
 * `/PatientWiseDueDetails` screen renders.
 *
 * Legacy style: `?due_date=YYYY-MM-DD` still returns just the saved
 * `patient_daily_due` rows for that day.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const hasRange = searchParams.has('startDate') || searchParams.has('endDate')
    const dueDateParam = searchParams.get('due_date')

    // Backwards-compatible simple daily list.
    if (!hasRange && dueDateParam) {
      const date = new Date(dueDateParam)
      const dueDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
      const data = await prisma.patient_daily_due.findMany({
        where: { due_date: dueDate, hospital_id: session.hospitalId },
        orderBy: { id: 'desc' },
      })
      return NextResponse.json({ success: true, data })
    }

    const now = getNowIST()
    const startDate = searchParams.get('startDate') || now.dateStr
    const endDate = searchParams.get('endDate') || startDate
    const filterMode = searchParams.get('filterMode') || 'active'
    const search = searchParams.get('search') || ''

    const payload = await buildPatientDueReport({
      hospitalId: session.hospitalId,
      startDate,
      endDate,
      filterMode,
      search,
    })

    return NextResponse.json(payload)
  } catch (err) {
    console.error('[patient-due-report] failed', err)
    return NextResponse.json(
      { success: false, message: 'Server error generating patient due report', error: (err as Error).message },
      { status: 500 }
    )
  }
}

/**
 * `POST /api/v1/patient-due-report` - create/update a daily due record.
 *
 * Staff session required. See `/save-due` for the admission-level write used by the
 * billing screen.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    }
    const body = await req.json()
    const { admition_id, due_date, pharmacy_due, hospital_due, payment_type, remarks } = body
    if (!admition_id || !due_date) {
      return NextResponse.json({ success: false, message: 'Missing required fields' }, { status: 400 })
    }

    const dueDate = new Date(`${String(due_date).slice(0, 10)}T00:00:00.000Z`)

    // The unique key is (admition_id, due_date) with no tenant part, so a
    // blind upsert could overwrite another hospital's row for the same
    // admission. Refuse when the existing row belongs elsewhere.
    const dupeKey = { admition_id: String(admition_id), due_date: dueDate }
    const dupe = await prisma.patient_daily_due.findFirst({
      where: dupeKey,
      select: { id: true, hospital_id: true },
    })
    if (dupe && dupe.hospital_id !== null && dupe.hospital_id !== session.hospitalId) {
      return NextResponse.json({ success: false, message: 'Due record not found' }, { status: 404 })
    }

    const result = await prisma.patient_daily_due.upsert({
      where: {
        admition_id_due_date: { admition_id: String(admition_id), due_date: dueDate },
      },
      update: {
        pharmacy_due: pharmacy_due || null,
        hospital_due: hospital_due || null,
        payment_type: payment_type || null,
        remarks: remarks || null,
        hospital_id: session.hospitalId,
        updated_at: new Date(),
      },
      create: {
        admition_id: String(admition_id),
        due_date: dueDate,
        pharmacy_due: pharmacy_due || null,
        hospital_due: hospital_due || null,
        payment_type: payment_type || null,
        remarks: remarks || null,
        hospital_id: session.hospitalId,
      },
    })

    return NextResponse.json({ success: true, data: result })
  } catch (err) {
    return NextResponse.json({ success: false, error: (err as Error).message }, { status: 500 })
  }
}
