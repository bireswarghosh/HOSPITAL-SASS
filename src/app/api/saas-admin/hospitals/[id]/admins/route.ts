import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

/**
 * `POST /api/saas-admin/hospitals/[id]/admins`
 *
 * Designate a hospital superadmin - an operator who has full rights *inside
 * that one hospital's dashboard* and nowhere else.
 *
 * The account is an `authentication` user exactly like any other member of the
 * hospital, only with `Admin = 1`. The scoping is already structural, not
 * administrative: `resolveUserHospitalId` derives the tenant from the user's
 * `hospital_user` membership and the hospital must be `active`, so the account
 * can only ever sign in to the hospital it is created for. `authentication`
 * carries no tenant claim of its own, which is what stops a per-hospital admin
 * from ever being mistaken for a platform operator.
 *
 * Passwords are bcrypt-hashed here (never stored in the clear) and are
 * changeable by the hospital through the existing self-service reset flow once
 * the operator fills in an email.
 */

type Ctx = { params: Promise<{ id: string }> }

function str(v: unknown): string | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s === '' ? null : s
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const hospitalId = Number(id)
  if (!Number.isInteger(hospitalId)) {
    return NextResponse.json({ success: false, message: 'Invalid hospital id' }, { status: 400 })
  }

  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: hospitalId },
    select: { hospital_id: true, hospital_name: true },
  })
  if (!hospital) return NextResponse.json({ success: false, message: 'Hospital not found' }, { status: 404 })

  let body: { username?: string; email?: string; password?: string; fullName?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const username = str(body.username)
  const email = str(body.email)
  const password = str(body.password)
  if (!username) return NextResponse.json({ success: false, message: 'Username is required' }, { status: 400 })
  if (!password || password.length < 6) {
    return NextResponse.json({ success: false, message: 'Password must be at least 6 characters' }, { status: 400 })
  }
  if (username.length > 20) {
    return NextResponse.json({ success: false, message: 'Username must be 20 characters or fewer (legacy schema limit)' }, { status: 400 })
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const hashedPassword = await bcrypt.hash(password, 10)
      let user = await tx.authentication.findFirst({
        where: { UserName: { equals: username, mode: 'insensitive' } },
      })
      let createdUser = false
      if (!user) {
        user = await tx.authentication.create({
          data: {
            UserName: username,
            Password: hashedPassword,
            email,
            Active: 'Y',
            Admin: 1,
            ActiveYN: 1,
            twoFactorEnabled: 'N',
          },
        })
        createdUser = true
      } else {
        // Ensure a re-designated or existing account actually gets the password
        // entered in the modal instead of silently keeping an older hash.
        const otherMembership = await tx.hospital_user.findFirst({
          where: { user_id: user.UserId, hospital_id: { not: hospitalId } },
          select: { hospital_id: true },
        })
        if (otherMembership) {
          throw new Error(`Username "${username}" is already assigned to another hospital`)
        }
        user = await tx.authentication.update({
          where: { UserId: user.UserId },
          data: {
            Password: hashedPassword,
            ...(email ? { email } : {}),
            Active: 'Y',
            Admin: 1,
            ActiveYN: user.ActiveYN ?? 1,
          },
        })
      }

      const existingMembership = await tx.hospital_user.findFirst({
        where: { hospital_id: hospitalId, user_id: user.UserId },
      })
      if (!existingMembership) {
        await tx.hospital_user.create({
          data: {
            hospital_id: hospitalId,
            user_id: user.UserId,
            role: 'superadmin',
            is_active: true,
          },
        })
      } else if (!createdUser) {
        await tx.hospital_user.update({
          where: { id: existingMembership.id },
          data: { role: 'superadmin', is_active: true },
        })
      }

      if (createdUser || user.Admin !== 1) {
        await tx.authentication.update({
          where: { UserId: user.UserId },
          data: { Admin: 1, Active: 'Y', ActiveYN: user.ActiveYN ?? 1 },
        })
      }

      return { user, createdUser, membershipWasNew: !existingMembership }
    })

    await logSaasAction({
      admin: access.admin,
      action: 'hospital.admin_add',
      page: `/saas-admin/hospitals/${hospitalId}`,
      details: `Designated "${username}" as superadmin of "${hospital.hospital_name}"${result.createdUser ? ' (account created)' : ''}`,
      request,
    })

    return NextResponse.json(
      {
        success: true,
        message: result.createdUser
          ? `Account "${username}" created and made superadmin of ${hospital.hospital_name}`
          : `"${username}" is now a superadmin of ${hospital.hospital_name}`,
        data: { userId: result.user.UserId, username },
      },
      { status: 201 }
    )
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to add superadmin' },
      { status: 500 }
    )
  }
}