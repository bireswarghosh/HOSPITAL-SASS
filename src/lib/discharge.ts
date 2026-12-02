/**
 * Shared discharge types, labels and helpers.
 *
 * The `discert` table is the discharge certificate header. It stores four
 * long free-text blocks in single-letter columns - `G`, `C`, `F`, `E` - which
 * legacy never labelled in the schema. Their meaning comes from the print
 * template, and is fixed here so every screen agrees:
 *
 *   G  Significant Findings      (vitals / clinical findings)
 *   C  Investigation Results
 *   F  Condition at Discharge
 *   E  Follow Up Date (with instruction notes)
 *
 * The other letters (`A`,`B`,`D`,`N`,`M`,`O`,`P`,`Q`,`Diet`) are populated
 * on 11,005 older rows but are read by no page in either codebase - they are
 * kept for the row round-trip and deliberately not surfaced.
 */

/** DiscType is a small int, mapped to a label in the print template. */
const DISCHARGE_TYPES: { value: number; label: string; tone: string }[] = [
  { value: 0, label: 'Normal Discharge', tone: 'emerald' },
  { value: 1, label: 'Discharge On Request', tone: 'amber' },
  { value: 2, label: 'Discharge on Risk Bond', tone: 'rose' },
  { value: 3, label: 'Expired', tone: 'slate' },
  { value: 4, label: 'Referred', tone: 'sky' },
  { value: 5, label: 'Lama', tone: 'slate' },
  { value: 6, label: 'Discharge Against Medical Service', tone: 'violet' },
  { value: 7, label: 'Left Against Discharge Advice', tone: 'rose' },
]

function dischargeTypeLabel(value: unknown): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return ''
  return DISCHARGE_TYPES.find((t) => t.value === n)?.label ?? `Type ${n}`
}

function dischargeTypeTone(value: unknown): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return 'slate'
  return DISCHARGE_TYPES.find((t) => t.value === n)?.tone ?? 'slate'
}

/** True for the two outcomes that end the admission rather than release it. */
function isFinalDischarge(value: unknown): boolean {
  const n = Number(value)
  return n === 3 || n === 7
}

type DiscRow = {
  DisCerId: string
  hospital_id?: number | null
  DisCerNo?: string | null
  DisCerDate?: Date | string | null
  DisCerTime?: string | null
  AdmitionId?: string | null
  DischargeTemplateId?: number | null
  DiscType?: number | null
  UserId?: number | null
  Remarks?: string | null
  Follow?: Date | string | null
  OtDate?: Date | string | null
  D?: string | null
  A?: string | null
  B?: string | null
  C?: string | null
  E?: string | null
  F?: string | null
  G?: string | null
  N?: string | null
  M?: string | null
  O?: string | null
  P?: string | null
  Q?: string | null
  Diet?: string | null
  OTTypeId?: number | null
  DepGroupId?: number | null
}

type MedLine = {
  SlNo?: number | null
  Medicine?: string | null
  dose?: string | null
  unit?: string | null
  days?: string | null
  Type?: string | null
}

/**
 * The advice list is free text in the DB, and legacy's print view shows only
 * `Type || Medicine`. Both are kept so nothing is dropped on round-trip.
 */
function medLineText(l: MedLine): string {
  return [l.Medicine, l.Type, l.dose, l.unit, l.days].map((s) => (s ?? '').trim()).filter(Boolean).join(' — ')
}

/** "medicine — dose — unit — days", the shape the advice editor shows. */
function medLineLabel(l: MedLine): string {
  const parts = [
    (l.Medicine ?? '').trim(),
    (l.dose ?? '').trim(),
    (l.unit ?? '').trim(),
    (l.days ?? '').trim() ? `${(l.days ?? '').trim()} days` : '',
  ].filter(Boolean)
  return parts.join(' — ') || (l.Medicine ?? '').trim()
}

function medLinesToText(lines: MedLine[]): string {
  return lines
    .map((l) => medLineLabel(l).trim())
    .filter(Boolean)
    .map((t, i) => `${i + 1}. ${t}`)
    .join('\n')
}

export {
  DISCHARGE_TYPES,
  dischargeTypeLabel,
  dischargeTypeTone,
  isFinalDischarge,
  medLineText,
  medLineLabel,
  medLinesToText,
}
export type { DiscRow, MedLine }
