import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Ported from legacy `POST /emr/bulk-delete`
 * (`lords_backend-main/routes/emr.router.js`).
 *
 * Deletes detail rows by `SlNo` per table:
 * `{ RegistrationId, pastHistory:[], diagnosis:[], medicine:[],
 * complaints:[], investigations:[], adviceMedicine:[] }`.
 * The registration must belong to the caller's hospital - legacy matched
 * rows by `RegistrationId` alone.
 */

const TARGETS: [keyof Body, string][] = [
  ['pastHistory', 'pasthistorydtl'],
  ['diagnosis', 'diadtl'],
  ['medicine', 'opdmed'],
  ['complaints', 'chiefdtl'],
  ['investigations', 'invstdtl'],
  ['adviceMedicine', 'advmeddtl'],
]

type Body = {
  RegistrationId?: unknown
  pastHistory?: unknown[]
  diagnosis?: unknown[]
  medicine?: unknown[]
  complaints?: unknown[]
  investigations?: unknown[]
  adviceMedicine?: unknown[]
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  let body: Body
  try {
    body = (await request.json()) as Body
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  const registrationId = String(body.RegistrationId ?? '').trim()
  if (!registrationId) {
    return NextResponse.json({ success: false, message: 'RegistrationId is required' }, { status: 400 })
  }

  const owner = await prisma.patientregistration.findFirst({
    where: { hospital_id: tenant.hospitalId, RegistrationId: registrationId },
    select: { RegistrationId: true },
  })
  if (!owner) {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }

  try {
    let deleted = 0
    await prisma.$transaction(async (tx) => {
      for (const [key, table] of TARGETS) {
        const raw = body[key] as unknown
        const list: unknown[] = Array.isArray(raw) ? raw : []
        const slNos = list
          .map((v: unknown) => parseInt(String(v), 10))
          .filter((n: number) => Number.isFinite(n))
        for (const slNo of slNos) {
          const n = await tx.$executeRawUnsafe(
            `DELETE FROM "${table}" WHERE "RegistrationId" = $1 AND "SlNo" = $2::integer`,
            registrationId,
            slNo
          )
          deleted += Number(n) || 0
        }
      }
    })
    return NextResponse.json({ success: true, message: 'EMR records deleted successfully', deleted })
  } catch (e) {
    console.error('[emr/bulk-delete] failed', e)
    return NextResponse.json({ success: false, message: 'Could not delete EMR records' }, { status: 500 })
  }
}
