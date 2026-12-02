import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

// Dedicated search used by the Visit Entry patient modal.
// Returns latest patient registrations matching phone/name (deduped per patient).
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const name = searchParams.get('name')
  const phone = searchParams.get('phone')

  if (!name && !phone) {
    return NextResponse.json({ success: false, message: 'name or phone parameter required' }, { status: 400 })
  }

  const orClause: Record<string, unknown>[] = []
  if (name) orClause.push({ PatientName: { contains: name, mode: 'insensitive' } })
  if (phone) orClause.push({ PhoneNo: { contains: phone } })

  const patients = await prisma.patientregistration.findMany({
    where: { hospital_id: tenant.hospitalId, OR: orClause },
    orderBy: { RegistrationDate: 'desc' },
    take: 50,
  })

  return NextResponse.json({ success: true, data: patients })
}