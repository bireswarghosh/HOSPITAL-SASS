import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

function requestIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? ''
}

const clean = (v: unknown, max: number): string | null => {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  if (!s) return null
  return s.slice(0, max)
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * `GET /api/auth/profile` - the signed-in platform user's own profile: login
 * name, display name, email, phone, bio, role level, status and avatar path.
 * The account is read from the session cookie, never from a query parameter.
 * Requires a signed-in hospital/platform user.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session?.userId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const profile = await prisma.authentication.findUnique({
    where: { UserId: session.userId },
    select: {
      UserId: true,
      UserName: true,
      display_name: true,
      email: true,
      phone: true,
      bio: true,
      avatar_path: true,
      Admin: true,
      Active: true,
      UserRoleId: true,
      Permissions: true,
    },
  })
  if (!profile) {
    return NextResponse.json({ success: false, message: 'Account not found' }, { status: 404 })
  }

  return NextResponse.json({
    success: true,
    data: {
      userId: profile.UserId,
      username: profile.UserName,
      displayName: profile.display_name ?? profile.UserName,
      email: profile.email,
      phone: profile.phone,
      bio: profile.bio,
      avatarPath: profile.avatar_path,
      adminLevel: profile.Admin,
      active: profile.Active,
      userRoleId: profile.UserRoleId,
      permissions: profile.Permissions,
    },
  })
}

/**
 * `PATCH /api/auth/profile` - self-service edit of the standard profile
 * fields (display name, email, phone, bio) for the signed-in hospital admin.
 *
 * Login identity (`UserName`), role level and status stay admin-managed via
 * /user-management, exactly like the legacy Edit Profile screen where those
 * inputs were read-only.
 */
export async function PATCH(request: Request) {
  const session = await getHospitalSession()
  if (!session?.userId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const displayName = clean(body.displayName, 120)
  const phone = clean(body.phone, 30)
  const bio = clean(body.bio, 1000)
  const email = clean(body.email, 255)?.toLowerCase() ?? null

  if (email && !EMAIL_RE.test(email)) {
    return NextResponse.json({ success: false, message: 'Enter a valid email address' }, { status: 400 })
  }
  if (phone && !/^[+()\-.\s\d]{6,30}$/.test(phone)) {
    return NextResponse.json({ success: false, message: 'Enter a valid phone number' }, { status: 400 })
  }

  try {
    const updated = await prisma.authentication.update({
      where: { UserId: session.userId },
      data: {
        display_name: displayName,
        phone,
        bio,
        email,
      },
      select: {
        UserId: true,
        UserName: true,
        display_name: true,
        phone: true,
        bio: true,
        email: true,
      },
    })

    try {
      await prisma.activity_log.create({
        data: {
          hospital_id: session.hospitalId,
          userId: session.userId,
          username: session.userName ?? '',
          action: 'update_profile',
          page: '/profile',
          details: `Updated profile information`,
          ipAddress: requestIp(request),
          userAgent: request.headers.get('user-agent') ?? '',
        },
      })
    } catch {
      /* audit failure must not undo the save */
    }

    return NextResponse.json({ success: true, message: 'Profile updated successfully', data: updated })
  } catch (e) {
    // `email` has a partial case-insensitive unique index (migration 0007).
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return NextResponse.json(
        { success: false, message: 'That email is already used by another account' },
        { status: 409 }
      )
    }
    throw e
  }
}
