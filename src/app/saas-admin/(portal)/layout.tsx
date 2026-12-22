import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { getSuperAdminAccount } from '@/lib/superadmin'
import { resolveRolePermissions } from '@/lib/operator-access'
import { prisma } from '@/lib/prisma'
import SaasAdminShell from '@/components/saas-admin/saas-admin-shell'

/**
 * Layout for the platform portal at `/saas-admin`.
 *
 * This lives in a `(portal)` route group, and that is load-bearing rather than
 * cosmetic. As a plain `saas-admin/layout.tsx` it would also wrap
 * `saas-admin/login`, so an operator with no session would be bounced by this
 * guard straight back to the page they were trying to reach, forever. The
 * route group keeps the authenticated shell around `/saas-admin` and its future
 * management screens while `login/` and `signed-out/` sit outside it.
 *
 * This is the second of two independent checks. `src/proxy.ts` already refuses
 * the request before render; this re-derives the identity from the cookie inside
 * the render, where a page's data is actually loaded. Either alone keeps a
 * stranger out of the shell, but only this one guarantees a page never renders
 * for the wrong identity - proxy runs before render and cannot know which data
 * a child is about to read.
 *
 * `getSuperAdminAccount` returns null both when the cookie is not a platform
 * session and when the account behind it has since been disabled or deleted, so
 * the two cases land in the same place.
 */
const SAAS_ROLE_CACHE_TTL_MS = 60_000
let saasRoleCache: {
  rows: Array<{ name: string; permissions: string; is_active: boolean }>
  expiresAt: number
} | null = null

async function getCachedSaasRoles() {
  const now = Date.now()
  if (saasRoleCache && saasRoleCache.expiresAt > now) return saasRoleCache.rows
  const rows = await prisma.saas_role
    .findMany({ select: { name: true, permissions: true, is_active: true } })
    .catch(() => [])
  saasRoleCache = { rows, expiresAt: now + SAAS_ROLE_CACHE_TTL_MS }
  return rows
}

export default async function SaasAdminLayout({
  children,
}: {
  children: ReactNode
}) {
  const admin = await getSuperAdminAccount()

  if (!admin) {
    // An account disabled mid-session still has a validly-signed cookie, so the
    // proxy gate would let it straight back in here - redirecting to the login
    // page would loop. `/saas-admin/signed-out` drops the cookie first; only a
    // route handler can write one.
    redirect('/saas-admin/signed-out')
  }

  // Live role bundles (60s memory cache so page switches stay instant).
  const roles = await getCachedSaasRoles()
  const permissions = resolveRolePermissions(admin.role, admin.permissions, roles)

  return (
    <SaasAdminShell
      username={admin.username}
      fullName={admin.fullName}
      role={admin.role}
      permissions={permissions}
    >
      {children}
    </SaasAdminShell>
  )
}
