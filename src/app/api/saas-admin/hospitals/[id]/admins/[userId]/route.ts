import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

/**
 * `DELETE /api/saas-admin/hospitals/[id]/admins/[userId]`
 *
 * Strip a user's membership of this hospital. This is the inverse of the
 * superadmin designation: once the `hospital_user` row is gone,
 * `resolveUserHospitalId` no longer resolves any hospital for the account, so
 * it cannot sign in anywhere. The `authentication` row is kept (it is a legacy
 * account record, not a membership), but the removal is complete and immediate.
 */

type Ctx = { params: Promise<{ id: string; userId: string }> }

/**
 * The hospital-detail RevokeSuperadmin button issues POST (via its `post()`
 * helper); keep POST as an alias of DELETE so the UI action works.
 */
export async function POST(request: NextRequest, ctx: Ctx) {
  return removeMembership(request, ctx)
}

export async function DELETE(request: NextRequest, ctx: Ctx) {
  return removeMembership(request, ctx)
}

async function removeMembership(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id, userId } = await params
  const hospitalId = Number(id)
  const memberUserId = Number(userId)
  if (!Number.isInteger(hospitalId) || !Number.isInteger(memberUserId)) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }

  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: hospitalId },
    select: { hospital_id: true, hospital_name: true },
  })
  if (!hospital) return NextResponse.json({ success: false, message: 'Hospital not found' }, { status: 404 })

  const membership = await prisma.hospital_user.findFirst({
    where: { hospital_id: hospitalId, user_id: memberUserId },
    select: { id: true, role: true },
  })
  if (!membership) return NextResponse.json({ success: false, message: 'User is not a member of this hospital' }, { status: 404 })

  try {
    await prisma.hospital_user.delete({ where: { id: membership.id } })
    await logSaasAction({
      admin: access.admin,
      action: 'hospital.admin_remove',
      page: `/saas-admin/hospitals/${hospitalId}`,
      details: `Removed user #${memberUserId} from "${hospital.hospital_name}"`,
      request,
    })
    return NextResponse.json({ success: true, message: 'Membership removed' })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to remove membership' },
      { status: 500 }
    )
  }
}