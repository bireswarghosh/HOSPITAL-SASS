import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession, getCurrentUser } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 })
  }

  const user = await getCurrentUser()
  const tenant = await getTenant()

  // getCurrentUser selects the safe identity columns only; 2FA / status /
  // IP / profile fields come from a second narrow lookup so the session
  // payload shape stays stable while the profile screen gets everything it
  // needs self-service (no userManagement permission required to see your
  // own account). New profile columns (migration 0015) are read defensively:
  // the lookup selects them explicitly, and if the migration has not been
  // applied yet the query fails and the profile falls back to nulls rather
  // than breaking sign-in state for the whole shell.
  let extra: {
    twoFactorEnabled: string | null
    AllowedIP: string | null
    BlockedIP: string | null
    display_name: string | null
    phone: string | null
    bio: string | null
    email: string | null
    avatar_path: string | null
  } | null = null
  if (user) {
    try {
      extra = await prisma.authentication.findUnique({
        where: { UserId: user.UserId },
        select: {
          twoFactorEnabled: true,
          AllowedIP: true,
          BlockedIP: true,
          display_name: true,
          phone: true,
          bio: true,
          email: true,
          avatar_path: true,
        },
      })
    } catch {
      try {
        const fallback = await prisma.authentication.findUnique({
          where: { UserId: user.UserId },
          select: { twoFactorEnabled: true, AllowedIP: true },
        })
        extra = fallback
          ? { ...fallback, BlockedIP: null, display_name: null, phone: null, bio: null, email: null, avatar_path: null }
          : null
      } catch {
        extra = null
      }
    }
  }

  return NextResponse.json({
    user: user
      ? {
          userId: user.UserId,
          userName: user.UserName,
          adminLevel: user.Admin,
          userRoleId: user.UserRoleId,
          active: user.Active,
          twoFactorEnabled: extra?.twoFactorEnabled ?? null,
          allowedIP: extra?.AllowedIP ?? null,
          blockedIP: extra?.BlockedIP ?? null,
          displayName: extra?.display_name ?? null,
          phone: extra?.phone ?? null,
          bio: extra?.bio ?? null,
          email: extra?.email ?? null,
          hasAvatar: Boolean(extra?.avatar_path),
        }
      : null,
    hospital: tenant
      ? {
          id: tenant.hospitalId,
          slug: tenant.slug,
          code: tenant.code,
          name: tenant.name,
          status: tenant.status,
        }
      : null,
  })
}