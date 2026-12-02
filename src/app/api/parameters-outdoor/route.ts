import { NextResponse } from 'next/server'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { getOutdoorParameters, updateOutdoorParameters } from '@/lib/parameters'

/**
 * Outdoor (OPD) parameter setup. Reads and writes the tenant's
 * `paramiteroutdoor` row instead of the old in-memory placeholder.
 */
export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  try {
    const data = await getOutdoorParameters(tenant.hospitalId)
    return NextResponse.json({ success: true, data })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to load parameters' },
      { status: 500 }
    )
  }
}

export async function PUT(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON' }, { status: 400 })
  }
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ success: false, message: 'Invalid payload' }, { status: 400 })
  }

  try {
    const data = await updateOutdoorParameters(tenant.hospitalId, body)
    return NextResponse.json({ success: true, data })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to save parameters' },
      { status: 500 }
    )
  }
}
