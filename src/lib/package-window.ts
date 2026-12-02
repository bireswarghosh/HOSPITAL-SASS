/**
 * Admission package date-window logic, shared by the OT billing drawer and the
 * IPD other-charges form.
 *
 * Both legacy screens asked the same question - "is a package active for this
 * admission on that date?" - and differed only in which opt-in flag gates it:
 * `optotinc` for OT billing, `optotherchargeinc` for other charges. The flag is
 * a parameter here so the two screens cannot drift apart.
 *
 * The window list is identical in both: the `PackagesList` JSON column when it
 * holds an array, otherwise the four legacy
 * PackageId / packagestart / packagevalid column pairs.
 *
 * `PackageAmount*` is deliberately not part of {@link PackageWindowAdmission}:
 * nothing here reads it, and leaving it out keeps this structurally assignable
 * from the narrower `admit` row the admission-detail query selects.
 */

/** The admission fields a package window needs. */
export type PackageWindowAdmission = {
  PackagesList?: string | null
  PackageId?: number | null
  packagestart?: string | null
  packagevalid?: string | null
  PackageId2?: number | null
  packagestart2?: string | null
  packagevalid2?: string | null
  PackageId3?: number | null
  packagestart3?: string | null
  packagevalid3?: string | null
  PackageId4?: number | null
  packagestart4?: string | null
  packagevalid4?: string | null
}

export type PackageRow = {
  PackageId?: number | null
  packagestart?: string | null
  packagevalid?: string | null
}

/** Midnight-normalised Date, or null. Mirrors the legacy `parseDateSafely`. */
export function parseDay(value: unknown): Date | null {
  if (!value) return null
  const s = String(value).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const d = new Date(`${s}T00:00:00`)
  if (Number.isNaN(d.getTime())) return null
  return d
}

/** Mirrors the legacy `getActivePackagesList`. */
export function packagesOf(adm: PackageWindowAdmission | null | undefined): PackageRow[] {
  if (!adm) return []
  let list: PackageRow[] = []
  try {
    if (adm.PackagesList) {
      const parsed = JSON.parse(adm.PackagesList)
      if (Array.isArray(parsed)) list = parsed
    }
  } catch {
    // Corrupt JSON in the column: fall through to the legacy columns.
  }
  if (list.length === 0) {
    const slots = [
      ['PackageId', 'packagestart', 'packagevalid'],
      ['PackageId2', 'packagestart2', 'packagevalid2'],
      ['PackageId3', 'packagestart3', 'packagevalid3'],
      ['PackageId4', 'packagestart4', 'packagevalid4'],
    ] as const
    for (const [idKey, startKey, endKey] of slots) {
      if (adm[idKey]) {
        list.push({ PackageId: adm[idKey], packagestart: adm[startKey], packagevalid: adm[endKey] })
      }
    }
  }
  return list
}

/**
 * True when `gate` is 1 and `date` falls inside one of the admission's package
 * windows.
 *
 * `gate` is the caller-specific opt-in column (`optotinc` for OT billing,
 * `optotherchargeinc` for other charges); it is compared numerically because
 * the column is a smallint that legacy code wrote as both 1 and "1".
 *
 * Mirrors the legacy `isOtPackageActive` / `isOtherChargePackageActive`, both
 * of which also accepted either ordering of the two window dates.
 */
export function isPackageActive(
  adm: PackageWindowAdmission | null | undefined,
  date: unknown,
  gate: unknown
): boolean {
  if (!adm || Number(gate) !== 1) return false
  const day = parseDay(date)
  if (!day) return false
  for (const pkg of packagesOf(adm)) {
    if (!pkg.PackageId || Number(pkg.PackageId) === 0) continue
    const s = parseDay(pkg.packagestart)
    const e = parseDay(pkg.packagevalid)
    if (!s || !e) continue
    const from = s < e ? s : e
    const to = s > e ? s : e
    if (day >= from && day <= to) return true
  }
  return false
}

/** Local-time `YYYY-MM-DD`, matching the date inputs the forms submit. */
export function todayLocal(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
