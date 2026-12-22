import 'server-only'

import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { SignJWT, jwtVerify } from 'jose'
import { env } from '@/lib/env'
import { prisma } from '@/lib/prisma'

/** Browser cookie that keeps a Booking App patient signed in to `/patient`. */
export const PATIENT_COOKIE_NAME = 'patient_session'

const encodedPatientKey = new TextEncoder().encode(env.sessionSecret)

export type PatientSession = {
  patientId: number
  /** Hospital user who opened this patient session from the staff panel. */
  impersonatedBy?: number
  hospitalId?: number
}

type PatientSessionOptions = {
  impersonatedBy?: number
  hospitalId?: number
  /** JWT lifetime. App access tokens are short-lived; the portal cookie is 7d. */
  expiresIn?: string
}

/** Mint a patient JWT. Payload carries ids only; everything else is re-read per request. */
export async function encryptPatientSession(
  patientId: number,
  options: PatientSessionOptions = {}
): Promise<string> {
  return new SignJWT({
    patientId,
    kind: 'booking-patient',
    ...(options.impersonatedBy ? { impersonatedBy: options.impersonatedBy } : {}),
    ...(options.hospitalId ? { hospitalId: options.hospitalId } : {}),
  } as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? '7d')
    .sign(encodedPatientKey)
}

export async function decryptPatientSession(
  token: string | undefined | null
): Promise<PatientSession | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, encodedPatientKey, { algorithms: ['HS256'] })
    const patientId = Number((payload as { patientId?: unknown }).patientId)
    if (!Number.isInteger(patientId) || patientId <= 0) return null
    if ((payload as { kind?: unknown }).kind !== 'booking-patient') return null
    const impersonatedBy = Number((payload as { impersonatedBy?: unknown }).impersonatedBy)
    const hospitalId = Number((payload as { hospitalId?: unknown }).hospitalId)
    return {
      patientId,
      ...(Number.isInteger(impersonatedBy) && impersonatedBy > 0 ? { impersonatedBy } : {}),
      ...(Number.isInteger(hospitalId) && hospitalId > 0 ? { hospitalId } : {}),
    }
  } catch {
    return null
  }
}

/**
 * The signed-in patient, or null. The account itself is re-read every time so
 * deactivating it in `/Patient-list` signs the browser out immediately instead
 * of at the end of the JWT's seven days.
 */
const PATIENT_CACHE_TTL_MS = 20_000
const patientActiveCache = new Map<number, { ok: boolean; expiresAt: number }>()

export const getPatientSession = cache(async (): Promise<PatientSession | null> => {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()])
  // Flutter sends `Authorization: Bearer <access token>`; the browser portal
  // still uses the `patient_session` cookie. Bearer wins when both are present.
  const auth = headerStore.get('authorization') ?? ''
  const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : ''
  const token = bearer || cookieStore.get(PATIENT_COOKIE_NAME)?.value
  const session = await decryptPatientSession(token)
  if (!session) return null
  const now = Date.now()
  const hit = patientActiveCache.get(session.patientId)
  let isActive: boolean
  if (hit && hit.expiresAt > now) {
    isActive = hit.ok
  } else {
    const patient = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: session.patientId },
      select: { id: true, status: true },
    })
    isActive = Boolean(patient && (patient.status ?? 'ACTIVE').toUpperCase() !== 'INACTIVE')
    patientActiveCache.set(session.patientId, { ok: isActive, expiresAt: now + PATIENT_CACHE_TTL_MS })
  }
  if (!isActive) return null
  return {
    patientId: session.patientId,
    ...(session.impersonatedBy ? { impersonatedBy: session.impersonatedBy } : {}),
    ...(session.hospitalId ? { hospitalId: session.hospitalId } : {}),
  }
})

/**
 * Home hospital id for a booking made by this patient session.
 *
 * Order: an explicit session hospital (staff impersonation) wins, then the
 * patient's own home hospital from signup, then the default hospital so a
 * booking is never unattributed. No request parameter is trusted.
 */
export async function resolvePatientHospital(
  session: Pick<PatientSession, 'patientId' | 'hospitalId'>,
  patientHospitalId?: number | null
): Promise<number | null> {
  if (session.hospitalId) return session.hospitalId
  if (patientHospitalId) return patientHospitalId
  const patient = await prisma.appointment_booking_app_patient
    .findUnique({ where: { id: session.patientId }, select: { hospital_id: true } })
    .catch(() => null)
  if (patient?.hospital_id) return patient.hospital_id
  // Same default-tenant convention as the logs and templates readers.
  const def = await prisma.hospital
    .findFirst({ where: { slug: 'lords-health-care' }, select: { hospital_id: true } })
    .catch(() => null)
  return def?.hospital_id ?? null
}
