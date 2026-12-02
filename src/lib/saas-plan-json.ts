/**
 * Parse a plan's `feature_json` / `limits_json` value on the way into Prisma.
 *
 * The hospital dashboard reads these as primitive-to-primitive maps (limits,
 * flags). The API accepts either a raw object or a JSON string - a string is
 * run through `JSON.parse` so a browser form cannot smuggle in a payload that
 * is shaped like a value but never actually parsed. Returns `{}` for nullish.
 */
export async function parseJsonField(v: unknown): Promise<Record<string, unknown>> {
  if (v === null || v === undefined) return {}
  if (typeof v === 'object') return v as Record<string, unknown>
  if (typeof v === 'string') {
    try {
      return JSON.parse(v) as Record<string, unknown>
    } catch {
      throw new Error('Invalid JSON')
    }
  }
  return {}
}