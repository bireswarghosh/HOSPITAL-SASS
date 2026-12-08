import { NextRequest } from 'next/server'
import { POST as createOrderPost } from '@/app/api/v1/patient/payments/create-order/route'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/**
 * `POST /api/v1/patient/bookings/ambulance/[id]/payment/create-order` —
 * creates a Razorpay order for the patient's ambulance booking `{id}`.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const { id } = await params
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const wrapped = new NextRequest(request.url, {
    method: 'POST',
    headers: request.headers,
    body: JSON.stringify({ ...body, booking_type: 'ambulance', booking_id: Number(id) }),
  })
  return createOrderPost(wrapped)
}
