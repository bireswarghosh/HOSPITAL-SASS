/**
 * Client-safe Sample Type constants.
 *
 * These must stay free of any `prisma` import: the Sample Type page is a
 * client component, and pulling the Prisma client into the browser bundle
 * crashes the whole app at compile time.
 */

/** sampletype."SampleType" is varchar(50). */
export const SAMPLE_TYPE_MAX = 50

/** sampletype."Colour" is varchar(20). */
export const COLOUR_MAX = 20

export const DEFAULT_LIMIT = 20
export const MAX_LIMIT = 200

/**
 * The legacy page hard-coded these as <option value="..."> and one of them was
 * `value="REd"` (capital RE, lowercase d), so selecting Red stored the
 * misspelled string "REd". Colours are now canonical values that the API
 * normalises to, so the typo cannot come back.
 *
 * Add a new colour here to make it selectable.
 */
export const COLOURS = [
  'Red',
  'Lavender',
  'Orange',
  'Light Blue',
  'Gray',
  'Green',
  'Black',
] as const

export type SampleTypeColour = (typeof COLOURS)[number]

/** Case-insensitive lookup that returns the canonical spelling, or null. */
export function normaliseColour(raw: unknown): string | null {
  const s = (raw ?? '').toString().trim()
  if (!s) return null
  return COLOURS.find((c) => c.toLowerCase() === s.toLowerCase()) ?? null
}

export type SampleTypeRow = {
  SampleTypeId: number
  SampleType: string | null
  Colour: string | null
}
