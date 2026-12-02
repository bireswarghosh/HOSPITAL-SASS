import { NextResponse, type NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { normalisePhone } from '@/lib/whatsapp-settings'

export const dynamic = 'force-dynamic'

/**
 * GET /api/campaigns/doctor-contacts
 *
 * The doctor audience picker for the doctor broadcast. Reads the tenant's
 * `doctormaster` rows with at least one usable phone number, and returns the
 * practice-type buckets the screen filters by plus a `counts` block for the
 * chips.
 */
export async function GET(request: NextRequest) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const doctorType = (searchParams.get('doctorType') ?? 'all').trim().toLowerCase()
  const status = (searchParams.get('status') ?? 'all').trim().toLowerCase()
  const specialityId = searchParams.get('speciality_id')?.trim()
  const search = searchParams.get('search')?.trim()

  const and: Prisma.doctormasterWhereInput[] = [
    { hospital_id: tenant.hospitalId, Phone: { not: null } },
  ]

  switch (doctorType) {
    case 'opd':
      and.push({ OPDYN: 'Y' })
      break
    case 'ipd':
      and.push({ IndoorYN: 'Y' })
      break
    case 'diagnostic':
      and.push({ DiagnosticYN: 'Y' })
      break
    case 'telemedicine':
      and.push({ TelemedicineYN: 'Y' })
      break
    case 'rmo':
      and.push({ RMO: 'Y' })
      break
    case 'camping':
      and.push({ Commission: 'Y' })
      break
    case 'active':
      and.push({ Status: 'on' })
      break
    default:
      break
  }

  if (status !== 'all') and.push({ Status: status === 'on' ? 'on' : 'off' })
  if (specialityId && specialityId !== 'all') and.push({ SpecialityId: Number(specialityId) })
  if (search) {
    and.push({
      OR: [
        { Doctor: { contains: search, mode: 'insensitive' } },
        { Phone: { contains: search, mode: 'insensitive' } },
        { Email: { contains: search, mode: 'insensitive' } },
      ],
    })
  }

  const doctors = await prisma.doctormaster.findMany({
    where: { AND: and },
    orderBy: { Doctor: 'asc' },
    take: 5000,
    select: {
      DoctorId: true,
      Doctor: true,
      Phone: true,
      Email: true,
      Qualification: true,
      Qualification2: true,
      Qualification3: true,
      Qualification4: true,
      SpecialityId: true,
      Status: true,
      OPDYN: true,
      IndoorYN: true,
      DiagnosticYN: true,
      TelemedicineYN: true,
      RMO: true,
      Commission: true,
    },
  })

  const specialityIds = [...new Set(doctors.map((d) => d.SpecialityId).filter((id): id is number => id !== null))]
  const specialities = await prisma.speciality.findMany({
    where: { SpecialityId: { in: specialityIds } },
    select: { SpecialityId: true, Speciality: true },
  })
  const specialityMap = new Map(specialities.map((s) => [s.SpecialityId, s.Speciality]))

  const results = doctors
    .map((doc) => {
      const phone = normalisePhone(doc.Phone)
      if (phone.length < 10) return null

      const practiceTypes: string[] = []
      if (doc.OPDYN === 'Y') practiceTypes.push('OPD')
      if (doc.IndoorYN === 'Y') practiceTypes.push('IPD')
      if (doc.DiagnosticYN === 'Y') practiceTypes.push('Diagnostic')
      if (doc.TelemedicineYN === 'Y') practiceTypes.push('Telemedicine')
      if (doc.RMO === 'Y') practiceTypes.push('RMO')
      if (doc.Commission === 'Y') practiceTypes.push('Camping')

      const qualifications = [doc.Qualification, doc.Qualification2, doc.Qualification3, doc.Qualification4]
        .filter(Boolean)
        .join(', ')

      return {
        id: `doc_${doc.DoctorId}`,
        doctor_id: String(doc.DoctorId),
        name: `Dr. ${doc.Doctor ?? ''}`.trim(),
        phone,
        email: doc.Email ?? '',
        qualification: qualifications || 'N/A',
        speciality: specialityMap.get(doc.SpecialityId ?? 0) || 'General Medicine',
        speciality_id: doc.SpecialityId,
        status: doc.Status === 'on' ? 'Active' : 'Inactive',
        category: practiceTypes.length > 0 ? practiceTypes.join(', ') : 'Consultant',
        source_type: 'Doctor Master',
        practice_types: practiceTypes,
      }
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)

  const counts = {
    all: results.length,
    active: results.filter((d) => d.status === 'Active').length,
    opd: results.filter((d) => d.practice_types.includes('OPD')).length,
    ipd: results.filter((d) => d.practice_types.includes('IPD')).length,
    diagnostic: results.filter((d) => d.practice_types.includes('Diagnostic')).length,
    telemedicine: results.filter((d) => d.practice_types.includes('Telemedicine')).length,
    rmo: results.filter((d) => d.practice_types.includes('RMO')).length,
    camping: results.filter((d) => d.practice_types.includes('Camping')).length,
    test_numbers: 2,
  }

  return NextResponse.json({ success: true, data: results, counts })
}
