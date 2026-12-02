import 'server-only'

import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { normaliseHospitalCode } from '@/lib/hospital-code'

/**
 * Shared Booking App patient credential logic for the app signin
 * (`/api/v1/patient-auth/signin`) and the browser portal login
 * (`/api/v1/patient/session`). One implementation so the two doors cannot
 * drift apart on hashing, enumeration resistance, or hospital scoping.
 */

export const DUMMY_HASH = bcrypt.hashSync('no-such-account', 10)

export type PatientCandidate = {
  id: number
  password: string | null
  status?: string | null
  hospital_id?: number | null
}

/**
 * Matches a plaintext password against candidates. bcrypt hashes compare
 * normally; legacy plaintext rows still match once and are silently upgraded
 * to bcrypt on success. Returns the winner or null — callers answer both
 * outcomes with the identical 401 so accounts cannot be enumerated.
 */
export async function matchPatientPassword<T extends PatientCandidate>(
  candidates: T[],
  password: string
): Promise<T | null> {
  for (const c of candidates) {
    const stored = c.password ?? ''
    if (!password || !stored) continue
    let ok = false
    if (stored.startsWith('$2')) {
      try {
        ok = await bcrypt.compare(password, stored)
      } catch {
        ok = false
      }
    } else if (stored === password) {
      ok = true
      try {
        await prisma.appointment_booking_app_patient.update({
          where: { id: c.id },
          data: { password: await bcrypt.hash(password, 10) },
        })
      } catch {
        /* login still succeeds; the upgrade retries next time */
      }
    }
    if (ok) return c
  }
  // Same cost as a real compare so timing does not leak account existence.
  try {
    await bcrypt.compare(password || 'no-such-account', DUMMY_HASH)
  } catch {
    /* constant-time padding only */
  }
  return null
}

export type ResolvedHospital = { hospital_id: number; hospital_code: string | null }

/** Active hospital for a typed Hospital ID, or null when unknown/suspended. */
export async function resolveHospitalByCode(code: string | null): Promise<ResolvedHospital | null> {
  if (!code) return null
  const hospital = await prisma.hospital.findUnique({
    where: { hospital_code: code },
    select: { hospital_id: true, hospital_code: true, status: true },
  })
  if (!hospital || hospital.status !== 'active') return null
  return { hospital_id: hospital.hospital_id, hospital_code: hospital.hospital_code }
}

export function parseHospitalCode(body: { hospital_code?: unknown; hospitalCode?: unknown }): string | null {
  return normaliseHospitalCode(body.hospital_code ?? body.hospitalCode)
}

/**
 * Which hospital's catalogue a signed-in patient browses.
 *
 * Explicit `?hospital_id=` wins when it names an active hospital (browsing a
 * catalogue is harmless; booking still stamps the session/home hospital, so
 * this cannot misattribute anything). Otherwise the session hospital, then
 * the patient's home hospital, then the default hospital — never null when
 * a default exists, so callers can filter without a fallback branch.
 */
export async function resolveCatalogHospital(
  session: { patientId: number; hospitalId?: number },
  _requestedId?: number | null
): Promise<number | null> {
  // A patient's catalogue is always their session/home hospital. Explicit
  // `?hospital_id=` overrides are intentionally ignored so one hospital's
  // patients can never browse another tenant's catalogue.
  if (session.hospitalId) return session.hospitalId
  const patient = await prisma.appointment_booking_app_patient
    .findUnique({ where: { id: session.patientId }, select: { hospital_id: true } })
    .catch(() => null)
  if (patient?.hospital_id) return patient.hospital_id
  const def = await prisma.hospital
    .findFirst({ where: { slug: 'lords-health-care' }, select: { hospital_id: true } })
    .catch(() => null)
  return def?.hospital_id ?? null
}

/** Shared catalogue scope. Strict by default: only this hospital's rows.
 *
 * Legacy rows with `hospital_id = NULL` predate tenancy; they belong to the
 * platform's default tenant (LORDS), so only that hospital may include them.
 * Pass `includeUnassigned: true` after checking `legacyCatalogBelongsTo`.
 */
export function catalogScope(
  hospitalId: number | null,
  includeUnassigned = false
) {
  if (hospitalId === null) return {}
  if (includeUnassigned) {
    return { OR: [{ hospital_id: hospitalId }, { hospital_id: null }] }
  }
  return { hospital_id: hospitalId }
}

/** True when this hospital is the default tenant that owns legacy NULL rows. */
export async function legacyCatalogBelongsTo(
  hospitalId: number | null
): Promise<boolean> {
  if (hospitalId === null) return false
  const def = await prisma.hospital
    .findFirst({
      where: { slug: 'lords-health-care' },
      select: { hospital_id: true },
    })
    .catch(() => null)
  return def?.hospital_id === hospitalId
}
