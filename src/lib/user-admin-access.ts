import 'server-only'

import { getCurrentUser, getHospitalSession } from '@/lib/dal'
import { can, isSuperAdmin, parsePermissions } from '@/lib/permissions'
import type { SessionPayload } from '@/lib/session'
import { prisma } from '@/lib/prisma'

/**
 * Access rules for the User Management screen, shared by every route under
 * /api/auth/users so the page and its endpoints can never disagree.
 *
 * The legacy app hard-coded a single username to force view-only mode. That is
 * replaced here by the permission the sidebar already uses
 * (`userManagement_users`), with the super-admin accounts always allowed, so
 * access is data-driven instead of a name check.
 */

const SUPER_ADMIN_USERNAMES = new Set(['lords', 'lordsYou', 'lords@kol'])

/** Permission keys that gate the two admin screens sharing `/api/auth/users`. */
const USERS_PERMISSION = 'userManagement_users'
const ACCESS_PERMISSION = 'userManagement_access'
const ACTIVITY_PERMISSION = 'userManagement_activity'
const SETTING_PERMISSION = 'userManagement'

export type UserAdminAccess = {
  session: SessionPayload
  userId: number
  /**
   * Tenant that owns the acting user. Every write under /api/auth/users records
   * this in the audit trail, so it is part of the access object rather than
   * re-derived per route.
   */
  hospitalId: number
  userName: string | null
  isAdmin: boolean
  isSuperAdmin: boolean
  /** May read the user list. */
  canRead: boolean
  /** May create/edit users, toggle status and reset 2FA. */
  canEdit: boolean
}

async function resolveAdminAccess(permissionKey: string): Promise<UserAdminAccess | null> {
  // Hospital-only, not `getSession()`: a platform cookie also has a `userId`, and
  // `getCurrentUser()` below rejects it by returning null -- so with the looser
  // call a platform operator fell through to the `isSuperAdmin(session.adminLevel)`
  // branch and was handed read/write access to a hospital's user list.
  const session = await getHospitalSession()
  if (!session?.userId) return null

  const user = await getCurrentUser()
  const permissions = parsePermissions(user?.Permissions)

  const isSuperAdminUser =
    isSuperAdmin(session.adminLevel) ||
    isSuperAdmin(user?.Admin) ||
    SUPER_ADMIN_USERNAMES.has(user?.UserName ?? '')

  // Admin level 0 means "not an admin" everywhere else in the app (login refuses
  // it, 2FA reset refuses it), so it must not unlock writes here either.
  const isAdmin = isSuperAdminUser || (user?.Admin !== null && user?.Admin !== undefined && user.Admin !== 0)

  const canRead =
    isSuperAdminUser ||
    can(permissions, permissionKey) ||
    can(permissions, SETTING_PERMISSION)
  const canEdit = isSuperAdminUser || (isAdmin && can(permissions, permissionKey))

  return {
    session,
    userId: session.userId,
    hospitalId: session.hospitalId,
    userName: user?.UserName ?? session.userName,
    isAdmin,
    isSuperAdmin: isSuperAdminUser,
    canRead,
    canEdit,
  }
}

/** Access for the User Management screen (`userManagement_users`). */
export async function getUserAdminAccess(): Promise<UserAdminAccess | null> {
  return resolveAdminAccess(USERS_PERMISSION)
}

/**
 * Tenant guard for per-user write endpoints.
 *
 * `authentication` is a global table with no hospital column, so a raw
 * `UserId` lookup can resolve an account from another hospital. Every route
 * that mutates a user by id must refuse targets with no *active* membership
 * in the caller's hospital — otherwise hospital A could edit, deactivate or
 * re-permission hospital B's staff. Returns true when the target belongs to
 * the hospital.
 */
export async function isHospitalMember(hospitalId: number, userId: number): Promise<boolean> {
  const membership = await prisma.hospital_user.findFirst({
    where: { hospital_id: hospitalId, user_id: userId, is_active: true },
    select: { id: true },
  })
  return membership !== null
}

/**
 * Access for the Access Control screen (`userManagement_access`).
 *
 * Kept separate from the users key so revoking one screen does not silently
 * revoke the other, while the broader `userManagement` parent still grants
 * read either way.
 */
export async function getAccessControlAccess(): Promise<UserAdminAccess | null> {
  return resolveAdminAccess(ACCESS_PERMISSION)
}

/**
 * Access for the Activity Log screen (`userManagement_activity`).
 *
 * Read-only: the screen is a viewer, so callers should gate on `canRead` and
 * ignore `canEdit`.
 */
export async function getActivityLogAccess(): Promise<UserAdminAccess | null> {
  return resolveAdminAccess(ACTIVITY_PERMISSION)
}

/**
 * Access for the WhatsApp Settings screen, which the sidebar also gates on the
 * `userManagement` parent key.
 *
 * Read-write, on the same reasoning as the hospital screen: the `whatsapp_settings`
 * row is global (it has no `hospital_id`) and is read by every outbound message
 * path in the app, so a narrower key here would let someone reconfigure the
 * hospital's live gateway.
 */
export async function getWhatsAppSettingsAccess(): Promise<UserAdminAccess | null> {
  return resolveAdminAccess(SETTING_PERMISSION)
}

/**
 * Access for the Hospital Settings screen, which the sidebar gates on the
 * `userManagement` parent key.
 *
 * Read-write, unlike the three screens above: it uses the broad parent key
 * rather than a `userManagement_*` child, so granting the parent grants the
 * screen. Callers must gate on `canEdit` before writing - the legacy
 * `/api/hospital-settings` routes accepted unauthenticated writes, which is
 * not carried over.
 *
 * Note this is the *admin screen* gate only. The settings themselves are read
 * app-wide (print headers, PDFs), which only requires a session.
 */
export async function getHospitalSettingsAccess(): Promise<UserAdminAccess | null> {
  return resolveAdminAccess(SETTING_PERMISSION)
}
