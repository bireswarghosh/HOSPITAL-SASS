import 'server-only'

/** Medicine reminder validation shared by the app and staff APIs. */

export const FREQUENCIES = ['daily', 'weekly', 'custom'] as const
export type Frequency = (typeof FREQUENCIES)[number]

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

export type ReminderInput = {
  medicine_name: string
  dosage: string | null
  frequency: Frequency
  days: string | null
  times: string[]
  start_date: Date | null
  end_date: Date | null
  notes: string | null
  active: boolean
}

export type ValidationResult = { ok: true; value: ReminderInput } | { ok: false; message: string }

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

function parseDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const s = value.trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  // UTC midnight: `@db.Date` stores the date as-is, so building it in local time
  // shifts the day backwards for positive offsets (e.g. IST).
  const d = new Date(`${s}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * Validates a create/update body.
 *
 * `medicine_name` is required (150 chars max). `times` must be 1–10 entries of
 * `HH:mm`; `frequency` is daily | weekly | custom, and weekly requires at least
 * one valid day from mon..sun. `end_date` cannot precede `start_date`.
 */
export function parseReminderBody(body: Record<string, unknown>): ValidationResult {
  const name = typeof body.medicine_name === 'string' ? body.medicine_name.trim() : ''
  if (!name) return { ok: false, message: 'medicine_name is required' }
  if (name.length > 150) return { ok: false, message: 'medicine_name must be 150 characters or fewer' }

  const dosageRaw = typeof body.dosage === 'string' ? body.dosage.trim() : ''
  if (dosageRaw.length > 100) return { ok: false, message: 'dosage must be 100 characters or fewer' }

  const frequency = (typeof body.frequency === 'string' ? body.frequency.trim().toLowerCase() : 'daily') as Frequency
  if (!FREQUENCIES.includes(frequency)) {
    return { ok: false, message: `frequency must be one of: ${FREQUENCIES.join(', ')}` }
  }

  let days: string | null = null
  if (frequency === 'weekly') {
    const raw = Array.isArray(body.days) ? body.days : typeof body.days === 'string' ? body.days.split(',') : []
    const cleaned = raw
      .map((d) => String(d).trim().toLowerCase().slice(0, 3))
      .filter((d) => (DAY_KEYS as readonly string[]).includes(d))
    const unique = Array.from(new Set(cleaned))
    if (unique.length === 0) return { ok: false, message: 'days is required for weekly reminders (mon..sun)' }
    days = unique.join(',')
  }

  const rawTimes = Array.isArray(body.times)
    ? body.times
    : typeof body.times === 'string'
      ? body.times.split(',')
      : []
  const times = rawTimes.map((t) => String(t).trim()).filter(Boolean)
  if (times.length === 0) return { ok: false, message: 'At least one time is required' }
  if (times.length > 10) return { ok: false, message: 'At most 10 times per reminder' }
  for (const t of times) {
    if (!TIME_RE.test(t)) return { ok: false, message: `Time "${t}" must be HH:mm (24-hour)` }
  }

  const start = parseDate(body.start_date)
  const end = parseDate(body.end_date)
  if (body.start_date && !start) return { ok: false, message: 'start_date must be YYYY-MM-DD' }
  if (body.end_date && !end) return { ok: false, message: 'end_date must be YYYY-MM-DD' }
  if (start && end && end < start) return { ok: false, message: 'end_date cannot be before start_date' }

  const notesRaw = typeof body.notes === 'string' ? body.notes.trim() : ''
  if (notesRaw.length > 300) return { ok: false, message: 'notes must be 300 characters or fewer' }

  return {
    ok: true,
    value: {
      medicine_name: name,
      dosage: dosageRaw || null,
      frequency,
      days,
      times: Array.from(new Set(times)).sort(),
      start_date: start,
      end_date: end,
      notes: notesRaw || null,
      active: body.active === undefined ? true : body.active !== false,
    },
  }
}

/** JSON shape returned to the app/staff screens. */
export function serialiseReminder(row: {
  id: number
  patient_id: number
  hospital_id: number | null
  medicine_name: string
  dosage: string | null
  frequency: string
  days: string | null
  times: unknown
  start_date: Date | null
  end_date: Date | null
  notes: string | null
  active: boolean
  created_by: string
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: row.id,
    patient_id: row.patient_id,
    medicine_name: row.medicine_name,
    dosage: row.dosage ?? '',
    frequency: row.frequency,
    days: row.days ? row.days.split(',') : [],
    times: Array.isArray(row.times) ? row.times : [],
    start_date: row.start_date ? row.start_date.toISOString().slice(0, 10) : null,
    end_date: row.end_date ? row.end_date.toISOString().slice(0, 10) : null,
    notes: row.notes ?? '',
    active: row.active,
    created_by: row.created_by,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  }
}
