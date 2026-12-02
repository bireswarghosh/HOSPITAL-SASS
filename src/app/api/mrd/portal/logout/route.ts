import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

const COOKIE = 'mrd_portal'

/** POST /api/mrd/portal/logout — end the patient portal session. */
export async function POST() {
  const token = (await cookies()).get(COOKIE)?.value
  if (token) await prisma.mrd_portal_session.deleteMany({ where: { token } })
  const response = NextResponse.json({ success: true })
  response.cookies.set(COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 })
  return response
}
