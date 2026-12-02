/**
 * Recursively converts Prisma `$queryRawUnsafe` values into JSON-safe ones.
 *
 * Raw queries return PostgreSQL `bigint` as JS `bigint`, which makes
 * `NextResponse.json()` throw `TypeError: Do not know how to serialize a
 * BigInt` (an empty-body 500 the client can only report as a network error).
 * Exactly-representable bigints become numbers, larger ones become strings.
 * Class instances with their own `toJSON` (Prisma `Decimal`, `Date`) and
 * Buffers are left untouched - `JSON.stringify` already handles them.
 */
export function toJsonSafe<T>(value: T): T {
  if (typeof value === 'bigint') {
    return (
      value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= BigInt(-Number.MAX_SAFE_INTEGER)
        ? Number(value)
        : String(value)
    ) as T
  }
  if (Array.isArray(value)) return value.map(toJsonSafe) as T
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value)
    if (proto !== Object.prototype && proto !== null) return value
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = toJsonSafe(v)
    return out as T
  }
  return value
}
