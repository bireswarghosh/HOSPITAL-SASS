import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { parseDoctorPhoto } from '@/lib/doctor-photo'

/** Every column the `/doctor` form owns, minus `Photo` (served as bytes). */
const DOCTOR_SELECT = {
  DoctorId: true,
  Doctor: true,
  Add1: true,
  Add2: true,
  Add3: true,
  Phone: true,
  Fax: true,
  Identification: true,
  Qualification: true,
  Qualification2: true,
  Qualification3: true,
  Qualification4: true,
  RegistrationNo: true,
  IndoorRate: true,
  ICURate: true,
  CABRate: true,
  SUITRate: true,
  OnlineTeleRate: true,
  OfflineTeleRate: true,
  FixedDiscount: true,
  SpecialityId: true,
  MExecutiveId: true,
  areacode: true,
  CreateDate: true,
  Status: true,
  OPDYN: true,
  DiagnosticYN: true,
  TelemedicineYN: true,
  IndoorYN: true,
  RMO: true,
  Commission: true,
  Email: true,
  Photo: true,
} as const

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { id } = await params
  const doctorId = parseInt(id, 10)
  if (Number.isNaN(doctorId)) {
    return NextResponse.json({ success: false, message: 'Invalid doctor id' }, { status: 400 })
  }

  const data = await prisma.doctormaster.findFirst({
    where: { DoctorId: doctorId, hospital_id: tenant.hospitalId },
    select: DOCTOR_SELECT,
  })

  if (!data) {
    return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
  }

  // The blob is never inlined in JSON — legacy stripped it and handed the
  // client a URL, and the modal's preview loads it from `/photo`.
  const { Photo, ...rest } = data
  const passwordRow = await prisma.$queryRawUnsafe<Array<{ hasPassword: boolean }>>(
    `SELECT ("Password" IS NOT NULL AND "Password" <> '') AS "hasPassword"
     FROM doctormaster WHERE "DoctorId" = $1 LIMIT 1`,
    doctorId
  )

  return NextResponse.json({
    success: true,
    data: {
      ...rest,
      hasPassword: Boolean(passwordRow[0]?.hasPassword),
      hasPhoto: Boolean(Photo && Photo.length > 0),
      photoUrl: `/api/doctors/${doctorId}/photo`,
    },
  })
}

/** Legacy trimmed every value to SQL `NULL` when it arrived as an empty string. */
function blankToNull(value: unknown): string | null {
  const text = value === null || value === undefined ? '' : String(value)
  return text === '' ? null : text
}

