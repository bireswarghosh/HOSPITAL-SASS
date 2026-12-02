import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { id } = await params
  const doctorId = parseInt(id, 10)
  if (Number.isNaN(doctorId)) {
    return NextResponse.json({ success: false, message: 'Invalid doctor id' }, { status: 400 })
  }

  const data = await prisma.vrate.findMany({
    where: { DoctorId: doctorId },
    orderBy: { VisitTypeId: 'asc' },
    select: {
      id: true,
      DoctorId: true,
      VisitTypeId: true,
      Rate: true,
      ServiceCh: true,
      GroupA: true,
      GroupB: true,
      GroupC: true,
      GroupD: true,
      visittype: { select: { VisitType: true } },
    },
  })

  const rows = data.map((r) => ({
    id: r.id,
    DoctorId: r.DoctorId,
    VisitTypeId: r.VisitTypeId,
    VisitType: r.visittype?.VisitType ?? '',
    Rate: r.Rate,
    ServiceCh: r.ServiceCh,
    GroupA: r.GroupA,
    GroupB: r.GroupB,
    GroupC: r.GroupC,
    GroupD: r.GroupD,
  }))

  return NextResponse.json({ success: true, data: rows })
}

/**
 * Port of legacy `POST /doctormaster/:id/rates` — the "Visit Type Rates"
 * grid inside the modal's Rates & Settings tab.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy deleted every existing row and re-inserted the non-empty ones, one
 *    `INSERT` per visit type, outside a transaction — a failure halfway through
 *    left the doctor with a partial rate card. This is a single transaction.
 * 2. Legacy skipped a row when `Rate || ServiceCh || GroupA … || GroupD` was
 *    falsy, so a rate card that used *only* service charge or only group
 *    discounts was silently dropped. Kept here, deliberately: the "0 means
 *    unset" reading is what the legacy grid displayed too.
 * 3. Legacy's `updateRate` only ever created entries the user typed into, so
 *    untouched visit types were absent from the payload and dropped by the
 *    delete-all. Kept.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { id } = await params
  const doctorId = parseInt(id, 10)
  if (Number.isNaN(doctorId)) {
    return NextResponse.json({ success: false, message: 'Invalid doctor id' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as { rates?: unknown } | null
  if (!body || !Array.isArray(body.rates)) {
    return NextResponse.json({ success: false, message: 'rates must be an array' }, { status: 400 })
  }

  const existing = await prisma.doctormaster.findFirst({
    where: { DoctorId: doctorId, hospital_id: tenant.hospitalId },
    select: { DoctorId: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
  }

  const toAmount = (value: unknown) => {
    const n = Number(value)
    return Number.isFinite(n) ? n : 0
  }

  const rows = body.rates
    .map((entry) => {
      const r = (entry ?? {}) as Record<string, unknown>
      const visitTypeId = Number(r.VisitTypeId)
      if (!Number.isInteger(visitTypeId) || visitTypeId <= 0) return null
      return {
        VisitTypeId: visitTypeId,
        Rate: toAmount(r.Rate),
        ServiceCh: toAmount(r.ServiceCh),
        GroupA: toAmount(r.GroupA),
        GroupB: toAmount(r.GroupB),
        GroupC: toAmount(r.GroupC),
        GroupD: toAmount(r.GroupD),
      }
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)

  const keep = rows.filter(
    (r) => r.Rate || r.ServiceCh || r.GroupA || r.GroupB || r.GroupC || r.GroupD
  )

  await prisma.$transaction([
    prisma.vrate.deleteMany({ where: { DoctorId: doctorId } }),
    ...keep.map((r) => prisma.vrate.create({ data: { ...r, DoctorId: doctorId } as never })),
  ])

  return NextResponse.json({ success: true, message: 'Doctor rates saved successfully' })
}