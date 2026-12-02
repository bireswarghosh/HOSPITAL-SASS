export const OPERATOR_ACCESS_SECTIONS = [
  { key: 'overview', label: 'Overview', description: 'Platform dashboard and hub' },
  { key: 'hospitals', label: 'Hospitals', description: 'Tenant registry and hospital users' },
  { key: 'plans', label: 'Plans', description: 'Plan catalog and pricing' },
  { key: 'subscriptions', label: 'Subscriptions', description: 'Assign plans and manage billing' },
  { key: 'operators', label: 'Operators', description: 'Platform operator team' },
  { key: 'reports', label: 'Reports', description: 'Revenue and usage reports' },
  { key: 'monitoring', label: 'Monitoring', description: 'Tenant monitoring panel' },
  { key: 'system-health', label: 'System Health', description: 'Collector and platform health' },
  { key: 'backup-center', label: 'Backup Center', description: 'Backup readiness and commands' },
  { key: 'storage', label: 'Storage Center', description: 'Database storage inventory' },
  { key: 'cron', label: 'Cron Monitor', description: 'Collection cycles and manual runs' },
  { key: 'help', label: 'Help & Tickets', description: 'Support desk' },
  { key: 'settings', label: 'Settings', description: 'Platform settings hub' },
] as const

export type OperatorAccessKey = (typeof OPERATOR_ACCESS_SECTIONS)[number]['key']

export const ALL_OPERATOR_ACCESS: OperatorAccessKey[] = OPERATOR_ACCESS_SECTIONS.map((section) => section.key)

/** NULL means unrestricted (legacy accounts). Malformed JSON also fails open. */
export function parseOperatorPermissions(raw: string | null | undefined): OperatorAccessKey[] | null {
  if (raw === null || raw === undefined || raw.trim() === '') return null
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    const allowed = new Set(ALL_OPERATOR_ACCESS)
    return parsed.filter((key): key is OperatorAccessKey => typeof key === 'string' && allowed.has(key as OperatorAccessKey))
  } catch {
    return null
  }
}

export function operatorCanAccess(
  role: string,
  permissions: string | null | undefined,
  key: OperatorAccessKey
): boolean {
  if (role === 'superadmin') return true
  const parsed = parseOperatorPermissions(permissions ?? null)
  if (parsed === null) return true
  return key === 'overview' || parsed.includes(key)
}

export type RoleBundle = { name: string; permissions: string | null; is_active?: boolean }

/**
 * Live role resolution for the console shell.
 *
 * An operator's own `permissions` array always wins when set. Otherwise the
 * bundle of the matching active `saas_role` row applies, so editing a role
 * updates every holder immediately with no per-account writes. An inactive
 * role resolves to no sections (fail closed). Unknown role + no explicit
 * permissions preserves the legacy fail-open (all sections), and
 * `superadmin` keeps its bypass via `operatorCanAccess`.
 */
export function resolveRolePermissions(
  role: string,
  ownPermissions: string | null | undefined,
  roles: RoleBundle[]
): string | null {
  if (ownPermissions !== null && ownPermissions !== undefined && ownPermissions.trim() !== '') {
    return ownPermissions
  }
  const bundle = roles.find((r) => r.name.toLowerCase() === role.toLowerCase())
  if (!bundle) return null
  if (bundle.is_active === false) return '[]'
  return bundle.permissions
}
