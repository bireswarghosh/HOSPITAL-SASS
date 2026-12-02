import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

function randomPassword(): string {
  return `Dmo-${randomBytes(6).toString('base64url')}`;
}

function normaliseUsername(raw: unknown, fallback: string): string | null {
  const s = typeof raw === 'string' ? raw.trim().replace(/\s+/g, '') : fallback
  if (!s || s.length > 20) return null
  return s
}

/**
 * POST /api/saas-admin/leads/[id]/demo — issue a trial login for a lead on a
 * demo hospital.
 *
 * Body: `{ hospital_id, username?, password? }`. Creates (or reuses) an
 * `authentication` account, links it to the hospital as a plain member, and
 * stores where/when on the lead. The password is returned exactly once and
 * only its bcrypt hash is stored — read it out to the lead over the call.
 * Re-issuing rotates the credential. The demo hospital keeps working normally;
 * the account is an ordinary member login, not a superadmin.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const leadId = Number(id)
  if (!Number.isInteger(leadId) || leadId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid lead id' }, { status: 400 })
  }

  let body: { hospital_id?: unknown; username?: unknown; password?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const hospitalId = Number(body.hospital_id)
  if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
    return NextResponse.json({ success: false, message: 'hospital_id is required' }, { status: 400 })
  }

  const lead = await prisma.hospital_lead.findUnique({ where: { id: leadId } })
  if (!lead) return NextResponse.json({ success: false, message: 'Lead not found' }, { status: 404 })

  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: hospitalId },
    select: { hospital_id: true, hospital_name: true, hospital_code: true, status: true },
  })
  if (!hospital || hospital.status !== 'active') {
    return NextResponse.json({ success: false, message: 'Demo hospital must be an active hospital' }, { status: 400 })
  }

  let username = normaliseUsername(body.username, `demo${leadId}`)
  if (!username) {
    return NextResponse.json({ success: false, message: 'username must be 1–20 characters without spaces' }, { status: 400 })
  }
  let password = typeof body.password === 'string' && body.password.length >= 6 ? body.password : randomPassword();
  const generated = typeof body.password !== 'string' || body.password.length < 6
  const explicitUsername = typeof body.username === 'string' && body.username.trim() !== ''

  // Re-issue for the same lead+hospital reuses the account (password rotates).
  // Anything else that collides is someone else's login: explicit names are
  // rejected outright, generated ones get a numeric suffix.
  const priorIssue = lead.demo_username && lead.demo_hospital_id === hospitalId ? lead.demo_username : null
  let user = await prisma.authentication.findFirst({ where: { UserName: username } })
  if (user && username !== priorIssue) {
    if (explicitUsername) {
      return NextResponse.json({ success: false, message: `Username "${username}" is already taken` }, { status: 409 })
    }
    let candidate = username
    for (let i = 0; i < 50; i++) {
      candidate = `${username.slice(0, 16)}${Math.floor(10 + Math.random() * 90)}`
      if (!(await prisma.authentication.findFirst({ where: { UserName: candidate }, select: { UserId: true } }))) break
    }
    username = candidate
    user = await prisma.authentication.findFirst({ where: { UserName: username } })
  }
  if (!user) {
    user = await prisma.authentication.create({
      data: {
        UserName: username,
        Password: await bcrypt.hash(password, 10),
        email: lead.contact_email,
        Active: 'Y',
        Admin: 0,
        ActiveYN: 1,
        twoFactorEnabled: 'N',
      },
    })
  } else {
    await prisma.authentication.update({
      where: { UserId: user.UserId },
      data: { Password: await bcrypt.hash(password, 10), Active: 'Y', ActiveYN: 1 },
    })
  }

  const membership = await prisma.hospital_user.findFirst({
    where: { hospital_id: hospitalId, user_id: user.UserId },
  })
  if (!membership) {
    await prisma.hospital_user.create({
      data: { hospital_id: hospitalId, user_id: user.UserId, role: 'member', is_active: true },
    })
  } else if (!membership.is_active) {
    await prisma.hospital_user.update({ where: { id: membership.id }, data: { is_active: true } })
  }

  const updated = await prisma.hospital_lead.update({
    where: { id: leadId },
    data: {
      demo_hospital_id: hospitalId,
      demo_username: username,
      demo_issued_at: new Date(),
      ...(lead.status === 'new' || lead.status === 'contacted' ? { status: 'demo_given' } : {}),
      updated_at: new Date(),
    },
  })

  await logSaasAction({
    admin: access.admin,
    action: 'lead.demo_issued',
    page: '/saas-admin/leads',
    details: `Issued demo login ${username} on hospital #${hospitalId} for lead #${leadId}`,
    request,
  })

  return NextResponse.json({
    success: true,
    data: {
      username,
      temporaryPassword: password,
      generated,
      hospital: { id: hospital.hospital_id, name: hospital.hospital_name, code: hospital.hospital_code },
      lead: { id: updated.id, status: updated.status, demo_issued_at: updated.demo_issued_at?.toISOString() ?? null },
    },
    message: generated
      ? 'Demo login issued. Share the temporary password with the lead now — it will not be shown again.'
      : 'Demo login issued with the supplied password.',
  })
}
