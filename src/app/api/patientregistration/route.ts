import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

function getSessionYear(d: Date = new Date()): string {
  const yy = String(d.getFullYear()).slice(-2)
  const nextYy = String(d.getFullYear() + 1).slice(-2)
  return `${yy}-${nextYy}`
}

function toISTTimeString(d: Date = new Date()): string {
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })
}

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10) || 20))
  const startDate = searchParams.get('startDate')
  const endDate = searchParams.get('endDate')
  const phone = searchParams.get('phone')
  const patientName = searchParams.get('patientName')
  const registrationNo = searchParams.get('registrationNo')
  const sex = searchParams.get('sex')
  const doctorId = searchParams.get('doctorId')
  const search = searchParams.get('search')

  const where: Record<string, unknown> = { hospital_id: tenant.hospitalId }

  if (search) {
    // PhoneNo is matched case-insensitively here to match the dedicated `phone`
    // filter below; the `search` box on the patient-history page searches phones.
    ;(where as Record<string, unknown>).OR = [
      { PatientName: { contains: search, mode: 'insensitive' } },
      { PhoneNo: { contains: search, mode: 'insensitive' } },
      { RegistrationNo: { contains: search, mode: 'insensitive' } },
      { RegistrationId: { contains: search, mode: 'insensitive' } },
    ]
  }
  if (startDate) (where as Record<string, unknown>).RegistrationDate = { ...(where.RegistrationDate as object ?? {}), gte: new Date(startDate) }
  if (endDate) (where as Record<string, unknown>).RegistrationDate = { ...(where.RegistrationDate as object ?? {}), lte: new Date(endDate) }
  if (phone) (where as Record<string, unknown>).PhoneNo = { contains: phone, mode: 'insensitive' }
  if (patientName) (where as Record<string, unknown>).PatientName = { contains: patientName, mode: 'insensitive' }
  if (registrationNo) (where as Record<string, unknown>).RegistrationNo = { contains: registrationNo, mode: 'insensitive' }
  if (sex) (where as Record<string, unknown>).Sex = sex
  if (doctorId) (where as Record<string, unknown>).DoctorId = parseInt(doctorId, 10)

  const skip = (page - 1) * limit

  const [data, total] = await Promise.all([
    prisma.patientregistration.findMany({
      where,
      orderBy: { RegistrationDate: 'desc' },
      skip,
      take: limit,
    }),
    prisma.patientregistration.count({ where }),
  ])

  return NextResponse.json({
    success: true,
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  })
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  // Strip client-controlled ID fields
  delete body.RegistrationId
  delete body.RegistrationNo
  delete body.RegistrationDate
  delete body.RegistrationTime
  delete body.hospital_id
  delete body.hospitalId

  const now = new Date()
  const sessionYr = getSessionYear(now)

  // tenant-scoped sequence: MAX numeric prefix where RegistrationId ends with sessionYr
  // Prisma: find first ordered desc where hospital_id and RegistrationId endsWith sessionYr
  const last = await prisma.patientregistration.findFirst({
    where: { hospital_id: tenant.hospitalId, RegistrationId: { endsWith: `/${sessionYr}` } },
    orderBy: { RegistrationId: 'desc' },
    select: { RegistrationId: true },
  })

  let nextNum = 1
  if (last?.RegistrationId) {
    const prefix = last.RegistrationId.split('/')[0]
    const parsed = parseInt(prefix, 10)
    if (!Number.isNaN(parsed)) nextNum = parsed + 1
  }

  const registrationId = `${String(nextNum).padStart(6, '0')}/${sessionYr}`
  const registrationNo = `S-${registrationId}`
  const time = toISTTimeString(now)

  // Normalize phone: trim, remove spaces
  if (typeof body.PhoneNo === 'string') {
    body.PhoneNo = (body.PhoneNo as string).trim()
  }

  // TotAmount fallback if not provided but RegCh/AdvAmt/Discount present
  if (body.TotAmount == null && (body.RegCh != null || body.AdvAmt != null || body.Discount != null)) {
    const rc = Number(body.RegCh ?? 0) || 0
    const adv = Number(body.AdvAmt ?? 0) || 0
    const disc = Number(body.Discount ?? 0) || 0
    // legacy TotAmount appears to be RegCh - Discount; keep as provided logic
    body.TotAmount = rc - disc
    void adv
  }

  const createData: Record<string, unknown> = {
    RegistrationId: registrationId,
    RegistrationNo: registrationNo,
    RegistrationDate: now,
    RegistrationTime: time,
    hospital_id: tenant.hospitalId,
  }
  for (const [k, v] of Object.entries(body)) createData[k] = v

  const data = await prisma.patientregistration.create({
    data: createData as never,
  })

  return NextResponse.json({ success: true, data }, { status: 201 })
}
