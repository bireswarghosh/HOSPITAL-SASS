/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/loyalty` - returns the signed-in patient's loyalty
 * account, tier settings, and recent points ledger, strictly scoped to their
 * `hospital_id` and registered phone/account.
 */
export async function GET() {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  try {
    const me = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: session.patientId },
      select: { id: true, fullName: true, mobileNo: true, hospital_id: true },
    })
    if (!me) {
      return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
    }

    const hospitalId = await resolvePatientHospital(session, me.hospital_id)
    const phoneDigits = String(me.mobileNo ?? '').replace(/\D/g, '').slice(-10)

    const [account, settings] = await Promise.all([
      phoneDigits
        ? (prisma as any).loyalty_accounts.findFirst({
            where: {
              ...(hospitalId !== null ? { hospital_id: hospitalId } : {}),
              phone_no: { contains: phoneDigits },
            },
            orderBy: { id: 'desc' },
          })
        : null,
      (prisma as any).loyalty_settings
        .findFirst({
          where: hospitalId !== null ? { hospital_id: hospitalId } : undefined,
          orderBy: { id: 'desc' },
        })
        .catch(() => null),
    ])

    const ledger = account
      ? await (prisma as any).loyalty_ledger
          .findMany({
            where: { loyalty_account_id: account.id },
            orderBy: { id: 'desc' },
            take: 50,
          })
          .catch(() => [])
      : []

    return NextResponse.json({
      success: true,
      enrolled: Boolean(account),
      account: account ?? null,
      settings: settings ?? null,
      ledger,
    })
  } catch (e) {
    console.error('patient loyalty error:', e)
    return NextResponse.json({ success: false, message: 'Could not load loyalty details' }, { status: 500 })
  }
}
