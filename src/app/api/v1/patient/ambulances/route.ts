import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { catalogScope, legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/ambulances` - ambulance vehicles available for booking
 * in the patient portal (`/patient` "Ambulance" tab). Same rows as the staff
 * `/ambulance-list` "Ambulance Vehicles" master, newest first. Hospital-scoped
 * via `?hospital_id` (defaults to the patient's home hospital): this
 * hospital's fleet plus platform-shared entries. Public route
 * (portal session only, no hospital login).
 */
export async function GET(request: Request) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const requested = Number(new URL(request.url).searchParams.get('hospital_id'))
  const hospitalId = await resolveCatalogHospital(
    session,
    Number.isInteger(requested) && requested > 0 ? requested : null
  )

  try {
    const rows = await prisma.appointment_booking_app_ambulance.findMany({
      where: catalogScope(hospitalId, await legacyCatalogBelongsTo(hospitalId)),
      orderBy: { id: 'desc' },
    })
    return NextResponse.json({
      success: true,
      ambulances: rows.map((a) => ({
        id: a.id,
        name: a.name,
        logo: a.logo,
        image: a.logo,
      })),
    })
  } catch {
    return NextResponse.json({ success: false, message: 'Could not load ambulances' }, { status: 500 })
  }
}
