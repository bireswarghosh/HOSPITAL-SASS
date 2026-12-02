import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/** Page field -> nursing-portal column. */
const FIELD_MAP: Record<string, string> = {
  Nurse: 'nurse_name',
  nurse_name: 'nurse_name',
  phone_number: 'phone_number',
  qualification: 'qualification',
  specialization: 'specialization',
  experience: 'experience_years',
  experience_years: 'experience_years',
  shift: 'shift_preference',
  shift_preference: 'shift_preference',
  status: 'status',
  Add1: 'address',
  address: 'address',
  alternate_phone: 'alternate_phone',
  email: 'email',
  gender: 'gender',
  photo_url: 'photo_url',
}

const INTEGER_FIELDS = new Set(['experience_years'])

/** `PUT /api/nurses/[id]` — partial update in `appointment_booking_app_nurses`. */
export async function PUT(request: Request, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const nurseId = Number(id)
  if (!Number.isInteger(nurseId)) {
    return NextResponse.json({ success: false, message: 'Invalid nurse id' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ success: false, message: 'Invalid body' }, { status: 400 })

  try {
    const sets: string[] = []
    const values: unknown[] = []
    const seen = new Set<string>()
    for (const [key, raw] of Object.entries(body)) {
      const column = FIELD_MAP[key]
      if (!column || seen.has(column)) continue
      seen.add(column)
      sets.push(`"${column}" = $${values.length + 1}`)
      if (INTEGER_FIELDS.has(column)) {
        values.push(raw === '' || raw === null || raw === undefined ? 0 : Math.trunc(Number(raw) || 0))
      } else {
        values.push(raw === null || raw === undefined ? null : String(raw))
      }
    }
    if (sets.length === 0) {
      return NextResponse.json({ success: false, message: 'Nothing to update' }, { status: 400 })
    }
    values.push(nurseId)
    await prisma.$executeRawUnsafe(
      `UPDATE appointment_booking_app_nurses SET ${sets.join(', ')} WHERE id = $${values.length}`,
      ...values
    )
    return NextResponse.json({ success: true, message: 'Nurse updated' })
  } catch (e) {
    console.error('Nurse update error:', e)
    return NextResponse.json({ success: false, message: 'Failed to update nurse' }, { status: 500 })
  }
}

/** `DELETE /api/nurses/[id]` — soft-delete from the nursing portal table. */
export async function DELETE(_request: Request, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const nurseId = Number(id)
  if (!Number.isInteger(nurseId)) {
    return NextResponse.json({ success: false, message: 'Invalid nurse id' }, { status: 400 })
  }
  try {
    await prisma.$executeRawUnsafe(
      `UPDATE appointment_booking_app_nurses SET is_active = 0 WHERE id = $1`,
      nurseId
    )
    return NextResponse.json({ success: true, message: 'Nurse removed' })
  } catch (e) {
    console.error('Nurse delete error:', e)
    return NextResponse.json({ success: false, message: 'Failed to delete nurse' }, { status: 500 })
  }
}
