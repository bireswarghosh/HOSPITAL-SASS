/**
 * Shared validation for the speciality master.
 *
 * The rules are legacy's express-validator chain from
 * `routes/OPD/speciality.router.js`:
 *
 *   body('Speciality').trim().isLength({ min: 1, max: 50 })
 *   body('Code').optional().isLength({ max: 3 })
 *   body('OT').optional().isLength({ max: 1 })
 *
 * Legacy threw those messages away — every one surfaced as a 500 "Internal
 * server error" from the controller — so they are returned as 400s here.
 *
 * Two column facts from `prisma/schema.prisma` and the live table:
 *
 * - `Speciality` is `VarChar(50)` and nullable. Legacy's `isLength({ min: 1 })`
 *   rejects empty, so a blank name is a 400 even though the column would take
 *   one. Kept.
 * - `Code` is `VarChar(3)` and 53 of the 59 existing rows hold NULL, not `''`.
 *   A blank code is therefore written as NULL, which is what legacy's
 *   `Code || null` produced.
 * - `OT` is `VarChar(1)`. Legacy defaulted it to `'N'`; the one row with a NULL
 *   `OT` predates that default and is left alone, since this only runs on write.
 */

export type SpecialityInput = {
  Speciality: string
  Code: string | null
  OT: string
}

export type SpecialityRow = {
  SpecialityId: number
  Speciality: string | null
  Code: string | null
  OT: string | null
  Active: number | null
}

type ValidationError = { field: string; message: string }

const MAX_NAME = 50
const MAX_CODE = 3

export function validateSpecialityInput(
  body: Record<string, unknown> | null
): { ok: true; data: SpecialityInput } | { ok: false; errors: ValidationError[] } {
  if (!body) {
    return { ok: false, errors: [{ field: 'Speciality', message: 'Speciality name is required (max 50 chars)' }] }
  }

  const errors: ValidationError[] = []

  const rawName = typeof body.Speciality === 'string' ? body.Speciality : ''
  const name = rawName.trim()
  if (name.length < 1 || name.length > MAX_NAME) {
    errors.push({ field: 'Speciality', message: 'Speciality name is required (max 50 chars)' })
  }

  // Legacy's `isLength({ max: 3 })` on an optional field still ran when the
  // value was present but too long, and skipped it entirely when absent.
  const rawCode = typeof body.Code === 'string' ? body.Code.trim() : ''
  if (rawCode.length > MAX_CODE) {
    errors.push({ field: 'Code', message: 'Code must be max 3 characters' })
  }

  // `OT` is a single-character flag column. Legacy passed any single character
  // through; the select only ever offered Y and N, so anything else is a value
  // the UI cannot produce and is rejected rather than stored.
  const rawOt = typeof body.OT === 'string' ? body.OT.trim() : ''
  if (rawOt.length > 1) {
    errors.push({ field: 'OT', message: 'OT must be a single character' })
  } else if (rawOt !== '' && rawOt !== 'Y' && rawOt !== 'N') {
    errors.push({ field: 'OT', message: "OT must be 'Y' or 'N'" })
  }

  if (errors.length > 0) return { ok: false, errors }

  return {
    ok: true,
    data: {
      Speciality: name,
      Code: rawCode === '' ? null : rawCode,
      OT: rawOt === '' ? 'N' : rawOt,
    },
  }
}

export function toSpecialityRow(row: SpecialityRow): SpecialityRow {
  return {
    SpecialityId: row.SpecialityId,
    Speciality: row.Speciality,
    Code: row.Code,
    OT: row.OT,
    Active: row.Active,
  }
}
