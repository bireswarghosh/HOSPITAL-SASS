import { NextRequest } from 'next/server'
import { POST as verifyPost } from '@/app/api/v1/patient/payments/verify/route'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * `POST /api/v1/patient/bookings/ambulance/[id]/payment/verify` —
 * verifies Razorpay payment (or marks Cash) for the ambulance booking `{id}`.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const { id } = await params
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const wrapped = new NextRequest(request.url, {
    method: 'POST',
    headers: request.headers,
    body: JSON.stringify({ ...body, booking_type: 'ambulance', booking_id: Number(id) }),
  })
  return verifyPost(wrapped)
}