function toNumber(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function toFlag(value: unknown): string {
  return value === 'Y' || value === 'y' || value === true ? 'Y' : 'N'
}

/**
 * Port of legacy `PUT /doctormaster/:id` (multipart via multer), as used by
 * the `/active-doctors` edit drawer and the `/doctor` modal.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy built `SET` clauses from *every* key in the request body, so a
 *   crafted payload could write any `doctormaster` column (including `Photo`
 *   and the primary key's neighbours). The editable set is now an explicit
 *   allowlist — exactly the fields the drawer owns.
 * 2. Legacy's update was not tenant-scoped (single-tenant install); this one is,
 *   so a doctor id from another hospital reports 404 instead of being written.
 * 3. `Password` is only written when non-empty, mirroring the page's
 *   `if (!payload.Password) delete payload.Password`.
 * 4. `photoBase64` replaces multer's uploaded file. A bare `false` clears the
 *   stored photo, matching the modal's "Remove Photo" button; omitting the key
 *   leaves the existing photo alone.
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { id } = await params
  const doctorId = parseInt(id, 10)
  if (Number.isNaN(doctorId)) {
    return NextResponse.json({ success: false, message: 'Invalid doctor id' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid request body' }, { status: 400 })
  }

  const data: Record<string, unknown> = {}
  if (body.Doctor !== undefined) data.Doctor = blankToNull(body.Doctor)
  if (body.Qualification !== undefined) data.Qualification = blankToNull(body.Qualification)
  if (body.Qualification2 !== undefined) data.Qualification2 = blankToNull(body.Qualification2)
  if (body.Qualification3 !== undefined) data.Qualification3 = blankToNull(body.Qualification3)
  if (body.Qualification4 !== undefined) data.Qualification4 = blankToNull(body.Qualification4)
  if (body.Phone !== undefined) data.Phone = blankToNull(body.Phone)
  if (body.Fax !== undefined) data.Fax = blankToNull(body.Fax)
  if (body.Identification !== undefined) data.Identification = blankToNull(body.Identification)
  if (body.RegistrationNo !== undefined) data.RegistrationNo = blankToNull(body.RegistrationNo)
  if (body.Add1 !== undefined) data.Add1 = blankToNull(body.Add1)
  if (body.Add2 !== undefined) data.Add2 = blankToNull(body.Add2)
  if (body.Add3 !== undefined) data.Add3 = blankToNull(body.Add3)
  if (body.Email !== undefined) {
    const email = blankToNull(body.Email)?.trim().toLowerCase() ?? null
    if (email) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        return NextResponse.json({ success: false, message: 'Enter a valid doctor email' }, { status: 400 })
      }
      const duplicate = await prisma.$queryRawUnsafe<Array<{ DoctorId: number }>>(
        `SELECT "DoctorId" FROM doctormaster
         WHERE hospital_id = $1 AND lower("Email") = $2 AND "DoctorId" <> $3 LIMIT 1`,
        tenant.hospitalId,
        email,
        doctorId
      )
      if (duplicate.length > 0) {
        return NextResponse.json(
          { success: false, message: 'Another doctor at this hospital already uses this email' },
          { status: 409 }
        )
      }
    }
    data.Email = email
  }
  if (body.Password !== undefined && String(body.Password) !== '') {
    if (String(body.Password).trim().length < 6) {
      return NextResponse.json(
        { success: false, message: 'Password must be at least 6 characters' },
        { status: 400 }
      )
    }
    data.Password = await bcrypt.hash(String(body.Password), 10)
  }
  if (body.SpecialityId !== undefined) {
    const specialityId = body.SpecialityId === null || body.SpecialityId === '' ? null : Number(body.SpecialityId)
    data.SpecialityId = Number.isInteger(specialityId) ? specialityId : null
  }
  if (body.MExecutiveId !== undefined) data.MExecutiveId = toNumber(body.MExecutiveId, 0)
  if (body.areacode !== undefined) data.areacode = toNumber(body.areacode, 0)
  for (const key of [
    'IndoorRate',
    'ICURate',
    'CABRate',
    'SUITRate',
    'OnlineTeleRate',
    'OfflineTeleRate',
    'FixedDiscount',
  ]) {
    if (body[key] !== undefined) data[key] = toNumber(body[key], 0)
  }
  if (body.Commission !== undefined) data.Commission = toFlag(body.Commission)
  if (body.IndoorYN !== undefined) data.IndoorYN = toFlag(body.IndoorYN)
  if (body.RMO !== undefined) data.RMO = toFlag(body.RMO)
  if (body.OPDYN !== undefined) data.OPDYN = toFlag(body.OPDYN)
  if (body.DiagnosticYN !== undefined) data.DiagnosticYN = toFlag(body.DiagnosticYN)
  if (body.TelemedicineYN !== undefined) data.TelemedicineYN = toFlag(body.TelemedicineYN)

  if ('photoBase64' in body) {
    if (body.photoBase64 === false) {
      data.Photo = null
    } else {
      const photo = parseDoctorPhoto(body.photoBase64)
      if (photo === 'invalid') {
        return NextResponse.json(
          { success: false, message: 'Photo must be an image of at most 1 MB' },
          { status: 400 }
        )
      }
      if (photo) data.Photo = photo
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ success: false, message: 'No fields to update' }, { status: 400 })
  }

  const existing = await prisma.doctormaster.findFirst({
    where: { DoctorId: doctorId, hospital_id: tenant.hospitalId },
    select: { DoctorId: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
  }

  await prisma.doctormaster.update({ where: { DoctorId: doctorId }, data: data as never })

  const updated = await prisma.doctormaster.findFirst({
    where: { DoctorId: doctorId, hospital_id: tenant.hospitalId },
    select: DOCTOR_SELECT,
  })
  const { Photo, ...rest } = updated ?? ({} as Record<string, never>)

  return NextResponse.json({
    success: true,
    message: 'Doctor updated successfully',
    data: {
      ...rest,
      hasPhoto: Boolean(Photo && Photo.length > 0),
      photoUrl: `/api/doctors/${doctorId}/photo`,
    },
  })
}

/**
 * Port of legacy `DELETE /doctormaster/:id`.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy issued a bare `DELETE FROM doctormaster`, which trips the
 *    `vrate_vrate_ibfk_1` foreign key (`ON DELETE RESTRICT`) as soon as the
 *    doctor has any visit-type rate — 211 of the 9,098 doctors currently do.
 *    Legacy answered 500 for those. The dependent `vrate` and `doctorvisitdt`
 *    rows are removed first, in one transaction, so the delete actually
 *    succeeds. `appointment_booking_app_appointments` is
 *    `ON DELETE CASCADE` in the schema and needs no help.
 * 2. Legacy was not tenant-scoped (single-tenant install); this one is.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { id } = await params
  const doctorId = parseInt(id, 10)
  if (Number.isNaN(doctorId)) {
    return NextResponse.json({ success: false, message: 'Invalid doctor id' }, { status: 400 })
  }

  const existing = await prisma.doctormaster.findFirst({
    where: { DoctorId: doctorId, hospital_id: tenant.hospitalId },
    select: { DoctorId: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Doctor not found' }, { status: 404 })
  }

  await prisma.$transaction([
    prisma.vrate.deleteMany({ where: { DoctorId: doctorId } }),
    prisma.$executeRaw`DELETE FROM doctorvisitdt WHERE "DoctorId" = ${doctorId}`,
    prisma.doctormaster.delete({ where: { DoctorId: doctorId } }),
  ])

  return NextResponse.json({ success: true, message: 'Doctor deleted successfully' })
}
