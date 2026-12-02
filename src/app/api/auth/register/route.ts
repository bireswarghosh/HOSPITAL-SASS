import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

/**
 * Public self-registration.
 *
 * A new account is deliberately created with `Admin: 0` and `Active: 'N'`:
 *
 * - `Admin: 0` stops a stranger from granting themselves access. Note that
 *   `authenticateUser` already rejects non-admins, so a 0 here means "this
 *   account can never sign in on its own".
 * - `Active: 'N'` means the account does not exist as far as login is
 *   concerned until a human approves it. An administrator still has to open
 *   User Management and flip both switches.
 *
 * This is the only public write path into `authentication`. The admin
 * `/api/auth/users` POST stays behind `getUserAdminAccess` and is deliberately
 * NOT exposed here - mirroring it would let anyone create an active admin.
 */

const MAX_USERNAME = 20 // authentication."UserName" is VarChar(20)
const MIN_PASSWORD = 8

type RegisterBody = {
  fullName?: unknown
  email?: unknown
  username?: unknown
  password?: unknown
}

export async function POST(req: Request) {
  try {
    return await handle(req)
  } catch (err) {
    // Never leak internals to an unauthenticated caller; the detail stays in
    // the server log for whoever is debugging.
    console.error('[register] failed', err)
    return NextResponse.json(
      { success: false, message: 'Could not create the account. Please try again.' },
      { status: 500 }
    )
  }
}

async function handle(req: Request) {
  const ip = clientIp(req)

  // Ten signups per hour per address is far above a real hospital's onboarding
  // volume while still stopping scripted account creation.
  const limit = rateLimit(`register:${ip}`, 10, 60 * 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  let body: RegisterBody
  try {
    body = (await req.json()) as RegisterBody
  } catch {
    return NextResponse.json(
      { success: false, message: 'Invalid request body' },
      { status: 400 }
    )
  }

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const username = typeof body.username === 'string' ? body.username.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!fullName) {
    return NextResponse.json(
      { success: false, message: 'Full name is required' },
      { status: 400 }
    )
  }
  if (!email) {
    return NextResponse.json(
      { success: false, message: 'Email is required' },
      { status: 400 }
    )
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { success: false, message: 'Enter a valid email address' },
      { status: 400 }
    )
  }
  if (!username) {
    return NextResponse.json(
      { success: false, message: 'Username is required' },
      { status: 400 }
    )
  }
  if (username.length > MAX_USERNAME) {
    return NextResponse.json(
      { success: false, message: `Username must be ${MAX_USERNAME} characters or fewer` },
      { status: 400 }
    )
  }
  if (password.length < MIN_PASSWORD) {
    return NextResponse.json(
      { success: false, message: `Password must be at least ${MIN_PASSWORD} characters` },
      { status: 400 }
    )
  }

  // The username check is case-insensitive here but the admin screen compares
  // exactly. Without this, "Lords" and "lords" could both be created and the
  // second account would shadow the first at login.
  const [usernameTaken, emailTaken] = await Promise.all([
    prisma.authentication.findFirst({
      where: { UserName: { equals: username, mode: 'insensitive' } },
      select: { UserId: true },
    }),
    prisma.authentication.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { UserId: true },
    }),
  ])

  if (usernameTaken) {
    return NextResponse.json(
      { success: false, message: 'That username is already taken' },
      { status: 409 }
    )
  }
  if (emailTaken) {
    // Deliberately explicit. A password reset is sent to this address, so
    // quietly refusing would leave the user waiting for a mail that is never
    // going to arrive, and there is no recovery path without SMTP.
    return NextResponse.json(
      { success: false, message: 'An account already exists for that email' },
      { status: 409 }
    )
  }

  const hashed = await bcrypt.hash(password, 10)

  const created = await prisma.authentication.create({
    data: {
      UserName: username,
      Password: hashed,
      email,
      frm: fullName,
      Admin: 0,
      Active: 'N',
      UserRoleId: 0,
    },
    select: { UserId: true, UserName: true },
  })

  // A self-registered account is created with Admin 0 / Active N and is *not*
  // inserted into hospital_user, so it belongs to no hospital yet -- there is no
  // tenant to attribute this row to. Logging it to the hospital trail would have
  // meant inventing one. It goes to the platform trail instead, which is also
  // where an operator has to look in order to approve and assign it.
  await prisma.saas_activity_log.create({
    data: {
      userId: created.UserId,
      username: created.UserName ?? username,
      action: 'register',
      page: '/register',
      details: `Self-registration submitted, awaiting administrator approval (email: ${email})`,
      ipAddress: ip,
      userAgent: '',
    },
  })

  return NextResponse.json(
    {
      success: true,
      message:
        'Account request received. An administrator must approve it before you can sign in.',
      userId: created.UserId,
    },
    { status: 201 }
  )
}
