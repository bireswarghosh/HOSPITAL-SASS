import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `POST /api/v1/patient-due-report/save-due` - save the daily due for one admission.
 *
 * Accepts both the legacy camelCase body (`admitionId`, `dueDate`,
 * `pharmacyDue`, `hospitalDue`, `paymentType`) and the snake_case variant.
 * Staff session required; an existing row belonging to another hospital is
 * never overwritten.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getHospitalSession()
    if (!session) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    }
    const body = await req.json()

    const admitionId = body.admitionId ?? body.admition_id
    const dueDateRaw = body.dueDate ?? body.due_date
    const pharmacyDue = body.pharmacyDue ?? body.pharmacy_due
    const hospitalDue = body.hospitalDue ?? body.hospital_due
    const paymentType = body.paymentType ?? body.payment_type
    const remarks = body.remarks

    if (!admitionId || !dueDateRaw) {
      return NextResponse.json({ success: false, message: 'Missing required fields' }, { status: 400 })
    }

    const dueDate = new Date(`${String(dueDateRaw).slice(0, 10)}T00:00:00.000Z`)
    if (Number.isNaN(dueDate.getTime())) {
      return NextResponse.json({ success: false, message: 'Invalid due date' }, { status: 400 })
    }

    const key = { admition_id: String(admitionId), due_date: dueDate }
    const existing = await prisma.patient_daily_due.findFirst({
      where: key,
      select: { id: true, hospital_id: true },
    })
    if (existing && existing.hospital_id !== null && existing.hospital_id !== session.hospitalId) {
      return NextResponse.json({ success: false, message: 'Due record not found' }, { status: 404 })
    }

    const result = await prisma.patient_daily_due.upsert({
      where: {
        admition_id_due_date: { admition_id: String(admitionId), due_date: dueDate },
      },
      update: {
        hospital_id: session.hospitalId,
        pharmacy_due: pharmacyDue ?? null,
        hospital_due: hospitalDue ?? null,
        payment_type: paymentType ?? null,
        remarks: remarks ?? null,
        updated_at: new Date(),
      },
      create: {
        hospital_id: session.hospitalId,
        admition_id: String(admitionId),
        due_date: dueDate,
        pharmacy_due: pharmacyDue ?? null,
        hospital_due: hospitalDue ?? null,
        payment_type: paymentType ?? null,
        remarks: remarks ?? null,
      },
    })

    return NextResponse.json({ success: true, data: result })
  } catch (err) {
    return NextResponse.json({ success: false, error: (err as Error).message }, { status: 500 })
  }
}
