import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

type Row = {
  id: number
  name: string
  email: string
  phone: string
  test_id: number
  patient_id: number
  booking_date: Date | null
  status: string | null
  created_at: Date
  appointment_date: Date | null
  appointment_time: Date | null
  diagnostic_prescription: string | null
  collection_type: string | null
  advance_amount: unknown
  due_amount: unknown
  payment_status: string | null
  receipt_no: string | null
  booking_group_id: string | null
}

/**
 * Diagnostic booking cockpit feed — reads the mirrored `diagnostic_bookings`
 * table (same source as the Vite DiagnosticBookingList) with test names and
 * financial columns, plus date/status/collection/search filters.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()

  const sp = request.nextUrl.searchParams
  const from = sp.get('from') ?? ''
  const to = sp.get('to') ?? ''
  const status = (sp.get('status') ?? '').trim()
  const collection = (sp.get('collection') ?? '').trim()
  const search = (sp.get('search') ?? '').trim()

  const where: string[] = ['1 = 1']
  const params: unknown[] = []

  if (tenant) {
    params.push(tenant.hospitalId)
    // Strict tenant scope: legacy NULL rows were backfilled to the default hospital.
    // NOTE: the placeholder must keep the `$`, otherwise the literal value is
    // compared against hospital_id and the list always comes back empty.
    where.push(`hospital_id = $${params.length}`)
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    params.push(from)
    where.push(`booking_date >= $${params.length}::date`)
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    params.push(to)
    where.push(`booking_date < ($${params.length}::date + INTERVAL '1 day')`)
  }
  if (status && status !== 'all') {
    if (status === 'completed') {
      where.push(`status IN ('completed','complete')`)
    } else {
      params.push(status)
      where.push(`status = $${params.length}`)
    }
  }
  if (collection && collection !== 'all') {
    params.push(collection)
    where.push(`COALESCE(collection_type,'center_visit') = $${params.length}`)
  }
  if (search) {
    params.push(`%${search}%`)
    where.push(
      `(name ILIKE $${params.length} OR phone ILIKE $${params.length} OR receipt_no ILIKE $${params.length} OR CAST(id AS text) ILIKE $${params.length})`
    )
  }

  try {
    const rows = await prisma.$queryRawUnsafe<Row[]>(
      `SELECT id, name, email, phone, test_id, patient_id, booking_date, status,
              created_at, appointment_date, appointment_time, diagnostic_prescription,
              collection_type, advance_amount, due_amount, payment_status, receipt_no,
              booking_group_id
         FROM diagnostic_bookings
        WHERE ${where.join(' AND ')}
        ORDER BY id DESC
        LIMIT 500`,
      ...params
    )

    const testIds = [...new Set(rows.map((r) => r.test_id))]
    const tests = testIds.length
      ? await prisma.test.findMany({
          where: { TestId: { in: testIds } },
          select: { TestId: true, Test: true, Rate: true },
        })
      : []
    const testMap = new Map(tests.map((t) => [t.TestId, t]))

    const bookings = rows.map((r) => {
      const test = testMap.get(r.test_id)
      return {
        ...r,
        test_name:
          r.test_id === 0 && r.diagnostic_prescription
            ? 'Prescription Upload (Doctor Slip)'
            : test?.Test ?? `Test #${r.test_id}`,
        test_rate: Number(test?.Rate ?? 0),
        advance_amount: Number(r.advance_amount ?? 0),
        due_amount: Number(r.due_amount ?? 0),
      }
    })

    const total = bookings.length
    const pending = bookings.filter((b) => (b.status || 'pending') === 'pending').length
    const completed = bookings.filter((b) => ['completed', 'complete'].includes(b.status || '')).length
    const home = bookings.filter((b) => b.collection_type === 'home_collection').length
    const lab = total - home
    const advance = bookings.reduce((s, b) => s + b.advance_amount, 0)

    return NextResponse.json({
      success: true,
      bookings,
      stats: { total, pending, completed, home, lab, advance },
    })
  } catch (err) {
    console.error('Diagnostic bookings error:', err)
    return NextResponse.json({ success: false, message: 'Failed to load diagnostic bookings' }, { status: 500 })
  }
}
