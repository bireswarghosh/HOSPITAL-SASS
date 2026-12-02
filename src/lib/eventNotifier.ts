import 'server-only'
import { prisma } from '@/lib/prisma'
import { sendPushNotification } from '@/lib/firebase'

export const notifyHospitalEvent = async ({
  category = 'general',
  event = 'created',
  title,
  message,
  redirectLink = null,
  bookingId = null,
  data = {},
  patientId = null,
  patientFcmToken = null,
  targetType = 'all',
}: {
  category?: string
  event?: string
  title?: string
  message?: string
  redirectLink?: string | null
  bookingId?: string | number | null
  data?: any
  patientId?: number | string | null
  patientFcmToken?: string | null
  targetType?: string
}) => {
  try {
    const finalTitle = title || `New ${category.toUpperCase()} Event`
    const finalDescription = message || `Update in ${category} module.`
    const finalBookingId = bookingId ? String(bookingId) : data?.id ? String(data.id) : null

    let finalRedirect = redirectLink
    if (!finalRedirect) {
      if (category === 'ambulance') finalRedirect = '/pickup-requests'
      else if (category === 'nursing') finalRedirect = '/nursing-bookings'
      else if (category === 'diagnostic') finalRedirect = '/DiagnosticBookingList'
      else if (category === 'package') finalRedirect = '/PackageManagement'
      else if (category === 'prescription') finalRedirect = '/prescription-delivery'
      else if (category === 'patient' || category === 'card') finalRedirect = '/Patient-list'
      else finalRedirect = '/booking-dashboard'
    }

    let insertId: number | null = null
    try {
      const notif = await (prisma as any).notifications.create({
        data: {
          title: finalTitle,
          description: finalDescription,
          redirect_link: finalRedirect,
          category,
          booking_id: finalBookingId,
          target_type: targetType,
          target_ids: patientId ? [String(patientId)] : undefined,
          push_status: 'sent',
          is_read: 0,
        },
      })
      insertId = notif.id
    } catch (dbErr) {
      console.warn('[EventNotifier] DB warn:', (dbErr as Error).message)
    }

    let targetToken = patientFcmToken
    if (!targetToken && patientId) {
      try {
        const pid = Number(patientId)
        if (!isNaN(pid)) {
          const p = await prisma.appointment_booking_app_patient.findUnique({
            where: { id: pid },
            select: { fcm_token: true },
          })
          if (p?.fcm_token) targetToken = p.fcm_token
        }
      } catch (e) {
        console.warn('[EventNotifier] token lookup warn:', (e as Error).message)
      }
    }

    if (targetToken) {
      sendPushNotification(targetToken, finalTitle, finalDescription, {
        category,
        event,
        bookingId: finalBookingId || '',
        redirect: finalRedirect || '',
      }).catch((e) => console.warn('[EventNotifier] push warn:', (e as Error).message))
    }

    return {
      id: insertId,
      title: finalTitle,
      description: finalDescription,
      category,
      event,
      booking_id: finalBookingId,
      redirect_link: finalRedirect,
      data,
    }
  } catch (err) {
    console.error('[EventNotifier] err:', (err as Error).message)
    return null
  }
}

export default notifyHospitalEvent
