import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { prepareFinalBill } from '@/lib/final-bill-prepare'

export const dynamic = 'force-dynamic'

/**
 * GET /api/fb/prepare?admissionId=<id>
 *
 * Computes a complete Final Bill bundle for an admission in one tenant-scoped
 * call, ported from the legacy `FinalBillingAddCopy.jsx` add flow. The client
 * add screen calls this after the admission is picked and renders the returned
 * heads / itemized logs / settlement.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const admissionId = request.nextUrl.searchParams.get('admissionId')?.trim()
  if (!admissionId) {
    return NextResponse.json({ success: false, message: 'admissionId is required' }, { status: 400 })
  }

  const bill = await prepareFinalBill(admissionId, tenant.hospitalId)
  if (!bill) {
    return NextResponse.json({ success: false, message: 'Admission not found' }, { status: 404 })
  }

  return NextResponse.json({ success: true, data: bill })
}