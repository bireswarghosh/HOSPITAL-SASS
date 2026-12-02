import 'server-only'

const SUPERADMIN_LEVELS = new Set(['1', 'Y', 1, true])

export type PermissionMap = Record<string, boolean | string[]>

export function isSuperAdmin(
  adminLevel: string | number | boolean | null | undefined
): boolean {
  if (adminLevel === null || adminLevel === undefined) return false
  return SUPERADMIN_LEVELS.has(adminLevel as never) || adminLevel === 'true'
}

const DEFAULT_PERMISSIONS: PermissionMap = {
  outdoor: true,
  outdoorMaster: true,
  outdoorReport: true,
  diagnosis: true,
  indoor: true,
  indoorMaster: true,
  indoorReport: true,
  diagnosisMaster: true,
  diagReport: true,
  bookingApp: true,
  doctor: true,
  marketing: true,
  ai: true,
  userManagement: false,
}

export function parsePermissions(raw: string | null | undefined): PermissionMap {
  if (!raw) return { ...DEFAULT_PERMISSIONS }
  try {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      // Unwrap legacy malformed wrapper { success, data } seen on some rows (e.g. lords)
      if (
        'data' in parsed &&
        parsed.data &&
        typeof parsed.data === 'object' &&
        !Array.isArray(parsed.data) &&
        'success' in parsed
      ) {
        const { success: _success, data, ...rest } = parsed as Record<string, unknown>
        void _success
        return { ...(data as PermissionMap), ...(rest as PermissionMap) }
      }
      return parsed as PermissionMap
    }
    return { ...DEFAULT_PERMISSIONS }
  } catch {
    return { ...DEFAULT_PERMISSIONS }
  }
}

export function can(
  permissions: PermissionMap,
  key: string
): boolean {
  const value = permissions[key]
  if (Array.isArray(value)) return true
  return value === true
}

export function hasAnyModule(
  permissions: PermissionMap,
  keys: string[]
): boolean {
  if (Object.keys(permissions).length === 0) return true
  return keys.some((k) => can(permissions, k))
}

export type RequirePermissionOptions = {
  adminLevel?: number | string | null
  admin?: boolean
}

export function isAuthorized(
  options: RequirePermissionOptions,
  permissionKey?: string
): boolean {
  if (options.admin || isSuperAdmin(options.adminLevel)) return true
  if (!permissionKey) return true
  return false
}