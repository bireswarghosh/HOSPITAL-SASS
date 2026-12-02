import { NextResponse, type NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `GET /api/activity-log/record-lifecycle` - the complete chronological audit
 * chain for one record (creation -> revisions -> deletion), used by the
 * "Full Lifecycle Version Control & Field Variance Audit" modal on
 * `/table-data`.
 *
 * Query: `patientId`, `patientName`, `regId`, `page`, `search`. Every value is
 * optional; the caller (the visit row) normally supplies a couple of them and
 * matching is deliberately loose, because the legacy logger wrote the same
 * record under different identifiers over time (visit id, registration id,
 * case number, patient name).
 *
 * Access is the same as the visit list that opens the modal - any signed-in
 * hospital user - and every row is tenant-scoped, so this cannot become a
 * cross-hospital read. `page_visit` and `login` rows are filtered out: they
 * mention the record but are not changes to it.
 */

const LIST_COLUMNS = {
  id: true,
  userId: true,
  username: true,
  action: true,
  page: true,
  details: true,
  ipAddress: true,
  location: true,
  userAgent: true,
  createdAt: true,
  reason: true,
  fieldChanges: true,
  snapshot: true,
  patientId: true,
} as const

const MAX_TERM = 160
const MAX_ROWS = 100

function term(value: string | null): string {
  return (value ?? '').trim().slice(0, MAX_TERM)
}

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const patientId = term(searchParams.get('patientId'))
  const patientName = term(searchParams.get('patientName'))
  const regId = term(searchParams.get('regId'))
  const page = term(searchParams.get('page'))
  const search = term(searchParams.get('search'))

  const terms = new Set<string>()
  if (patientId) terms.add(patientId)
  if (regId) terms.add(regId)
  if (patientName && patientName.toUpperCase() !== 'N/A') terms.add(patientName)
  if (search) terms.add(search)

  if (terms.size === 0) {
    return NextResponse.json({ success: true, lifecycle: [], total: 0 })
  }

  // Each term may appear as the exact `patientId`, inside the human details, or
  // inside the JSON snapshot (where only the patient name is normally found).
  const or: Prisma.activity_logWhereInput[] = []
  for (const value of terms) {
    or.push({ patientId: { equals: value } })
    or.push({ details: { contains: value, mode: 'insensitive' } })
    or.push({ fieldChanges: { contains: value, mode: 'insensitive' } })
  }

  const and: Prisma.activity_logWhereInput[] = [
    { OR: or },
    { NOT: { action: { in: ['page_visit', 'login'] } } },
  ]
  if (page) and.push({ page: { contains: page, mode: 'insensitive' } })

  const lifecycle = await prisma.activity_log.findMany({
    where: { hospital_id: session.hospitalId, AND: and },
    select: LIST_COLUMNS,
    orderBy: { createdAt: 'asc' },
    take: MAX_ROWS,
  })

  return NextResponse.json({ success: true, lifecycle, total: lifecycle.length })
}
