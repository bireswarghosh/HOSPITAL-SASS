import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

const PATIENT_FIELDS = [
  'PatientName', 'PhoneNo', 'Add1', 'Add2', 'Add3', 'Age', 'AgeType', 'Sex', 'MStatus',
  'AreaId', 'ReligionId', 'SpecialityId', 'DoctorId', 'RegCh', 'AdvAmt', 'Discount', 'TotAmount',
  'EMailId', 'PPr', 'CareOf', 'GurdianName', 'AgeD', 'AgeTypeD', 'AgeN', 'AgeTypeN', 'Dob',
  'Weight', 'Height', 'BloodGroup', 'bpmin', 'bpmax',
]

const VISIT_FIELDS = [
  'PVisitDate', 'Rate', 'VisitTypeId', 'Discount', 'TotAmount', 'AdvAmt', 'ServiceCh',
  'CancelYN', 'SpecialityId', 'DoctorId', 'vTime', 'BTime', 'BDate', 'BookingYN', 'OPD', 'RegCh', 'NewRegYN',
  'Asst1YN', 'Asst1', 'Asst2YN', 'Asst2', 'Asst3YN', 'Asst3', 'SrvChDisc', 'QNo', 'Quota', 'Remarks',
  'CancelDt', 'Narration', 'Referalid', 'VNo', 'CheckIn', 'CheckInDt', 'CheckInTime', 'Engage',
  'EngageDt', 'EngageTime', 'CheckOut', 'CheckOutDt', 'CheckOutTime', 'Weight', 'Temperatare',
  'BpMin', 'BpMax', 'Others', 'Hight', 'PaymentType', 'BANK', 'Cheque', 'REG', 'RecAmt', 'DueAmt',
  'FinalRecAmt', 'CompanyId', 'm_CompanyId', 'ReferralId', 'CashLess', 'CashLessId', 'Admissionno',
  'type', 'discp', 'admissionid', 'Clearing', 'cashno', 'clrpayment', 'paymentMethods',
]

function pick<T extends Record<string, unknown>>(obj: T, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null) out[k] = obj[k]
  }
  return out
}

function toDate(value: unknown): Date | null {
  if (!value) return null
  try {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return new Date(`${value}T00:00:00`)
    }
    const d = new Date(value as string | number)
    return Number.isNaN(d.getTime()) ? null : d
  } catch {
    return null
  }
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await params
  const pVisitId = parseInt(id, 10)
  if (Number.isNaN(pVisitId)) {
    return NextResponse.json({ success: false, message: 'Invalid visit id' }, { status: 400 })
  }

  const visit = await prisma.patientvisit.findFirst({
    where: { PVisitId: pVisitId, hospital_id: tenant.hospitalId },
  })
  if (!visit) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })

  const patient = visit.RegistrationId
    ? await prisma.patientregistration.findFirst({
        where: { RegistrationId: visit.RegistrationId, hospital_id: tenant.hospitalId },
      })
    : null

  const doctor = visit.DoctorId
    ? await prisma.doctormaster.findFirst({ where: { DoctorId: visit.DoctorId }, select: { DoctorId: true, Doctor: true } })
    : null
  const dept = visit.SpecialityId
    ? await prisma.speciality.findFirst({ where: { SpecialityId: visit.SpecialityId }, select: { SpecialityId: true, Speciality: true } })
    : null
  const visitType = visit.VisitTypeId
    ? await prisma.visittype.findFirst({ where: { VisitTypeId: visit.VisitTypeId }, select: { VisitTypeId: true, VisitType: true } })
    : null

  return NextResponse.json({
    success: true,
    data: {
      ...visit,
      patient,
      PatientName: patient?.PatientName ?? null,
      PatientPhoneNo: patient?.PhoneNo ?? null,
      DoctorName: doctor?.Doctor ?? null,
      SpecialityName: dept?.Speciality ?? null,
      VisitTypeName: visitType?.VisitType ?? null,
    },
  })
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await params
  const pVisitId = parseInt(id, 10)
  if (Number.isNaN(pVisitId)) {
    return NextResponse.json({ success: false, message: 'Invalid visit id' }, { status: 400 })
  }

  const existing = await prisma.patientvisit.findFirst({
    where: { PVisitId: pVisitId, hospital_id: tenant.hospitalId },
  })
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  // Update linked patient when patient fields are provided
  if (existing.RegistrationId) {
    const patFields = pick(body, PATIENT_FIELDS)
    if (Object.keys(patFields).length > 0) {
      const dob = toDate(body.Dob)
      if (dob) patFields.Dob = dob
      else delete patFields.Dob
      await prisma.patientregistration.update({
        where: { RegistrationId: existing.RegistrationId },
        data: patFields as never,
      })
    }
  }

  const visitFields = pick(body, VISIT_FIELDS)
  const pVisitDate = toDate(visitFields.PVisitDate)
  if (pVisitDate) visitFields.PVisitDate = pVisitDate
  if (Object.prototype.hasOwnProperty.call(visitFields, 'BDate')) visitFields.BDate = toDate(visitFields.BDate) ?? null
  if (Object.prototype.hasOwnProperty.call(visitFields, 'CancelDt')) visitFields.CancelDt = toDate(visitFields.CancelDt) ?? null
  if (typeof visitFields.paymentMethods === 'object' && visitFields.paymentMethods !== null) {
    visitFields.paymentMethods = JSON.stringify(visitFields.paymentMethods)
  }
  if (typeof visitFields.paymentMethods === 'string' && visitFields.paymentMethods.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(visitFields.paymentMethods) as Array<{ type?: unknown }>
      const firstType = Number(parsed[0]?.type)
      if (Number.isInteger(firstType) && firstType >= 0) {
        visitFields.PaymentType = firstType
      }
    } catch {
      // ignore invalid JSON
    }
  }

  // Do not allow changing identity/tenant fields via update
  delete visitFields.PVisitId

  const updated = await prisma.patientvisit.update({
    where: { PVisitId: pVisitId },
    data: visitFields as never,
  })

  return NextResponse.json({ success: true, data: updated, message: 'Visit updated successfully' })
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await params
  const pVisitId = parseInt(id, 10)
  if (Number.isNaN(pVisitId)) {
    return NextResponse.json({ success: false, message: 'Invalid visit id' }, { status: 400 })
  }

  const existing = await prisma.patientvisit.findFirst({
    where: { PVisitId: pVisitId, hospital_id: tenant.hospitalId },
  })
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })

  await prisma.patientvisit.delete({ where: { PVisitId: pVisitId } })

  return NextResponse.json({ success: true, message: 'Visit deleted successfully' })
}