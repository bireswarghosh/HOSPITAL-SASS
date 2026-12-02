import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

/**
 * `POST /api/saas-admin/operators/[id]/password`
 *
 * Re-issue an operator's password. The hash is regenerated with bcrypt's
 * default cost; the account's existing 2FA secret is untouched (if the operator
 * has a hardware/authenticator flow enabled, it keeps working).
 */

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const operatorId = Number(id)
  if (!Number.isInteger(operatorId)) {
    return NextResponse.json({ success: false, message: 'Invalid operator id' }, { status: 400 })
  }

  let body: { password?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const password = body.password?.trim()
  if (!password || password.length < 8) {
    return NextResponse.json({ success: false, message: 'Password must be at least 8 characters' }, { status: 400 })
  }

  const existing = await prisma.saas_superadmin.findUnique({ where: { id: operatorId }, select: { id: true, username: true } })
  if (!existing) return NextResponse.json({ success: false, message: 'Operator not found' }, { status: 404 })

  try {
    await prisma.saas_superadmin.update({
      where: { id: operatorId },
      data: { passwordHash: await bcrypt.hash(password, 10) },
    })
    await logSaasAction({
      admin: access.admin,
      action: 'operator.password_reset',
      page: `/saas-admin/operators/${operatorId}`,
      details: `Password reset for operator "${existing.username}"`,
      request,
    })
    return NextResponse.json({ success: true, message: 'Password updated' })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Password update failed' },
      { status: 500 }
    )
  }
}