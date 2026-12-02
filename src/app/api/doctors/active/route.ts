import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Port of legacy `GET /doctormaster/active` (routes/OPD/doctormaster.router.js),
 * which backed the `/active-doctors` screen.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy returned every `doctormaster` row (the table had no `hospital_id`
 *    back then). This is tenant-scoped like the rest of the new app.
 * 2. Legacy matched `search` against `Doctor` and `Qualification` only, so the
 *    search box behaves the same here. Legacy used `LIKE %term%`, which is
 *    case-insensitive in MySQL; Prisma needs the explicit `insensitive` mode.
 * 3. Legacy's `COALESCE(Status, "off") = "on"` is exactly `Status = 'on'`:
 *    NULL and any other value are both excluded.
 * 4. Legacy also selected the raw `Photo` blob, but the page rendered an empty
 *    circle for it, so no photo is shipped here. `Password` is kept because the
 *    page shows the doctor-app login credential (legacy stored it in plaintext
 *    and compared it with `=` in `POST /doctormaster/login`); the UI masks it
 *    behind a per-row reveal.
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

  const search = (request.nextUrl.searchParams.get('search') ?? '').trim()

  const data = await prisma.doctormaster.findMany({
    where: {
      hospital_id: tenant.hospitalId,
      Status: 'on',
      ...(search
        ? {
            OR: [
              { Doctor: { contains: search, mode: 'insensitive' as const } },
              { Qualification: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    },
    select: {
      DoctorId: true,
      Doctor: true,
      Qualification: true,
      Phone: true,
      SpecialityId: true,
      Email: true,
      Password: true,
      IndoorYN: true,
      RMO: true,
      OPDYN: true,
      DiagnosticYN: true,
      TelemedicineYN: true,
      OnlineTeleRate: true,
      OfflineTeleRate: true,
      Status: true,
    },
    orderBy: { DoctorId: 'desc' },
  })

  return NextResponse.json({ success: true, count: data.length, total: data.length, data })
}
