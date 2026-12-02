import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

/**
 * `POST /api/saas-admin/hospitals/[id]/members/[userId]/active`
 *
 * Enable or disable a hospital member's access. Turning the `hospital_user`
 * membership off is what actually locks the door: `resolveUserHospitalId`
 * refuses inactive memberships, so a disabled user can no longer sign in even
 * though the `authentication` row is untouched. The `authentication.Active`
 * flag is mirrored so the hospital's own user list agrees on the account's
 * state.
 */

type Ctx = { params: Promise<{ id: string; userId: string }> }

export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id, userId } = await params
  const hospitalId = Number(id)
  const memberUserId = Number(userId)
  if (!Number.isInteger(hospitalId) || !Number.isInteger(memberUserId)) {
    return NextResponse.json({ success: false, message: 'Invalid id' }, { status: 400 })
  }

  let body: { isActive?: boolean; active?: boolean }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  // The hospital-detail MemberToggle sends `{ active }`; accept that alias
  // too. A missing/non-boolean value is rejected instead of being coerced,
  // because `Boolean(undefined)` is false and silently disabled accounts.
  const raw = body.isActive ?? body.active
  if (typeof raw !== 'boolean') {
    return NextResponse.json({ success: false, message: 'Missing boolean field: isActive' }, { status: 400 })
  }
  const isActive = raw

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
    await prisma.$transaction([
      prisma.hospital_user.update({ where: { id: membership.id }, data: { is_active: isActive } }),
      prisma.authentication.update({
        where: { UserId: memberUserId },
        data: { Active: isActive ? 'Y' : 'N' },
      }),
    ])
    await logSaasAction({
      admin: access.admin,
      action: isActive ? 'member.enable' : 'member.disable',
      page: `/saas-admin/hospitals/${hospitalId}`,
      details: `Member #${memberUserId} of "${hospital.hospital_name}" ${isActive ? 'enabled' : 'disabled'}`,
      request,
    })
    return NextResponse.json({ success: true, message: isActive ? 'Member enabled' : 'Member disabled' })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Update failed' },
      { status: 500 }
    )
  }
}