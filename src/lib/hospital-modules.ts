import 'server-only'

import { prisma } from '@/lib/prisma'
import { MODULE_CATALOG, moduleStorageKey } from '@/lib/module-catalog'

function planModuleKeys(value: unknown): Set<string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return new Set()
  const modules = (value as { modules?: unknown }).modules
  if (!Array.isArray(modules)) return new Set()
  return new Set(modules.filter((key): key is string => typeof key === 'string'))
}

/**
 * Effective module keys for one hospital.
 *
 * A `hospital_module` row is the explicit override; otherwise the active/trial
 * plan's module list decides. Returns `null` when the lookup itself fails so a
 * database hiccup never hides the entire hospital sidebar.
 */
const MODULE_CACHE_TTL_MS = 60_000
const moduleCache = new Map<number, { value: Set<string> | null; expiresAt: number }>()

export function clearHospitalModulesCache(hospitalId?: number): void {
  if (hospitalId === undefined) moduleCache.clear()
  else moduleCache.delete(hospitalId)
}

export async function getEnabledHospitalModules(hospitalId: number): Promise<Set<string> | null> {
  const now = Date.now()
  const cached = moduleCache.get(hospitalId)
  if (cached && cached.expiresAt > now) return cached.value
  try {
    const [hospital, rows] = await Promise.all([
      prisma.hospital.findUnique({
        where: { hospital_id: hospitalId },
        select: {
          subscription: {
            where: { status: { in: ['active', 'trial'] } },
            orderBy: { updated_at: 'desc' },
            take: 1,
            select: { plan: { select: { feature_json: true } } },
          },
        },
      }),
      prisma.hospital_module.findMany({
        where: { hospital_id: hospitalId },
        select: { module_key: true, enabled: true },
      }),
    ])
    if (!hospital) return null

    const planModules = planModuleKeys(hospital.subscription[0]?.plan.feature_json)
    const overrides = new Map(rows.map((row) => [row.module_key, row.enabled]))

    const enabled = new Set<string>()
    for (const module of MODULE_CATALOG) {
      const override = overrides.get(moduleStorageKey(module.key))
      if (override ?? planModules.has(module.key)) enabled.add(module.key)
    }
    moduleCache.set(hospitalId, { value: enabled, expiresAt: now + MODULE_CACHE_TTL_MS })
    return enabled
  } catch (error) {
    console.error('[hospital-modules] failed to resolve modules:', error)
    return null
  }
}
