import 'server-only'

import crypto from 'node:crypto'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { decryptPatientSession, type PatientSession } from '@/lib/patient-session'

let profileColumnsVerified = false

export async function ensurePatientProfileColumns(): Promise<void> {
  if (profileColumnsVerified) return
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "appointment_booking_app_patient"
         ADD COLUMN IF NOT EXISTS "dateOfBirth" DATE DEFAULT NULL,
         ADD COLUMN IF NOT EXISTS "height" REAL DEFAULT NULL`
    )
    profileColumnsVerified = true
  } catch (e) {
    console.error('ensurePatientProfileColumns warning:', e)
  }
}

export function calculateAgeFromDob(dob: Date): number {
  const today = new Date()
  let age = today.getFullYear() - dob.getFullYear()
  const monthDiff = today.getMonth() - dob.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age -= 1
  }
  return Math.max(0, Math.min(150, age))
}

export async function readPatientAuthSession(
  request: NextRequest
): Promise<PatientSession | null> {
  const header = request.headers.get('authorization') ?? ''
  if (!header.toLowerCase().startsWith('bearer ')) return null
  return decryptPatientSession(header.slice(7).trim())
}

export async function fetchFullPatientProfile(patientId: number) {
  await ensurePatientProfileColumns()
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      id: number
      fullName: string
      email: string
      countryCode: string | null
      mobileNo: string
      gender: string | null
      bloodGroup: string | null
      age: number | null
      dateOfBirth: Date | string | null
      weight: number | null
      height: number | null
      image: string | null
      hospital_id: number | null
      status: string | null
    }>
  >(
    `SELECT "id", "fullName", "email", "countryCode", "mobileNo", "gender",
            "bloodGroup", "age", "dateOfBirth", "weight", "height", "image",
            "hospital_id", "status"
       FROM "appointment_booking_app_patient"
      WHERE "id" = $1::integer
      LIMIT 1`,
    patientId
  )
  const r = rows[0]
  if (!r) return null

  const dobStr = r.dateOfBirth
    ? r.dateOfBirth instanceof Date
      ? r.dateOfBirth.toISOString().slice(0, 10)
      : String(r.dateOfBirth).slice(0, 10)
    : null

  return {
    id: r.id,
    fullName: r.fullName,
    email: r.email,
    countryCode: r.countryCode,
    mobileNo: r.mobileNo,
    gender: r.gender,
    age: r.age,
    dateOfBirth: dobStr,
    bloodGroup: r.bloodGroup,
    weight: r.weight,
    height: r.height,
    image: r.image,
    profile_image: r.image,
    hospital_id: r.hospital_id,
  }
}

export async function verifyAndConsumeContactOtp(
  patientId: number,
  otp: string
): Promise<boolean> {
  const cleanOtp = otp.replace(/\s/g, '')
  if (!/^\d{6}$/.test(cleanOtp)) return false
  const otpHash = crypto.createHash('sha256').update(cleanOtp).digest('hex')
  const now = new Date()
  const row = await prisma.appointment_booking_app_patient_reset_token.findFirst({
    where: {
      patientId,
      tokenHash: otpHash,
      usedAt: null,
      expiresAt: { gt: now },
    },
    select: { id: true },
  })
  if (!row) return false
  await prisma.appointment_booking_app_patient_reset_token.update({
    where: { id: row.id },
    data: { usedAt: now },
  })
  return true
}
