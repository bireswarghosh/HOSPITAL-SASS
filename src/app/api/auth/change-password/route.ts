import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

function requestIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? ''
}

/**
 * `POST /api/auth/change-password` - self-service password change for the
 * signed-in hospital admin (the "Change Password" tab on /profile).
 *
 * Unlike `PUT /api/auth/users/[id]` this needs no userManagement permission:
 * you prove you know the current password instead. The current password is
 * verified with bcrypt before anything is written.
 */
export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session?.userId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : ''
  const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : ''

  if (!currentPassword || !newPassword) {
    return NextResponse.json(
      { success: false, message: 'Current password and new password are required' },
      { status: 400 }
    )
  }
  if (newPassword.length < 6) {
    return NextResponse.json(
      { success: false, message: 'New password must be at least 6 characters' },
      { status: 400 }
    )
  }
  if (currentPassword === newPassword) {
    return NextResponse.json(
      { success: false, message: 'New password must be different from the current one' },
      { status: 400 }
    )
  }

  const row = await prisma.authentication.findUnique({
    where: { UserId: session.userId },
    select: { UserId: true, UserName: true, Password: true },
  })
  if (!row) {
    return NextResponse.json({ success: false, message: 'Account not found' }, { status: 404 })
  }

  const ok = row.Password ? await bcrypt.compare(currentPassword, row.Password) : false
  if (!ok) {
    return NextResponse.json(
      { success: false, message: 'Current password is incorrect' },
      { status: 400 }
    )
  }

  await prisma.authentication.update({
    where: { UserId: session.userId },
    data: { Password: await bcrypt.hash(newPassword, 10) },
  })

  try {
    await prisma.activity_log.create({
      data: {
        hospital_id: session.hospitalId,
        userId: session.userId,
        username: row.UserName ?? session.userName ?? '',
        action: 'change_password',
        page: '/profile',
        details: `Password changed for ${row.UserName ?? session.userId}`,
        ipAddress: requestIp(request),
        userAgent: request.headers.get('user-agent') ?? '',
      },
    })
  } catch {
    // Audit failure must not undo the password change.
  }

  return NextResponse.json({ success: true, message: 'Password changed successfully' })
}
