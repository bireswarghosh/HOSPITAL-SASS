import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { legacyCatalogBelongsTo, resolveCatalogHospital } from '@/lib/patient-auth'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/patient/app-banners` - active home-screen banners from the
 * staff "App Banner Management" tab (`appointment_booking_app_banners`),
 * scoped to the signed-in patient's hospital and ordered by sort_order.
 * Images are returned as stored (data URL or asset path).
 */
export async function GET() {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const hospitalId = await resolveCatalogHospital(session, null)
  const includeLegacy = await legacyCatalogBelongsTo(hospitalId)

  try {
    const rows = await prisma.appointment_booking_app_banners.findMany({
      where: {
        is_active: 1,
        ...(hospitalId === null
          ? {}
          : includeLegacy
            ? { OR: [{ hospital_id: hospitalId }, { hospital_id: null }] }
            : { hospital_id: hospitalId }),
      },
      orderBy: [{ sort_order: 'asc' }, { created_at: 'desc' }],
      select: {
        id: true,
        title: true,
        description: true,
        image_url: true,
        sort_order: true,
      },
    })
    return NextResponse.json({
      success: true,
      banners: rows.map((b) => ({
        id: b.id,
        title: b.title ?? '',
        description: b.description ?? '',
        image_url: b.image_url,
        sort_order: b.sort_order ?? 0,
      })),
    })
  } catch (e) {
    console.error('patient app banners error:', e)
    return NextResponse.json(
      { success: false, message: 'Could not load banners' },
      { status: 500 }
    )
  }
}
