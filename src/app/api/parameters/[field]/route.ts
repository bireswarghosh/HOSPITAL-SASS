import { NextResponse } from 'next/server'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { INDOOR_FIELDS, updateIndoorParameters } from '@/lib/parameters'

/**
 * Inline single-field save for the Indoor Parameter Setup screen. The field is
 * checked against the allowlist in `src/lib/parameters.ts`, so only real
 * `paramiterindoor` columns can be written.
 */
export async function PUT(request: Request, { params }: { params: Promise<{ field: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { field } = await params
  if (!INDOOR_FIELDS.has(field)) {
    return NextResponse.json({ success: false, message: 'Unknown parameter' }, { status: 400 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON' }, { status: 400 })
  }
  const value = body?.value ?? body

  try {
    const data = await updateIndoorParameters(tenant.hospitalId, { [field]: value })
    return NextResponse.json({ success: true, data: { [field]: data[field] } })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to save parameter' },
      { status: 500 }
    )
  }
}
