import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Push-notification counters for the App Notifications center.
 * Mirrors the legacy `firebase-settings/status` + notification counts.
 */
export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  try {
    const tenant = await getTenant()
    const doctorWhere = tenant ? { hospital_id: tenant.hospitalId } : {}
    // Notification and patient counters are tenant-scoped too, so the centre
    // never reports another hospital's inbox or device count.
    const notifWhere = tenant ? { hospital_id: tenant.hospitalId } : { hospital_id: -1 }
    const patientWhere = tenant ? { hospital_id: tenant.hospitalId } : { hospital_id: -1 }

    const [totalCount, unreadCount, totalPatients, patientsWithFcm, totalDoctors, doctorsWithFcm] =
      await Promise.all([
        prisma.notifications.count({ where: notifWhere }),
        prisma.notifications.count({ where: { ...notifWhere, is_read: 0 } }),
        prisma.appointment_booking_app_patient.count({ where: patientWhere }),
        prisma.appointment_booking_app_patient.count({
          where: { ...patientWhere, fcm_token: { not: null } },
        }),
        prisma.doctormaster.count({ where: doctorWhere }),
        prisma.doctormaster.count({
          where: { ...doctorWhere, fcm_token: { not: null } },
        }),
      ])

    const configured = Boolean(
      process.env.FIREBASE_PROJECT_ID &&
        process.env.FIREBASE_CLIENT_EMAIL &&
        process.env.FIREBASE_PRIVATE_KEY
    )

    return NextResponse.json({
      success: true,
      data: {
        totalCount,
        unreadCount,
        totalPatients,
        patientsWithFcm,
        totalDoctors,
        doctorsWithFcm,
        totalActiveTokens: patientsWithFcm + doctorsWithFcm,
        firebase: {
          configured,
          projectId: process.env.FIREBASE_PROJECT_ID || 'not-configured',
          fileName: 'firebase-service-account.json',
          activeApp: '[DEFAULT]',
        },
      },
    })
  } catch (err) {
    console.error('Notification stats error:', err)
    return NextResponse.json({ success: false, message: 'Failed to load stats' }, { status: 500 })
  }
}
