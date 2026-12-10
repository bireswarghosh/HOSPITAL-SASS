import { NextResponse, type NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { parseDoctorPhoto } from '@/lib/doctor-photo'

/**
 * `GET /doctormaster` (routes/OPD/doctormaster.router.js) — the list behind the
 * `/doctor` management screen.
 *
 * Legacy took `search`, `page` and `limit`, matched `search` against
 * `Doctor` OR `Qualification`, and ordered `DoctorId DESC`.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy filtered nothing else server-side, so `/doctor`'s speciality and
 *    doctor-type dropdowns only ever narrowed the *current page* of 20 rows.
 *    Both are query parameters here, which is what the dropdowns were clearly
 *    for.
 * 2. Legacy had no "show inactive" switch at all: every row came back whatever
 *    its `Status` was, and the screen's Active/Inactive button toggled it. That
 *    is `includeAll=true`. Without it the historical default is kept —
 *    `Status <> 'off'` — so the many `/api/doctors` callers that want the
 *    active roster keep working.
 * 3. Legacy returned `total` and `pagination` on every response. Those are
 *    returned here only when `page`/`limit` are supplied, so unpaginated
 *    callers see the same `{ success, data }`, in the same name order, that
 *    they always did.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const specialityId = searchParams.get('specialityId')
  const includeInactive = searchParams.get('includeInactive') === 'true'
  const includeAll = searchParams.get('includeAll') === 'true'
  const search = (searchParams.get('search') ?? '').trim()
  const type = searchParams.get('type')

  const where: Record<string, unknown> = { hospital_id: tenant.hospitalId }
  if (specialityId) (where as Record<string, unknown>).SpecialityId = parseInt(specialityId, 10)
  if (!includeAll && !includeInactive) (where as Record<string, unknown>).Status = { not: 'off' }
  if (search) {
    ;(where as Record<string, unknown>).OR = [
      { Doctor: { contains: search, mode: 'insensitive' } },
      { Qualification: { contains: search, mode: 'insensitive' } },
    ]
  }
  // The `/doctor` screen's "All Types" dropdown, promoted to a query filter.
  switch (type) {
    case 'OPD':
      ;(where as Record<string, unknown>).OPDYN = 'Y'
      break
    case 'Diagnostic':
      ;(where as Record<string, unknown>).DiagnosticYN = 'Y'
      break
    case 'Indoor':
      ;(where as Record<string, unknown>).IndoorYN = 'Y'
      break
    case 'RMO':
      ;(where as Record<string, unknown>).RMO = 'Y'
      break
    case 'Telemedicine':
      ;(where as Record<string, unknown>).TelemedicineYN = 'Y'
      break
    default:
      break
  }

  const select = {
    DoctorId: true,
    Doctor: true,
    SpecialityId: true,
    MExecutiveId: true,
    Phone: true,
    Qualification: true,
    Status: true,
    OPDYN: true,
    DiagnosticYN: true,
    TelemedicineYN: true,
    IndoorYN: true,
    RMO: true,
  } as const

  const rawPage = searchParams.get('page')
  const rawLimit = searchParams.get('limit')

  // No `page`/`limit` means "everything", which is what the unpaginated
  // callers (dropdowns, OPD/registration pickers) have always relied on. Those
  // keep the name sort they have always had; the paginated shape is the
  // `/doctor` list, where legacy ordered `DoctorId DESC`.
  if (rawPage === null && rawLimit === null) {
    const data = await prisma.doctormaster.findMany({
      where,
      select,
      orderBy: { Doctor: 'asc' },
    })
    return NextResponse.json({ success: true, data })
  }

  const limit = Math.min(200, Math.max(1, parseInt(rawLimit ?? '20', 10) || 20))
  const page = Math.max(1, parseInt(rawPage ?? '1', 10) || 1)

  const [total, data] = await Promise.all([
    prisma.doctormaster.count({ where }),
    prisma.doctormaster.findMany({
      where,
      select,
      orderBy: { DoctorId: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ])

  return NextResponse.json({
    success: true,
    data,
    total,
    pagination: { page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
  })
}

/** Legacy coerced an empty `SpecialityId` to `0`; `null` joins identically. */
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
 * Port of legacy `POST /doctormaster` (multipart via multer).
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy took `multipart/form-data` with the photo as an uploaded file. This
 *    route is JSON and takes `photoBase64` (a data URL or bare base64) so it
 *    needs no multipart parser; the 1 MB ceiling is legacy's multer limit.
 * 2. Legacy never wrote `hospital_id` — the install was single-tenant. This one
 *    always stamps the session's hospital, otherwise a new doctor would be
 *    invisible to every tenant-scoped reader, this one included.
 * 3. Legacy wrote `SpecialityId: SpecialityId || 0` for a blank select, leaving
 *    a 0 that matches no `speciality` row. `null` is stored instead, matching
 *    what `PUT /api/doctors/[id]` already does.
 * 4. Legacy let the column default apply to `Status`, so a doctor added here
 *    arrives inactive and has to be toggled with the row's Active button.
 *    Kept.
 */
export async function POST(request: Request) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid request body' }, { status: 400 })
  }

  const name = typeof body.Doctor === 'string' ? body.Doctor.trim() : ''
  if (!name) {
    return NextResponse.json({ success: false, message: 'Doctor name is required' }, { status: 400 })
  }

  const photo = parseDoctorPhoto(body.photoBase64)
  if (photo === 'invalid') {
    return NextResponse.json(
      { success: false, message: 'Photo must be an image of at most 1 MB' },
      { status: 400 }
    )
  }

  const email = blankToNull(body.Email)?.trim().toLowerCase() ?? null
  const password = typeof body.Password === 'string' ? body.Password : ''
  if (!email) {
    return NextResponse.json(
      { success: false, message: 'Doctor email is required for Doctor Portal & App login' },
      { status: 400 }
    )
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ success: false, message: 'Enter a valid doctor email' }, { status: 400 })
  }
  if (password.trim().length < 6) {
    return NextResponse.json(
      { success: false, message: 'Password must be at least 6 characters for Doctor Portal & App login' },
      { status: 400 }
    )
  }
  const duplicate = await prisma.$queryRawUnsafe<Array<{ DoctorId: number }>>(
    `SELECT "DoctorId" FROM doctormaster
     WHERE lower("Email") = $1 LIMIT 1`,
    email
  )
  if (duplicate.length > 0) {
    return NextResponse.json(
      { success: false, message: 'This email is already registered with another doctor. Email must be unique.' },
      { status: 409 }
    )
  }

  const specialityId =
    body.SpecialityId === null || body.SpecialityId === '' ? null : toNumber(body.SpecialityId, 0)
  const createDate = body.CreateDate ? new Date(String(body.CreateDate)) : new Date()
  if (Number.isNaN(createDate.getTime())) {
    return NextResponse.json({ success: false, message: 'Invalid CreateDate' }, { status: 400 })
  }

  const data = {
    hospital_id: tenant.hospitalId,
    Doctor: name,
    Add1: blankToNull(body.Add1),
    Add2: blankToNull(body.Add2),
    Add3: blankToNull(body.Add3),
    Phone: blankToNull(body.Phone),
    Fax: blankToNull(body.Fax),
    Identification: blankToNull(body.Identification),
    RegistrationNo: blankToNull(body.RegistrationNo),
    Qualification: blankToNull(body.Qualification),
    SpecialityId: specialityId,
    MExecutiveId: toNumber(body.MExecutiveId, 0),
    IndoorRate: toNumber(body.IndoorRate, 0),
    ICURate: toNumber(body.ICURate, 0),
    CABRate: toNumber(body.CABRate, 0),
    SUITRate: toNumber(body.SUITRate, 0),
    OnlineTeleRate: toNumber(body.OnlineTeleRate, 0),
    OfflineTeleRate: toNumber(body.OfflineTeleRate, 0),
    FixedDiscount: toNumber(body.FixedDiscount, 0),
    areacode: toNumber(body.areacode, 0),
    Commission: toFlag(body.Commission) === 'Y' ? 'Y' : 'N',
    OPDYN: toFlag(body.OPDYN),
    DiagnosticYN: toFlag(body.DiagnosticYN),
    IndoorYN: toFlag(body.IndoorYN),
    RMO: toFlag(body.RMO),
    TelemedicineYN: toFlag(body.TelemedicineYN),
    CreateDate: createDate,
    Status: body.Status === 'off' ? 'off' : 'on',
    Email: email,
    Password: await bcrypt.hash(password, 10),
  } as Record<string, unknown>
  if (photo) data.Photo = photo

  const created = await prisma.doctormaster.create({ data: data as never, select: { DoctorId: true } })

  return NextResponse.json(
    { success: true, message: 'Doctor created successfully', data: { doctorId: created.DoctorId } },
    { status: 201 }
  )
}
