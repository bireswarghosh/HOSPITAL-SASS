import 'server-only'

import { prisma } from '@/lib/prisma'

/**
 * Short operator-facing hospital id (`hospital_code`).
 *
 * Derived from the name (first 5 alphanumerics, uppercased — "Lords Health
 * Care" -> "LORDS") and editable from the console. It is the future Booking
 * App hospital alias / login prefix, so it is unique, immutable-by-convention
 * (edits are allowed but break printed QR/links), and 2–10 uppercase
 * alphanumerics to fit both 5-char codes and longer aliases (NABANIR, SCBAGCHI).
 */

const CODE_RE = /^[A-Z0-9]{2,10}$/

export function deriveHospitalCode(name: string): string {
  const base = name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5)
  return base || 'HOSP'
}

export function normaliseHospitalCode(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null
  const code = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, '')
  return code === '' ? null : code
}

export function isValidHospitalCode(code: string): boolean {
  return CODE_RE.test(code)
}

/** First free code for `base`, suffixing (`LORDS`, `LORD2`, …) on collision. */
export async function uniqueHospitalCode(
  base: string,
  excludeHospitalId?: number
): Promise<string> {
  let code = base
  for (let i = 1; i < 1000; i++) {
    const existing = await prisma.hospital.findUnique({
      where: { hospital_code: code },
      select: { hospital_id: true },
    })
    if (!existing || existing.hospital_id === excludeHospitalId) return code
    const suffix = String(i)
    code = `${base.slice(0, 10 - suffix.length)}${suffix}`
  }
  return `${base.slice(0, 6)}${Date.now().toString(36).toUpperCase().slice(-4)}`
}
