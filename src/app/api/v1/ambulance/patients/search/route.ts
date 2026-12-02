import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

type Row = {
  id: string
  name: string
  phone: string
  source: 'app' | 'opd' | 'ipd' | 'diagnostic'
  sourceLabel: string
  uhid: string | null
  patientId: number | null
}

/**
 * Unified patient search for the ambulance dispatch picker.
 *
 * The legacy popup only searched the Booking App patient table; this searches
 * every patient registry the hospital uses — app accounts, OPD registrations,
 * IPD admissions and diagnostic bookings — and normalises them to one list.
 * Only app-account rows carry `patientId` (the FK the pickup table accepts);
 * OPD/IPD/diagnostic hits still auto-fill name/phone.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  const q = (request.nextUrl.searchParams.get('q') ?? '').trim()
  const limit = Math.min(20, Math.max(1, Number(request.nextUrl.searchParams.get('limit')) || 8))

  const hospitalId = tenant?.hospitalId

  try {
    const [app, opd, ipd, diagnostic] = await Promise.all([
      prisma.appointment_booking_app_patient.findMany({
        where: q
          ? {
              OR: [
                { fullName: { contains: q, mode: 'insensitive' } },
                { mobileNo: { contains: q } },
                { email: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {},
        select: { id: true, fullName: true, mobileNo: true },
        orderBy: { id: 'desc' },
        take: limit,
      }),
      prisma.patientregistration.findMany({
        where: {
          ...(hospitalId ? { hospital_id: hospitalId } : {}),
          ...(q
            ? {
                OR: [
                  { PatientName: { contains: q, mode: 'insensitive' as const } },
                  { PhoneNo: { contains: q } },
                  { RegistrationNo: { contains: q } },
                ],
              }
            : {}),
        },
        select: {
          RegistrationId: true,
          RegistrationNo: true,
          PatientName: true,
          PhoneNo: true,
        },
        orderBy: { RegistrationDate: 'desc' },
        take: limit,
      }),
      prisma.admition.findMany({
        where: {
          ...(hospitalId ? { hospital_id: hospitalId } : {}),
          ...(q
            ? {
                OR: [
                  { PatientName: { contains: q, mode: 'insensitive' as const } },
                  { PhoneNo: { contains: q } },
                  { AdmitionNo: { contains: q } },
                ],
              }
            : {}),
        },
        select: {
          AdmitionId: true,
          AdmitionNo: true,
          PatientName: true,
          PhoneNo: true,
        },
        orderBy: { AdmitionDate: 'desc' },
        take: limit,
      }),
      prisma.diagnostic_bookings.findMany({
        where: {
          ...(hospitalId ? { hospital_id: hospitalId } : {}),
          ...(q
            ? {
                OR: [
                  { name: { contains: q, mode: 'insensitive' as const } },
                  { phone: { contains: q } },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          name: true,
          phone: true,
          patient_id: true,
        },
        orderBy: { id: 'desc' },
        take: limit,
      }),
    ])

    const rows: Row[] = [
      ...app.map((p) => ({
        id: `app-${p.id}`,
        name: p.fullName,
        phone: p.mobileNo,
        source: 'app' as const,
        sourceLabel: 'Booking App',
        uhid: String(p.id),
        patientId: p.id,
      })),
      ...opd.map((p) => ({
        id: `opd-${p.RegistrationId}`,
        name: p.PatientName ?? 'OPD Patient',
        phone: p.PhoneNo ?? '',
        source: 'opd' as const,
        sourceLabel: 'OPD',
        uhid: p.RegistrationNo ?? p.RegistrationId,
        patientId: null,
      })),
      ...ipd.map((p) => ({
        id: `ipd-${p.AdmitionId}`,
        name: p.PatientName ?? 'IPD Patient',
        phone: p.PhoneNo ?? '',
        source: 'ipd' as const,
        sourceLabel: 'IPD',
        uhid: p.AdmitionNo ?? p.AdmitionId,
        patientId: null,
      })),
      ...diagnostic.map((p) => ({
        id: `diag-${p.id}`,
        name: p.name,
        phone: p.phone,
        source: 'diagnostic' as const,
        sourceLabel: 'Diagnostic',
        uhid: `PAT-${p.patient_id}`,
        patientId: null,
      })),
    ]

    // De-duplicate identical name+phone combinations across sources.
    const seen = new Set<string>()
    const patients = rows.filter((r) => {
      const key = `${r.name.trim().toLowerCase()}|${r.phone.replace(/\D/g, '').slice(-10)}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    return NextResponse.json({ success: true, patients })
  } catch (err) {
    console.error('Unified ambulance patient search error:', err)
    return NextResponse.json(
      { success: false, message: 'Failed to search patients' },
      { status: 500 }
    )
  }
}
