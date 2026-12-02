import type { SidebarSection } from './sidebar-nav'
import type { PermissionMap } from '@/lib/permissions'

/** Direct DB tables per sidebar section (tooltip + quick view chips). */
export const sectionTables: Record<string, string[]> = {
  'Dashboard': [],
  'Outdoor(OPD)': ['patientvisit', 'patientregistration'],
  'Outdoor Master': ['outdoorothercharge', 'service', 'outdoorothercharge (OT)', 'chief', 'diago', 'pasthistory', 'dose', 'visittype', 'visittypegrp', 'visitour'],
  'Outdoor Report': ['patientvisit'],
  'Indoor(IPD)': ['admition', 'moneyreceipt01', 'othercharges'],
  'Indoor Master (IPD)': ['department', 'subdepartment', 'zone', 'area', 'bedmaster', 'testparameter'],
  'Indoor Report': ['admition'],
  'Diagnosis': ['case01', 'moneyreceipt01'],
  'Diagnosis Master': ['test', 'package', 'sampletype'],
  'Dia Report': ['case01'],
  'Booking App': ['appointment_booking_*'],
  'Doctor Section': ['doctormaster', 'speciality'],
  'Marketing': [],
  'MRD Documents': ['mrd_document', 'mrd_document_file', 'mrd_document_version'],
  'AI Features': [],
  'WhatsApp API': [],
  'Setting': ['hospital', 'hospital_user'],
}

export function canAccessSection(
  section: SidebarSection,
  permissions: PermissionMap,
  isSuperAdmin: boolean
): boolean {
  if (isSuperAdmin) return true
  if (section.grant) {
    return permissions[section.grant] === true
  }
  if (section.revoke) {
    return permissions[section.revoke] !== false
  }
  return true
}

export function canAccessItem(
  permission: string | undefined,
  permissionAny: string[] | undefined,
  permissions: PermissionMap,
  isSuperAdmin: boolean
): boolean {
  if (isSuperAdmin) return true
  if (permission) {
    return permissions[permission] !== false
  }
  if (permissionAny && permissionAny.length > 0) {
    return permissionAny.some((key) => permissions[key] !== false)
  }
  return true
}

/** Active when the current route matches a link exactly, or is nested under it. */
export function isRouteActive(pathname: string | null, href: string): boolean {
  const path = (pathname ?? '/').replace(/\/+$/, '') || '/'
  const target = href.replace(/\/+$/, '') || '/'
  return path === target || path.startsWith(`${target}/`)
}

/** Stable empty snapshot so useSyncExternalStore does not loop on the server. */
export const EMPTY_HIDDEN: Record<string, boolean> = {}

/** Same-tab change signal, since the native `storage` event only fires cross-tab. */
export const VISIBILITY_EVENT = 'lords:sidebar-visibility-change'

/** Same-tab change signal for the pinned (icon-rail) sidebar state. */
export const PINNED_EVENT = 'lords:sidebar-pinned-change'

/**
 * useSyncExternalStore requires a referentially stable snapshot, but JSON.parse
 * allocates a new object every call — which would loop forever. Cache by the raw
 * string so the same stored value always returns the same object reference.
 */
const hiddenCache = new Map<string, { raw: string | null; value: Record<string, boolean> }>()

export function readHiddenKeys(storageKey: string): Record<string, boolean> {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(storageKey)
  } catch {
    return EMPTY_HIDDEN
  }

  const cached = hiddenCache.get(storageKey)
  if (cached && cached.raw === raw) return cached.value

  let value = EMPTY_HIDDEN
  if (raw) {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        value = parsed as Record<string, boolean>
      }
    } catch {
      value = EMPTY_HIDDEN
    }
  }

  hiddenCache.set(storageKey, { raw, value })
  return value
}
