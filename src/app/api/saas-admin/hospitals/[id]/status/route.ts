import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { provisionTenantTestDefaults } from '@/lib/test-template-provisioning'
import { provisionMrdModule } from '@/lib/mrd/provisioning'

/**
 * `POST /api/saas-admin/hospitals/[id]/status`
 *
 * Hospital lifecycle transitions: `pending -> active` (approve),
 * `active -> suspended` (suspend), `suspended -> active` (reactivate).
 *
 * `resolveUserHospitalId` only admits users whose hospital is `active`, so a
 * suspension locks every member out of that hospital's dashboard immediately -
 * no second mechanism needed. Approving from `pending` is the "activate"
 * action the self-service register screen funnels signups towards.
 */

type Ctx = { params: Promise<{ id: string }> }

const TRANSITIONS: Record<string, string[]> = {
  pending: ['active'],
  active: ['suspended'],
  suspended: ['active'],
  expired: ['active'],
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const hospitalId = Number(id)
  if (!Number.isInteger(hospitalId)) {
    return NextResponse.json({ success: false, message: 'Invalid hospital id' }, { status: 400 })
  }

  let body: { status?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const next = body.status
  if (typeof next !== 'string' || !['active', 'suspended'].includes(next)) {
    return NextResponse.json({ success: false, message: 'Invalid target status' }, { status: 400 })
  }

  const hospital = await prisma.hospital.findUnique({ where: { hospital_id: hospitalId }, select: { hospital_id: true, hospital_name: true, status: true } })
  if (!hospital) return NextResponse.json({ success: false, message: 'Hospital not found' }, { status: 404 })

  const allowed = TRANSITIONS[hospital.status] ?? []
  if (!allowed.includes(next)) {
    return NextResponse.json(
      { success: false, message: `Cannot move "${hospital.status}" to "${next}". Allowed: ${allowed.join(', ') || 'none'}` },
      { status: 409 }
    )
  }

  try {
    // Seed before flipping the status. A failed clone must leave the hospital
    // pending (retryable), not active with an empty test master. The function
    // is idempotent, so a retry or a later suspend -> reactivate does nothing.
    let seed: Awaited<ReturnType<typeof provisionTenantTestDefaults>> | null = null
    let mrd: Awaited<ReturnType<typeof provisionMrdModule>> | null = null
    if (next === 'active') {
      seed = await provisionTenantTestDefaults(hospitalId)
      mrd = await provisionMrdModule(hospitalId)
    }

    const updated = await prisma.hospital.update({
      where: { hospital_id: hospitalId },
      data: { status: next },
    })
    await logSaasAction({
      admin: access.admin,
      action: `hospital.${next === 'active' ? 'activate' : 'suspend'}`,
      page: `/saas-admin/hospitals/${hospitalId}`,
      details:
        `Hospital "${hospital.hospital_name}" moved ${hospital.status} -> ${next}` +
        (seed
          ? `; default test catalogue v${seed.templateVersion}: ` +
            `${seed.seeded ? `seeded ${seed.tests} tests` : seed.skippedReason}`
          : '') +
        (mrd
          ? `; MRD Documents ${mrd.createdModule ? 'module created' : 'module refreshed'} (${mrd.categories} categories, ${mrd.folders} new folders)`
          : ''),
      request,
    })
    return NextResponse.json({
      success: true,
      data: updated,
      message: `Hospital ${next === 'active' ? 'activated' : 'suspended'}`,
      seeding: seed,
    })
  } catch (e) {
    return NextResponse.json(
      {
        success: false,
        message:
          e instanceof Error
            ? e.message
            : 'Status change failed',
      },
      { status: 500 }
    )
  }
}