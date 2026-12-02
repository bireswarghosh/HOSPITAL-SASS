import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export const MRD_PORTAL_COOKIE = 'mrd_portal'

/** GET /api/mrd/portal/access?token=... — consume a patient portal magic link. */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token') ?? ''
  if (!token) return NextResponse.redirect(new URL('/mrd/portal?error=missing', request.url))
  const session = await prisma.mrd_portal_session.findUnique({ where: { token } })
  if (!session || session.expires_at.getTime() < Date.now()) {
    return NextResponse.redirect(new URL('/mrd/portal?error=expired', request.url))
  }
  await prisma.mrd_portal_session.update({ where: { id: session.id }, data: { last_used_at: new Date() } })
  const response = NextResponse.redirect(new URL('/mrd/portal/dashboard', request.url))
  response.cookies.set(MRD_PORTAL_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.max(60, Math.floor((session.expires_at.getTime() - Date.now()) / 1000)),
  })
  return response
}
