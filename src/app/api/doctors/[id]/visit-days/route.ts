import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * The `doctorvisitdt.VDay` codes the table already holds, in the check-box
 * order the modal shows (Sunday first).
 *
 * Tuesday is `TUS`, not `TUE` — that is what every existing row uses, and
 * reports match on it, so it is what gets written back. Writes preserve the
 * typo deliberately; see the note on PUT below.
 */
const DAY_CODES = ['SUN', 'MON', 'TUS', 'WED', 'THU', 'FRI', 'SAT'] as const

/**
 * Maps a stored `VDay` onto a 0-6 index, or `null` when it is not a day.
 *
 * Two formats are accepted because both are in the table: the three-letter
 * codes, and the bare `0`-`6` index that legacy's `PUT /doctorvisitdt/:id`
 * wrote when it inserted whatever the modal's checkbox value happened to be.
 */
function toDayIndex(value: unknown): number | null {
  const text = String(value ?? '').trim().toUpperCase()
  if (/^[0-6]$/.test(text)) return Number(text)
  const byCode = DAY_CODES.findIndex((code) => code === text)
  if (byCode >= 0) return byCode
  // Spellings that no row uses today, tolerated so a hand-edited row still reads.
  const aliases: Record<string, number> = { TUE: 2, THURS: 4, THUR: 4, SUNDAY: 0, SATURDAY: 6 }
  return Object.prototype.hasOwnProperty.call(aliases, text) ? aliases[text] : null
}

/**
 * Port of legacy `GET /doctorvisitdt/:doctorId`.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy returned the raw `doctorvisitdt` rows and the modal assigned them
 *    straight to `formData.VisitDays`, then tested with
 *    `VisitDays.includes(day.id)` where `day.id` was a *number* and the rows
 *    were *objects*. That never matched, so the modal always opened with every
 *    day unticked no matter what was stored, and saving it wiped the doctor's
 *    visit days. This returns plain day indices, so the boxes reflect reality.
 * 2. Legacy was not tenant-scoped (single-tenant install); this one is.
 */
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

  const rows = (await prisma.$queryRaw`
    SELECT "VDay", "VisitOurId" FROM doctorvisitdt
    WHERE "DoctorId" = ${doctorId} AND ("hospital_id" = ${tenant.hospitalId} OR "hospital_id" IS NULL)
    ORDER BY "VDay"
  `) as unknown as Array<{ VDay: string | null; VisitOurId: number | null }>

  const days = rows
    .map((r) => toDayIndex(r.VDay))
    .filter((d): d is number => d !== null)
    .sort((a, b) => a - b)

  return NextResponse.json({ success: true, data: days })
}

/**
 * Port of legacy `PUT /doctorvisitdt/:doctorId` — replace all of a doctor's
 * visit days with the ticked set.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy stored the raw checkbox values, i.e. the string `'0'`..`'6'`,
 *    while the table it read back held three-letter codes. Ticking one box in
 *    the modal therefore produced a row in a format nothing else understood.
 *    The three-letter codes are written here instead.
 * 2. Legacy's `INSERT INTO ... VALUES ?` bulk form is a `mysql` driver
 *    extension; each day is inserted explicitly here. The delete-all and
 *    re-insert are in one transaction, as in legacy.
 * 3. Legacy's `visitour` id defaulted to `1`; that is kept. The `visitour`
 *    table is empty, so the column is an orphan key legacy never validated.
 * 4. Legacy was not tenant-scoped (single-tenant install); new rows are
 *    stamped with the session's hospital so the tenant-scoped read above
 *    finds them.
 */
export async function PUT(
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

  const body = (await request.json().catch(() => null)) as { days?: unknown } | null
  if (!body || !Array.isArray(body.days)) {
    return NextResponse.json({ success: false, message: 'Days must be an array' }, { status: 400 })
  }

  const existing = await prisma.doctormaster.findFirst({
    where: { DoctorId: doctorId, hospital_id: tenant.hospitalId },
    select: { DoctorId: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
  }

  const days = Array.from(
    new Set(
      body.days
        .map((d) => (typeof d === 'string' ? toDayIndex(d) : Number.isInteger(Number(d)) ? Number(d) : null))
        .filter((d): d is number => d !== null && d >= 0 && d <= 6)
    )
  ).sort((a, b) => a - b)

  await prisma.$transaction([
    prisma.$executeRaw`DELETE FROM doctorvisitdt WHERE "DoctorId" = ${doctorId}`,
    ...days.map((d) =>
      prisma.$executeRaw`
        INSERT INTO doctorvisitdt ("DoctorId", "VDay", "VisitOurId", "hospital_id")
        VALUES (${doctorId}, ${DAY_CODES[d]}, 1, ${tenant.hospitalId})
      `
    ),
  ])

  return NextResponse.json({ success: true, message: 'Doctor visit days updated successfully', data: days })
}
