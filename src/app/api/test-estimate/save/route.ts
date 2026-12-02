import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { saveEstimate } from '@/lib/test-estimate-history'

export const dynamic = 'force-dynamic'

/**
 * Stores a copy of the current estimate, tagged with the patient name and
 * WhatsApp number, so it can be recalled from the History tab. Saving is always
 * an explicit user action; browsing or exporting a PDF does not write a row.
 */
export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>

  try {
    const result = await saveEstimate({
      patientName: b.patientName,
      patientPhone: b.patientPhone,
      testIds: b.testIds,
      hospitalId: tenant.hospitalId,
      userId: session.userId ?? null,
    })
    if (!result.ok) {
      return NextResponse.json({ success: false, message: result.message }, { status: 400 })
    }
    return NextResponse.json({ success: true, data: result.value }, { status: 201 })
  } catch (e) {
    console.error('test-estimate save error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
