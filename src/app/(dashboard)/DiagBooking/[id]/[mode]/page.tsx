import { notFound } from 'next/navigation'
import DiagBookingForm from '@/components/diag-booking/diag-booking-form'

/**
 * Legacy `/DiagBooking/:id/:mode` - the same booking form in `view` or `edit`
 * mode. Anything else falls back to view, matching the legacy switch.
 */
export default async function DiagBookingPage({
  params,
}: {
  params: Promise<{ id: string; mode: string }>
}) {
  const { id, mode } = await params
  const bookingId = decodeURIComponent(id)
  if (!bookingId) notFound()

  return (
    <DiagBookingForm
      bookingId={bookingId}
      mode={mode === 'edit' ? 'edit' : 'view'}
    />
  )
}
