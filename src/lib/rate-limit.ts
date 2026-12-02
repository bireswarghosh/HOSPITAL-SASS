import 'server-only'

/**
 * Fixed-window rate limiter for the unauthenticated auth endpoints.
 *
 * In-memory on purpose: this process already holds the session state that
 * matters, it keeps the public endpoints dependency-free, and a login screen
 * only needs to blunt casual hammering, not survive a distributed attack. If
 * this app is ever run on more than one instance, move the counters to Redis -
 * per-instance limits are additive, not shared.
 */
type Bucket = { count: number; resetAt: number }

const buckets = new Map<string, Bucket>()

// Stop the map growing without bound on a long-running process.
const SWEEP_INTERVAL_MS = 60_000
let lastSweep = Date.now()

function sweep(now: number) {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return
  lastSweep = now
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key)
  }
}

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfter: number }

/**
 * @param limit  attempts allowed inside the window
 * @param windowMs  window length
 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now()
  sweep(now)

  const existing = buckets.get(key)
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true }
  }

  if (existing.count >= limit) {
    return { allowed: false, retryAfter: Math.ceil((existing.resetAt - now) / 1000) }
  }

  existing.count += 1
  return { allowed: true }
}

/** Pulls the caller's address out of the usual proxy headers. */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  return req.headers.get('x-real-ip')?.trim() || 'unknown'
}
