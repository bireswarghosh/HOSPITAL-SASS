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
  'Slno', 'PVisitDate', 'Rate', 'VisitTypeId', 'Discount', 'TotAmount', 'AdvAmt', 'ServiceCh',
  'CancelYN', 'SpecialityId', 'DoctorId', 'vTime', 'BTime', 'BDate', 'BookingYN', 'OPD', 'RegCh', 'NewRegYN',
  'Asst1YN', 'Asst1', 'Asst2YN', 'Asst2', 'Asst3YN', 'Asst3', 'SrvChDisc', 'QNo', 'Quota', 'Remarks',
  'CancelDt', 'Narration', 'Referalid', 'VNo', 'CheckIn', 'CheckInDt', 'CheckInTime', 'Engage',
  'EngageDt', 'EngageTime', 'CheckOut', 'CheckOutDt', 'CheckOutTime', 'Weight', 'Temperatare',
  'BpMin', 'BpMax', 'Others', 'Hight', 'PaymentType', 'BANK', 'Cheque', 'REG', 'RecAmt', 'DueAmt',
  'FinalRecAmt', 'CompanyId', 'm_CompanyId', 'ReferralId', 'CashLess', 'CashLessId', 'Admissionno',
  'type', 'discp', 'admissionid', 'Clearing', 'cashno', 'clrpayment', 'paymentMethods',
]

function getSessionYear(d: Date = new Date()): string {
  const yy = String(d.getFullYear()).slice(-2)
  const nextYy = String(d.getFullYear() + 1).slice(-2)
  return `${yy}-${nextYy}`
}

function toISTTimeString(d: Date = new Date()): string {
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })
}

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

const INT_FIELDS = new Set([
  'PaymentType', 'CompanyId', 'm_CompanyId', 'CashLessId', 'ReferralId', 'Referalid',
  'QNo', 'Quota', 'SpecialityId', 'DoctorId', 'VisitTypeId', 'AreaId', 'ReligionId', 'Engage',
])

const FLOAT_FIELDS = new Set([
  'Rate', 'RegCh', 'Discount', 'TotAmount', 'AdvAmt', 'ServiceCh', 'SrvChDisc',
  'RecAmt', 'DueAmt', 'FinalRecAmt', 'Age', 'AgeD', 'AgeN', 'Weight', 'Height',
  'bpmin', 'bpmax', 'BpMin', 'BpMax', 'Temperatare',
])

