import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * Search patients for appointment booking / health card issue.
 * GET /api/v1/appointment-booking/patients?page=1&limit=10&search=query
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    const tenant = await getTenant()
    if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search') || ''
    const page = Math.max(1, parseInt(searchParams.get('page') || '1'))
    const limit = Math.min(parseInt(searchParams.get('limit') || '10'), 50)
    const skip = (page - 1) * limit

    const where: any = { hospital_id: tenant.hospitalId }
    if (search) {
      where.OR = [
        { full_name: { contains: search } },
        { phone_no: { contains: search } },
        { email: { contains: search } },
        { registration_no: { contains: search } },
      ]
    }

    const [data, total] = await Promise.all([
      (prisma as any).patient_registration.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          registration_no: true,
          full_name: true,
          phone_no: true,
          email: true,
          age: true,
          sex: true,
          address: true,
        },
      }),
      (prisma as any).patient_registration.count({ where }),
    ])

    const patients = data.map((p: any) => ({
      id: p.id,
      registrationId: p.registration_no,
      fullName: p.full_name,
      mobileNo: p.phone_no,
      email: p.email,
      age: p.age,
      sex: p.sex,
      address: p.address,
    }))

    return NextResponse.json({ success: true, data: patients, total })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not load patients' }, { status: 500 })
  }
}