import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { logApiError } from '@/lib/api-log'
import { getHospitalDetail } from '@/lib/monitoring/queries'

/**
 * `GET /api/saas-admin/monitoring/hospitals/[id]`
 *
 * Read-only: one hospital's monitoring detail — latest snapshot, activity and
 * error trends, recent incidents.
 */
type Ctx = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const hospitalId = Number(id)
  if (!Number.isInteger(hospitalId)) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 400,
      message: 'Invalid hospital id',
    })
    return NextResponse.json({ success: false, message: 'Invalid hospital id' }, { status: 400 })
  }

  try {
    const data = await getHospitalDetail(hospitalId)
    if (!data) {
      await logApiError({
        method: request.method,
        path: request.nextUrl.pathname,
        status: 404,
        message: 'Hospital not found',
      })
      return NextResponse.json({ success: false, message: 'Hospital not found' }, { status: 404 })
    }
    return NextResponse.json({ success: true, data })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Hospital monitoring read failed',
    })
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Hospital monitoring read failed' },
      { status: 500 }
    )
  }
}