import 'server-only'
import { prisma } from '@/lib/prisma'

/**
 * Persists a real-time hospital admin notification in `notifications`
 * (scoped to `hospital_id`) so `GlobalNotificationListener` and the
 * notification bell surface new bookings from the User App / Postman.
 */
export async function createHospitalNotification(input: {
  hospitalId: number | null | undefined
  category: string
  title: string
  description: string
  bookingId?: number | null
  redirectLink?: string | null
}) {
  if (!input.hospitalId) return null
  try {
    return await prisma.notifications.create({
      data: {
        hospital_id: input.hospitalId,
        category: input.category,
        title: input.title,
        description: input.description,
        booking_id: input.bookingId != null ? String(input.bookingId) : null,
        redirect_link: input.redirectLink ?? null,
        target_type: 'admin',
        is_read: 0,
        push_status: 'sent',
      },
      select: { id: true },
    })
  } catch (err) {
    console.warn('[createHospitalNotification] warning:', err)
    return null
  }
}
