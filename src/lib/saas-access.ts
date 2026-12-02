import 'server-only'

import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getSuperAdminAccount } from '@/lib/superadmin'
import type { SuperAdminRow } from '@/lib/superadmin'

/**
 * Guard for `/api/saas-admin/*` route handlers.
 *
 * The proxy skips `/api` entirely, and the login screen is the only public page
 * under the portal prefix, so every console mutation is on its own here. Page
 * layouts re-check the identity with `getSuperAdminAccount` too, but an API
 * route can be called with no page in front of it - the cookie is the only
 * boundary, so it is checked in every handler through this helper.
 *
 * Two distinctions that matter:
 *
 * - Platform vs hospital: only a platform session is admitted. A hospital
 *   cookie and a platform cookie are different claims and `resolveUserHospitalId`
 *   must never accept a platform id, so a platform session reaching the tenant
 *   routes and a hospital session reaching this console are both refused.
 * - read vs write: `readonly` operators can audit the platform but cannot
 *   change it. The console UI hides the buttons, and this helper is the
 *   enforcement that hides nothing - every mutating handler passes `write: true`.
 */

export type SaasAccess = {
  admin: SuperAdminRow
  canWrite: boolean
}

const NOT_AUTHORIZED = NextResponse.json(
  { success: false, message: 'Unauthorized' },
  { status: 401 }
)

const READONLY = NextResponse.json(
  { success: false, message: 'This operator is read only and cannot make changes' },
  { status: 403 }
)

export async function requireSaasAccess(
  opts: { write?: boolean; request?: NextRequest } = {}
): Promise<SaasAccess | NextResponse> {
  const admin = await getSuperAdminAccount()
  if (!admin) return NOT_AUTHORIZED
  const canWrite = admin.role !== 'readonly'
  if (opts.write && !canWrite) return READONLY
  return { admin, canWrite }
}