function coerceNumeric(obj: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  for (const k of keys) {
    const v = obj[k]
    if (v === null || v === undefined) continue
    if (typeof v === 'string') {
      const s = v.trim()
      if (INT_FIELDS.has(k)) obj[k] = s === '' ? null : (Number(s) || 0)
      else if (FLOAT_FIELDS.has(k)) obj[k] = s === '' ? null : Number(s)
    }
  }
  return obj
}

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10) || 20))
  const search = searchParams.get('search')
  const patientName = searchParams.get('patientName')
  const phone = searchParams.get('phone')
  const doctorId = searchParams.get('doctorId')
  const fromDate = searchParams.get('fromDate')
  const toDate = searchParams.get('toDate')
  const registrationId = searchParams.get('registrationId')

  // Resolve matching patient RegistrationIds first (patient is the search surface)
  let regIdFilter: string[] | null = null
  if (search || patientName || phone || registrationId) {
    const patWhere: Record<string, unknown> = { hospital_id: tenant.hospitalId }
    const orClause: Record<string, unknown>[] = []
    if (search) {
      orClause.push({ PatientName: { contains: search, mode: 'insensitive' } })
      orClause.push({ PhoneNo: { contains: search } })
      orClause.push({ RegistrationNo: { contains: search, mode: 'insensitive' } })
      orClause.push({ RegistrationId: { contains: search, mode: 'insensitive' } })
    }
    if (patientName) orClause.push({ PatientName: { contains: patientName, mode: 'insensitive' } })
    if (phone) orClause.push({ PhoneNo: { contains: phone } })
    if (registrationId) orClause.push({ RegistrationId: { contains: registrationId, mode: 'insensitive' } })
    if (orClause.length > 0) (patWhere as Record<string, unknown>).OR = orClause

    const matches = await prisma.patientregistration.findMany({
      where: patWhere,
      select: { RegistrationId: true },
      orderBy: { RegistrationDate: 'desc' },
      take: 200,
    })
    regIdFilter = matches.map((m) => m.RegistrationId)
    if (regIdFilter.length === 0) {
      return NextResponse.json({ success: true, data: [], pagination: { page, limit, total: 0, totalPages: 0 } })
    }
  }

  const where: Record<string, unknown> = { hospital_id: tenant.hospitalId }
  if (regIdFilter) (where as Record<string, unknown>).RegistrationId = { in: regIdFilter }
  if (doctorId) (where as Record<string, unknown>).DoctorId = parseInt(doctorId, 10)
  if (fromDate || toDate) {
    const dateClause: Record<string, Date> = {}
    if (fromDate) dateClause.gte = new Date(`${fromDate}T00:00:00`)
    if (toDate) dateClause.lte = new Date(`${toDate}T23:59:59`)
    ;(where as Record<string, unknown>).PVisitDate = dateClause
  }

  const skip = (page - 1) * limit
  const [rows, total] = await Promise.all([
    prisma.patientvisit.findMany({ where, orderBy: { PVisitDate: 'desc' }, skip, take: limit }),
    prisma.patientvisit.count({ where }),
  ])

  const regIds = [...new Set(rows.map((r) => r.RegistrationId).filter((id): id is string => Boolean(id)))]
  const docIds = [...new Set(rows.map((r) => r.DoctorId).filter((id): id is number => Boolean(id)))]
  const deptIds = [...new Set(rows.map((r) => r.SpecialityId).filter((id): id is number => Boolean(id)))]
  const vtIds = [...new Set(rows.map((r) => r.VisitTypeId).filter((id): id is number => Boolean(id)))]

  const [patients, doctors, depts, visitTypes] = await Promise.all([
    regIds.length ? prisma.patientregistration.findMany({
      where: { RegistrationId: { in: regIds }, hospital_id: tenant.hospitalId },
    }) : Promise.resolve([]),
    docIds.length ? prisma.doctormaster.findMany({
      where: { DoctorId: { in: docIds } },
      select: { DoctorId: true, Doctor: true },
    }) : Promise.resolve([]),
    deptIds.length ? prisma.speciality.findMany({
      where: { SpecialityId: { in: deptIds } },
      select: { SpecialityId: true, Speciality: true },
    }) : Promise.resolve([]),
    vtIds.length ? prisma.visittype.findMany({
      where: { VisitTypeId: { in: vtIds } },
      select: { VisitTypeId: true, VisitType: true },
    }) : Promise.resolve([]),
  ])

  const patMap = new Map(patients.map((p) => [p.RegistrationId, p]))
  const docMap = new Map(doctors.map((d) => [d.DoctorId, d.Doctor]))
  const deptMap = new Map(depts.map((d) => [d.SpecialityId, d.Speciality]))
  const vtMap = new Map(visitTypes.map((v) => [v.VisitTypeId, v.VisitType]))

  const data = rows.map((r) => {
    const p = r.RegistrationId ? patMap.get(r.RegistrationId) : undefined
    return {
      ...r,
      PatientName: p?.PatientName ?? null,
      PatientPhoneNo: p?.PhoneNo ?? null,
      PatientSex: p?.Sex ?? null,
      PatientAge: p?.Age ?? null,
      PatientRegNo: p?.RegistrationNo ?? null,
      DoctorName: r.DoctorId ? (docMap.get(r.DoctorId) ?? null) : null,
      SpecialityName: r.SpecialityId ? (deptMap.get(r.SpecialityId) ?? null) : null,
      VisitTypeName: r.VisitTypeId ? (vtMap.get(r.VisitTypeId) ?? null) : null,
    }
  })

  return NextResponse.json({
    success: true,
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  })
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const now = new Date()
  const sessionYr = getSessionYear(now)
  const pVisitDate = toDate(body.PVisitDate) ?? now

  coerceNumeric(body, [...PATIENT_FIELDS, ...VISIT_FIELDS])

  const patientFields = pick(body, PATIENT_FIELDS)
  let registrationId = typeof body.RegistrationId === 'string' ? (body.RegistrationId as string).trim() : ''
  let registrationNo: string | null = null
  let newReg = false

  // Reuse existing patient registration if it belongs to this tenant, otherwise create one
  if (registrationId) {
    const existing = await prisma.patientregistration.findFirst({
      where: { RegistrationId: registrationId, hospital_id: tenant.hospitalId },
      select: { RegistrationId: true, RegistrationNo: true },
    })
    if (existing) {
      registrationNo = existing.RegistrationNo
    } else {
      registrationId = ''
    }
  }

  if (!registrationId) {
    const last = await prisma.patientregistration.findFirst({
      where: { RegistrationId: { endsWith: `/${sessionYr}` } },
      orderBy: { RegistrationId: 'desc' },
      select: { RegistrationId: true },
    })
    let nextNum = 1
    if (last?.RegistrationId) {
      const prefix = last.RegistrationId.split('/')[0]
      const parsed = parseInt(prefix, 10)
      if (!Number.isNaN(parsed)) nextNum = parsed + 1
    }
    registrationId = `${String(nextNum).padStart(6, '0')}/${sessionYr}`
    registrationNo = `S-${registrationId}`
    newReg = true

    const createPat: Record<string, unknown> = {
      ...patientFields,
      RegistrationId: registrationId,
      RegistrationNo: registrationNo,
      RegistrationDate: now,
      RegistrationTime: toISTTimeString(now),
      hospital_id: tenant.hospitalId,
    }
    if (!createPat.UserId) createPat.UserId = session.userId
    const dob = toDate(body.Dob)
    if (dob) createPat.Dob = dob
    else delete createPat.Dob
    try {
      await prisma.patientregistration.create({ data: createPat as never })
    } catch (err) {
      console.error('POST /api/patient-visits patientregistration.create error:', err)
      return NextResponse.json(
        { success: false, message: err instanceof Error ? err.message : 'Failed to create patient registration' },
        { status: 500 }
      )
    }
  }

  const visitFields = pick(body, VISIT_FIELDS)
  if (Object.prototype.hasOwnProperty.call(visitFields, 'PVisitDate')) visitFields.PVisitDate = pVisitDate
  if (Object.prototype.hasOwnProperty.call(visitFields, 'BDate')) visitFields.BDate = toDate(visitFields.BDate) ?? null
  if (Object.prototype.hasOwnProperty.call(visitFields, 'CancelDt')) visitFields.CancelDt = toDate(visitFields.CancelDt) ?? null
  if (typeof visitFields.paymentMethods === 'object' && visitFields.paymentMethods !== null) {
    visitFields.paymentMethods = JSON.stringify(visitFields.paymentMethods)
  }

  const createVisit: Record<string, unknown> = {
    ...visitFields,
    RegistrationId: registrationId,
    PVisitDate: pVisitDate,
    UserId: session.userId,
    REG: (visitFields.REG as string) ?? 'Y',
    NewRegYN: newReg ? 'Y' : 'N',
    hospital_id: tenant.hospitalId,
  }

  try {
    const visit = await prisma.patientvisit.create({ data: createVisit as never })

    return NextResponse.json({
      success: true,
      message: newReg ? 'Patient registered and visit created successfully' : 'Visit created successfully',
      data: { PVisitId: visit.PVisitId, RegistrationId: registrationId, RegistrationNo: registrationNo },
    }, { status: 201 })
  } catch (err) {
    console.error('POST /api/patient-visits patientvisit.create error:', err)
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Failed to create patient visit' },
      { status: 500 }
    )
  }
}