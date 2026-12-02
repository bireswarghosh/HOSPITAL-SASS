import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

/**
 * `POST /api/saas-admin/operators/[id]/reset-2fa`
 *
 * Clear an operator's two-factor registration. The canonical self-service fix
 * when someone loses their authenticator: `twoFactorEnabled` drops to `N` and
 * the secret is discarded, so the next sign-in completes without a code and the
 * operator re-enrols through the normal setup flow. This is an authentication
 * reset on the most privileged door in the system, so it is always written to
 * the audit log with the acting operator's name.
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

  const existing = await prisma.saas_superadmin.findUnique({
    where: { id: operatorId },
    select: { id: true, username: true, twoFactorEnabled: true, twoFactorSecret: true },
  })
  if (!existing) return NextResponse.json({ success: false, message: 'Operator not found' }, { status: 404 })

  if (existing.twoFactorEnabled !== 'Y' && !existing.twoFactorSecret) {
    return NextResponse.json(
      { success: false, message: 'This operator does not have two-factor authentication enabled' },
      { status: 409 }
    )
  }

  try {
    await prisma.saas_superadmin.update({
      where: { id: operatorId },
      data: { twoFactorEnabled: 'N', twoFactorSecret: null },
    })
    await logSaasAction({
      admin: access.admin,
      action: 'operator.reset_2fa',
      page: `/saas-admin/operators/${operatorId}`,
      details: `Reset two-factor authentication for operator "${existing.username}"`,
      request,
    })
    return NextResponse.json({ success: true, message: 'Two-factor authentication reset. The operator will sign in with password only and can re-enrol.' })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Reset failed' },
      { status: 500 }
    )
  }
}