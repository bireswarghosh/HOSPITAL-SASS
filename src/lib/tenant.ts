import 'server-only'

import { cache } from 'react'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { PLATFORM_HOSPITAL_ID, SESSION_SCOPE_SUPERADMIN } from '@/lib/session-scope'

export const DEFAULT_HOSPITAL_SLUG = 'lords-health-care'

export type TenantContext = {
  hospitalId: number
  slug: string
  name: string
  logo: string | null
  /** Short operator id (Booking App alias). Null until assigned. */
  code: string | null
  status: string
  isVerified: boolean
}

const globalForTenant = globalThis as unknown as {
  tenantCache: Map<string, TenantContext>
}

if (!globalForTenant.tenantCache) {
  globalForTenant.tenantCache = new Map<string, TenantContext>()
}

/** Bump when TenantContext gains fields, so dev HMR and long-lived processes
 * never serve a shape from before the field existed (e.g. missing `code`). */
const TENANT_CACHE_VERSION = 'v2'

const cacheKey = (hospitalId: number | string): string => `${TENANT_CACHE_VERSION}:${hospitalId}`

/** Drops one hospital (or everything) from the tenant cache. Call after any
 * hospital profile/code edit so the shell header never serves a stale id. */
export function clearTenantCache(hospitalId?: number): void {
  if (hospitalId === undefined) {
    globalForTenant.tenantCache.clear()
  } else {
    globalForTenant.tenantCache.delete(cacheKey(hospitalId))
  }
}

export const getTenantById = cache(
  async (hospitalId: number): Promise<TenantContext | null> => {
    const cached = globalForTenant.tenantCache.get(cacheKey(hospitalId))
    if (cached) return cached

    const hospital = await prisma.hospital.findUnique({
      where: { hospital_id: hospitalId },
      select: {
        hospital_id: true,
        slug: true,
        hospital_code: true,
        hospital_name: true,
        hospital_logo: true,
        status: true,
        is_verified: true,
      },
    })
    if (!hospital) return null

    const ctx: TenantContext = {
      hospitalId: hospital.hospital_id,
      slug: hospital.slug,
      code: hospital.hospital_code,
      name: hospital.hospital_name,
      logo: hospital.hospital_logo,
      status: hospital.status,
      isVerified: hospital.is_verified,
    }
    globalForTenant.tenantCache.set(cacheKey(hospital.hospital_id), ctx)
    return ctx
  }
)

export const getTenantBySlug = cache(
  async (slug: string): Promise<TenantContext | null> => {
    const hospital = await prisma.hospital.findUnique({
      where: { slug },
      select: {
        hospital_id: true,
        slug: true,
        hospital_code: true,
        hospital_name: true,
        hospital_logo: true,
        status: true,
        is_verified: true,
      },
    })
    if (!hospital) return null

    const ctx: TenantContext = {
      hospitalId: hospital.hospital_id,
      slug: hospital.slug,
      code: hospital.hospital_code,
      name: hospital.hospital_name,
      logo: hospital.hospital_logo,
      status: hospital.status,
      isVerified: hospital.is_verified,
    }
    globalForTenant.tenantCache.set(cacheKey(hospital.hospital_id), ctx)
    return ctx
  }
)

/**
 * The hospital this request runs against, or null when there is none.
 *
 * Exactly two rules, in order of authority:
 *
 * 1. A platform (super-admin) session has no hospital and always resolves to
 *    null. It is not "the default tenant" - that would hand a console operator
 *    a working session on hospital 2's patients the moment they called any
 *    tenant endpoint. Every tenant route already null-checks this, so null
 *    here is what keeps `/saas-admin` and `/api/*` from ever overlapping.
 * 2. Otherwise the session's own `hospitalId`, which was resolved from the
 *    user's `hospital_user` membership at sign-in and cannot be changed by the
 *    request.
 *
 * There is deliberately no third rule. This function used to fall back to an
 * `x-hospital-id` request header for sessions that carried no hospital of their
 * own, which included *no session at all* - so an anonymous caller could name
 * any tenant and, on any route that only null-checks this, get that tenant's
 * data. Nothing in the app sends the header, so removing it cost nothing.
 * A session too old to name its hospital now resolves to null and has to sign in
 * again, which is the correct answer rather than a guess.
 */
export const getTenant = cache(async (): Promise<TenantContext | null> => {
  const session = await getSession()

  if (session?.scope === SESSION_SCOPE_SUPERADMIN) return null
  if (session?.hospitalId === PLATFORM_HOSPITAL_ID) return null

  const sessionHospitalId = session?.hospitalId
  if (sessionHospitalId) {
    return getTenantById(sessionHospitalId)
  }

  return null
})

/**
 * The tenant for a route that is only meaningful inside one hospital.
 *
 * `getTenant()` returning null is ambiguous - no session, no membership, a
 * suspended hospital and a platform operator all look the same. Routes that
 * serve tenant data should call this instead so a suspended or unassigned
 * session is told why, while the caller keeps the single null check.
 */
export async function requireHospitalTenant(
  ctx: TenantContext | null
): Promise<TenantContext> {
  if (!ctx) {
    throw new Error('No hospital is bound to this session')
  }
  return ctx
}

export function requireTenant(ctx: TenantContext | null): TenantContext {
  if (!ctx) {
    throw new Error('Tenant context not found')
  }
  return ctx
}