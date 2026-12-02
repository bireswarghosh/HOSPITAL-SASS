import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'

export const dynamic = 'force-dynamic'

const LEAD_SELECT = {
  id: true,
  hospital_name: true,
  business_type: true,
  speciality: true,
  hospital_email: true,
  phone: true,
  address: true,
  city: true,
  state: true,
  pin_code: true,
  no_of_beds: true,
  contact_name: true,
  contact_email: true,
  contact_phone: true,
  notes: true,
  status: true,
  demo_hospital_id: true,
  demo_username: true,
  demo_issued_at: true,
  converted_hospital_id: true,
  created_at: true,
} as const

/**
 * GET /api/saas-admin/leads — demo-request inbox. Newest first, optional
 * `?status=new|contacted|demo_given|converted|rejected`. Platform session required.
 */
export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access

  const status = (request.nextUrl.searchParams.get('status') ?? '').trim()
  const rows = await prisma.hospital_lead.findMany({
    where: status ? { status } : {},
    orderBy: { created_at: 'desc' },
    select: LEAD_SELECT,
  })
  return NextResponse.json({ success: true, data: rows })
}
