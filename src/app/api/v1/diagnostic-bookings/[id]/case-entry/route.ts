import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * `PUT /api/v1/diagnostic-bookings/{id}/case-entry` — link or update the
 * Outdoor Case Entry reference (`case_entry_id`, `case_entry_status`) on a
 * diagnostic booking, strictly scoped to `hospital_id`.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid booking id' }, { status: 400 })
  }

  try {
    const existing = await prisma.diagnostic_bookings.findFirst({
      where: { id, hospital_id: hospitalId },
      select: { id: true, case_entry_id: true, case_entry_status: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Diagnostic booking not found' }, { status: 404 })
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const caseEntryId = Number(body.case_entry_id ?? body.caseEntryId)
    const caseEntryStatus =
      typeof body.case_entry_status === 'string' && body.case_entry_status.trim()
        ? body.case_entry_status.trim().slice(0, 50)
        : 'linked'

    if (!Number.isInteger(caseEntryId) || caseEntryId <= 0) {
      return NextResponse.json({ success: false, message: 'Valid case_entry_id is required' }, { status: 400 })
    }

    const updated = await prisma.diagnostic_bookings.update({
      where: { id },
      data: {
        case_entry_id: caseEntryId,
        case_entry_status: caseEntryStatus,
        status: 'confirmed',
      },
    })

    return NextResponse.json({ success: true, booking: updated })
  } catch (e) {
    console.error('diagnostic booking case-entry error:', e)
    return NextResponse.json({ success: false, message: 'Failed to link case entry' }, { status: 500 })
  }
}
