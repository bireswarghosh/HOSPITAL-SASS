/**
 * Shared IP allow/block list helpers for the login restriction feature.
 *
 * Import-free on purpose: used by server routes (`lib/auth.ts`, the profile
 * allowlist endpoint) and safe to import anywhere. Semantics:
 *
 * - Allowlist: blank/`*` = Any address; otherwise a comma-separated list and
 *   only listed addresses may sign in.
 * - Blocklist: blank = no blocks; any listed address is refused even if the
 *   allowlist would pass it. Block always wins.
 */

export function normalizeListIp(ip: string | undefined | null): string {
  let clean = (ip ?? '').trim()
  if (clean.startsWith('::ffff:')) clean = clean.substring(7)
  if (clean === '::1') clean = '127.0.0.1'
  return clean
}

const IPV4_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/
// Permissive IPv6 shape (full, compressed and mixed forms); the comparison
// normalizes both sides, so this only needs to reject garbage.
const IPV6_RE = /^[0-9a-fA-F:.]+$/

export function isValidListIp(entry: string): boolean {
  if (IPV4_RE.test(entry)) return true
  return entry.includes(':') && IPV6_RE.test(entry) && entry.length <= 45
}

export type ParsedIpList = { ok: true; value: string | null } | { ok: false; error: string }

/**
 * Normalizes a raw comma-separated list. `null` means open (Any / no blocks).
 * `'*'` is only meaningful on its own as "Any".
 */
export function parseIpList(raw: unknown, kind: 'allow' | 'block'): ParsedIpList {
  const text = (typeof raw === 'string' ? raw : '').trim()
  if (text === '') return { ok: true, value: null }
  if (text === '*') {
    return kind === 'allow'
      ? { ok: true, value: null }
      : { ok: false, error: '"*" is not a valid block entry - list addresses or leave blank' }
  }
  const entries = text
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean)
  if (entries.length === 0) return { ok: true, value: null }
  if (entries.length > 20) {
    return { ok: false, error: `At most 20 ${kind === 'allow' ? 'allowed' : 'blocked'} IP addresses` }
  }
  for (const entry of entries) {
    if (entry === '*') {
      return {
        ok: false,
        error: kind === 'allow'
          ? '"*" means Any on its own - remove it or clear the whole list'
          : '"*" cannot be blocked - leave the list blank for no blocks',
      }
    }
    if (!isValidListIp(entry)) return { ok: false, error: `"${entry}" is not a valid IP address` }
  }
  // Dedupe on the normalized form (::1 and 127.0.0.1 are the same door).
  const seen = new Set<string>()
  const clean: string[] = []
  for (const entry of entries) {
    const norm = normalizeListIp(entry)
    if (!seen.has(norm)) {
      seen.add(norm)
      clean.push(norm)
    }
  }
  return { ok: true, value: clean.join(', ') }
}

/** True when the address appears on the blocklist. Blank list blocks nothing. */
export function isIpBlocked(reqIp: string | undefined | null, blockedStr: string | null | undefined): boolean {
  const block = (blockedStr ?? '').trim()
  if (!block) return false
  const cleanReq = normalizeListIp(reqIp)
  if (!cleanReq) return false
  return block
    .split(',')
    .map((ip) => normalizeListIp(ip))
    .filter(Boolean)
    .some((entry) => entry === cleanReq)
}

/** Human-readable reason a blocklist rejected an address, or null if passed. */
export function ipBlockRejectionReason(
  reqIp: string | undefined | null,
  blockedStr: string | null | undefined
): string | null {
  if (!isIpBlocked(reqIp, blockedStr)) return null
  return `Login denied: Your IP address (${normalizeListIp(reqIp)}) has been blocked. Please contact the administrator.`
}
