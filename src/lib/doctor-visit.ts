/**
 * Shared IPD doctor-visit rules for `/api/doctor-visits` and
 * `/api/doctor-visits/[id]`.
 *
 * These live here rather than in a route file on purpose: a `route.ts` module may
 * only export HTTP handlers and route config, and the `[id]` route needs the
 * same amount arithmetic as the collection route. Importing across route files
 * would work in dev and then fail the route-type check on build, so the shared
 * rules are a normal library instead.
 */

/**
 * The legacy financial year, `26-27`, with April as the boundary - March still
 * belongs to the year that started the previous April. `DoctorVisitId` embeds
 * this, so the id allocated for a visit depends on the day it is entered.
 */
export function financialYear(d: Date = new Date()): string {
  const y = d.getFullYear()
  return d.getMonth() >= 3
    ? `${String(y).slice(-2)}-${String(y + 1).slice(-2)}`
    : `${String(y - 1).slice(-2)}-${String(y).slice(-2)}`
}

/**
 * `Amount` is never taken from the client.
 *
 * The legacy form derived it as `Rate x NoOfVisit` in the browser, which meant a
 * stale or tampered form could write a total that never matched its own rate and
 * quantity - two such rows already exist in the table. The server is the only
 * place that can be trusted for an arithmetic field, so both the create and the
 * update path route their amount through here.
 */
export function computeAmount(rate: number, noOfVisit: number): number {
  return rate * (noOfVisit || 0)
}

/** `payAmount` is a doctor payout; blank and 0 both mean "not paid". */
export function toNum(v: unknown, fallback = 0): number {
  if (v === null || v === undefined || v === '') return fallback
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

/** Legacy wrote `0` and `''` interchangeably for "no doctor chosen". */
export function toIntOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '' || v === '0' || v === 0) return null
  const n = Number(v)
  return Number.isInteger(n) ? n : null
}

/** `YYYY-MM-DD` or null, so a malformed date never reaches a `::date` cast. */
export function toISODate(value: unknown): string | null {
  const s = String(value ?? '').trim().slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null
}
