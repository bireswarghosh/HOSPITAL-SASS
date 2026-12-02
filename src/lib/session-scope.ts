/**
 * Session scope constants.
 *
 * Deliberately dependency-free: `src/proxy.ts` imports this module, and proxy
 * must not pull in `server-only` modules, Prisma, or anything else that needs
 * a runtime. Keep this file pure constants and types.
 */

/**
 * Which application a session is allowed into.
 *
 * - `hospital`: a tenant session. Carries a real `hospital_id` and is the only
 *   kind that may reach the `/api/*` tenant routes.
 * - `superadmin`: a platform session. It has NO hospital, so it must never be
 *   silently treated as one - see `PLATFORM_HOSPITAL_ID`.
 *
 * Older sessions were minted before this existed and have no `scope` claim.
 * They are hospital sessions by definition, which is why the type is optional.
 */
export const SESSION_SCOPE_HOSPITAL = 'hospital'
export const SESSION_SCOPE_SUPERADMIN = 'superadmin'

export type SessionScope =
  | typeof SESSION_SCOPE_HOSPITAL
  | typeof SESSION_SCOPE_SUPERADMIN

/**
 * The `hospitalId` a platform session carries.
 *
 * 0 is not a valid `hospital.hospital_id` (the column is a SERIAL seeded from
 * 1), so it can never collide with a real tenant. `getTenant()` refuses to
 * resolve it, which is what stops a super-admin cookie from being accepted by
 * the 71 tenant-scoped API routes as if it were hospital 0.
 */
export const PLATFORM_HOSPITAL_ID = 0

/** Everything the platform portal lives under. */
export const SAAS_ADMIN_PREFIX = '/saas-admin'

/** The one path under the portal prefix that is reachable without a session. */
export const SAAS_ADMIN_LOGIN_PATH = '/saas-admin/login'

/** True when `pathname` is inside the portal but not its login page. */
export function isSaasAdminPath(pathname: string): boolean {
  return (
    pathname === SAAS_ADMIN_PREFIX || pathname.startsWith(SAAS_ADMIN_PREFIX + '/')
  )
}

/**
 * The `userId` a platform session carries.
 *
 * NEGATIVE, and that is the whole point. `session.userId` is looked up against
 * `authentication."UserId"` in a dozen places (`getCurrentUser`, the Google
 * OAuth helper, activity logging). `authentication.UserId` is a SERIAL starting
 * at 1 and `saas_superadmin.id` is a SERIAL starting at 1, so storing the raw
 * platform id would make operator #1 indistinguishable from hospital user #1 -
 * which is `lords`. An operator would silently inherit that account's
 * permissions on any feature that keys off the id.
 *
 * Negatives cannot collide with a SERIAL, and they make the two id spaces
 * trivially distinguishable: any code that forgets to branch is a query that
 * matches nothing rather than a query that matches the wrong person.
 */
export function platformUserId(adminId: number): number {
  return -adminId
}

/** The platform admin id behind a session's `userId`, or null if it is a hospital session. */
export function platformAdminId(sessionUserId: number | undefined | null): number | null {
  if (typeof sessionUserId !== 'number' || sessionUserId >= 0) return null
  return -sessionUserId
}
