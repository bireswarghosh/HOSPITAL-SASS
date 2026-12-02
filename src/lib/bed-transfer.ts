/**
 * Shared IPD bed-transfer rules for `/api/admition-beds` and
 * `/api/admition-beds/vacant`, plus the two screens that drive them.
 *
 * `admitionbed` is a per-admission history of bed allocations: one row per
 * transfer, with `SlNo` as the per-admission sequence. The row whose `Release`
 * is `'N'` is the patient's current bed; every earlier row is closed.
 */

/**
 * Local wall-clock time in the shape the legacy form stored in `AdmitionTime` /
 * `ReleaseTime` - `toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })`,
 * e.g. `09:15 AM`.
 *
 * The columns are free text, not timestamps, and the legacy wrote this exact
 * format, so new rows have to keep matching the 14k rows already in the table.
 */
export function nowTimeText(d: Date = new Date()): string {
  const h = d.getHours()
  const ampm = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 || 12
  return `${String(h12).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${ampm}`
}

/** `YYYY-MM-DD` or null, so a malformed date never reaches a `::date` cast. */
export function toISODate(value: unknown): string | null {
  const s = String(value ?? '').trim().slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null
}

export function toNum(v: unknown, fallback = 0): number {
  if (v === null || v === undefined || v === '') return fallback
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

export function toIntOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '' || v === '0' || v === 0) return null
  const n = Number(v)
  return Number.isInteger(n) ? n : null
}

/**
 * BedId 0 is the legacy `--Select--` sentinel, not a real bed.
 *
 * It is worth rejecting explicitly rather than trusting the picker: two
 * admissions in the live table (`000008/26-27`, `000009/26-27`) already carry
 * open transfer rows pointing at bed 0, which is how a half-filled form ends up
 * looking like a real allocation.
 */
export function isRealBed(bedId: number | null): bedId is number {
  return bedId !== null && Number.isInteger(bedId) && bedId > 0
}

/** `Y` means the bed is free, `N` occupied. Anything else (`V`) is unusable. */
export const VACANT_FREE = 'Y'
export const VACANT_TAKEN = 'N'
/** `admitionbed.Release` - the row that is still holding the bed. */
export const VACANT_RELEASED = 'Y'
