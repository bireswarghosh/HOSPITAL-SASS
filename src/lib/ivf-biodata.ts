/**
 * Shared field contract for the IVF Biodata Master API.
 *
 * The legacy page and its Express router disagreed about almost every field:
 * the form sent `husbandPhoto` while the router read `HusbandPhoto` from a JSON
 * body, the form PUT to `/ivf-biodata/${IVFNo}` while the router matched on
 * `IVFId`, and the Date input had no `name` so it was never sent at all. Rather
 * than port three disagreeing shapes, the routes here share one definition and
 * both sides are built from it.
 */

/** The four categories the legacy select offered. */
export const IVF_TYPES = ['PATIENT', 'SURROGACY', 'EGG DONOR', 'SPERM DONOR'] as const
export type IvfType = (typeof IVF_TYPES)[number]

export const DEFAULT_IVF_TYPE: IvfType = 'PATIENT'

/**
 * Free-text columns the form edits. `Add2`, `Add3`, `Document` and `WDocument`
 * exist in the table but appear nowhere in the legacy form, so they are left
 * alone rather than blanked on update.
 */
export const IVF_TEXT_FIELDS = [
  'Name',
  'Add1',
  'Complexion',
  'EyeColour',
  'BloodGroup',
  'Height',
  'Weight',
  'Occupation',
  'PhoneNo',
  'WName',
  'WAdd1',
  'WComplexion',
  'WEyeColour',
  'WBloodGroup',
  'WHeight',
  'WWeight',
  'WOccupation',
  'WPhoneNo',
  'HusbandName',
  'AgentName',
] as const

/** Numeric columns. Sent as strings by the form, stored as integer. */
export const IVF_INT_FIELDS = ['Age', 'WAge'] as const

export type IvfTextField = (typeof IVF_TEXT_FIELDS)[number]
export type IvfIntField = (typeof IVF_INT_FIELDS)[number]

export type IvfBiodataInput = {
  IVFNo: string
  Type: IvfType
  IVFDate: string
} & { [K in IvfTextField]: string | null } & { [K in IvfIntField]: number | null }

/** Trims, then maps empty string to null so the column stores NULL not "". */
function text(value: FormDataEntryValue | null): string | null {
  if (value === null) return null
  const trimmed = String(value).trim()
  return trimmed === '' ? null : trimmed
}

/**
 * Age columns are integers. Legacy passed the raw string through, so a stray
 * character reached an integer column and the insert failed; anything
 * non-numeric now becomes null rather than a broken row.
 */
function int(value: FormDataEntryValue | null): number | null {
  const raw = text(value)
  if (raw === null) return null
  if (!/^-?\d{1,3}$/.test(raw)) return null
  return Number(raw)
}

/** `yyyy-mm-dd` for SQL, or today when the field is absent or unparseable. */
export function toDateString(value: FormDataEntryValue | null): string {
  const raw = text(value)
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  if (raw) {
    const parsed = new Date(raw)
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10)
  }
  return new Date().toISOString().slice(0, 10)
}

function ivfType(value: FormDataEntryValue | null): IvfType {
  const raw = text(value)
  return (IVF_TYPES as readonly string[]).includes(raw ?? '') ? (raw as IvfType) : DEFAULT_IVF_TYPE
}

/**
 * Builds the validated payload from a multipart form. `IVFNo` and `Type` are
 * read separately because they are validated by the routes (IVFNo also has to be
 * unique per tenant).
 */
export function parseIvfForm(form: FormData): Omit<IvfBiodataInput, 'IVFNo'> & { IVFNo: string } {
  const payload = {
    IVFNo: text(form.get('IVFNo')) ?? '',
    Type: ivfType(form.get('Type')),
    IVFDate: toDateString(form.get('IVFDate')),
  } as Record<string, unknown>

  for (const field of IVF_TEXT_FIELDS) payload[field] = text(form.get(field))
  for (const field of IVF_INT_FIELDS) payload[field] = int(form.get(field))

  return payload as unknown as Omit<IvfBiodataInput, 'IVFNo'> & { IVFNo: string }
}

/** True when a donor/surrogacy row is missing the name the form marks required. */
export function validateIvfPayload(payload: { IVFNo: string; Type: IvfType; Name?: string | null; WName?: string | null }): string | null {
  if (!payload.IVFNo) return 'Registration No is required'
  if (payload.Type === 'PATIENT') {
    if (!payload.Name) return 'Husband name is required'
    if (!payload.WName) return 'Wife name is required'
  } else if (!payload.Name) {
    return `${payload.Type} name is required`
  }
  return null
}
