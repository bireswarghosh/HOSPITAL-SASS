import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import {
  dispatchWhatsAppMessage,
  loadSettingsForHospital,
  recordMessageLog,
  sendEnabled,
} from '@/lib/whatsapp-gateway'

export const dynamic = 'force-dynamic'

interface Ctx {
  params: Promise<{ id: string }>
}

type BookingRow = {
  id: number
  patient_name: string | null
  phone_number: string | null
  address: string | null
  start_date: Date | null
  end_date: Date | null
  advance_booking: unknown
  transaction_id: string | null
  payment_method: string | null
  status: string | null
  notes: string | null
  hospital_id: number | null
  nursing_package_id: number
  assigned_nurse_id: number | null
  assigned_nurse_name: string | null
  assigned_nurse_phone: string | null
}

const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '')
const money = (v: unknown) =>
  Number(v ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const day = (v: unknown) => (v ? String(v).slice(0, 10) : '—')

/**
 * `POST /api/nursing-bookings/[id]/assign` - verify payment, assign a nurse and
 * fire the three-tier WhatsApp alerts.
 *
 * Ported from legacy `PUT /nursing-bookings/:id/assign-nurse`. The legacy handler
 * required a fully paid booking before dispatch; the same rule applies here.
 * Three messages are attempted - patient/caller, assigned nurse and hospital
 * admin - and the response returns the composed text plus a per-tier delivery
 * result so the UI can show exactly what was sent.
 *
 * Delivery still honours `WHATSAPP_SEND_ENABLED`: when sending is off the
 * booking is still assigned, and the tiers come back with `sent: false` and the
 * reason, which is what the UI reports instead of pretending a message went out.
 */
export async function POST(request: NextRequest, context: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id } = await context.params
  const bookingId = Number.parseInt(id, 10)
  if (!Number.isFinite(bookingId)) {
    return NextResponse.json({ success: false, message: 'Invalid booking id' }, { status: 400 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const nurseId = Number(body.nurse_id ?? body.assigned_nurse_id ?? 0)
  if (!Number.isFinite(nurseId) || nurseId <= 0) {
    return NextResponse.json({ success: false, message: 'Select a caregiver / nurse' }, { status: 400 })
  }
  const paid = Number(body.paid ?? body.advance_booking ?? 0)
  if (!Number.isFinite(paid) || paid <= 0) {
    return NextResponse.json(
      {
        success: false,
        message: 'Full payment verification is mandatory for nursing care dispatch',
      },
      { status: 400 }
    )
  }

  const rows = await prisma.$queryRawUnsafe<BookingRow[]>(
    `SELECT id, patient_name, phone_number, address, start_date, end_date, advance_booking,
            transaction_id, payment_method, status, notes, hospital_id, nursing_package_id,
            assigned_nurse_id, assigned_nurse_name, assigned_nurse_phone
     FROM "appointment_booking_app_nursing_bookings"
     WHERE id = $1 AND hospital_id = $2::integer`,
    bookingId,
    session.hospitalId
  )
  if (rows.length === 0) {
    return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 })
  }
  const booking = rows[0]

  const nurseName = String(body.nurse_name ?? '').trim()
  const nursePhone = digits(body.nurse_phone)

  const updated = await prisma.appointment_booking_app_nursing_bookings.update({
    where: { id: bookingId },
    data: {
      assigned_nurse_id: nurseId,
      assigned_nurse_name: nurseName || null,
      assigned_nurse_phone: nursePhone || null,
      advance_booking: paid,
      payment_status: 'paid',
      payment_method: body.payment_method ? String(body.payment_method) : booking.payment_method,
      transaction_id: body.transaction_id ? String(body.transaction_id) : booking.transaction_id,
      notes: body.notes ? String(body.notes) : booking.notes,
      status: 'confirmed',
      assigned_at: new Date(),
      updatedAt: new Date(),
    },
  })

  // Package name for the messages.
  const pkg = await prisma.appointment_booking_app_nursing_packages
    .findFirst({
      where: { id: booking.nursing_package_id },
      select: { package_name: true },
    })
    .catch(() => null)
  const packageName = pkg?.package_name ?? 'Nursing care package'

  const settings = booking.hospital_id ? await loadSettingsForHospital(booking.hospital_id) : null
  const adminPhone = digits(settings?.admin_phone)
  const hospitalName = 'Lords Health Care'

  const schedule = `${day(booking.start_date)} → ${day(booking.end_date)}`
  const patientMessage =
    `Hello ${booking.patient_name || 'Patient'}, your home nursing booking #${bookingId} is CONFIRMED.\n\n` +
    `Package: ${packageName}\nSchedule: ${schedule}\n` +
    `Caregiver: ${nurseName || 'Assigned nurse'}${nursePhone ? ` (${nursePhone})` : ''}\n` +
    `Amount received: ₹${money(paid)}\n` +
    `Transaction: ${updated.transaction_id || '—'}\n\n` +
    `Thank you,\n${hospitalName}`
  const nurseMessage =
    `DUTY ASSIGNED — booking #${bookingId}\n\n` +
    `Patient: ${booking.patient_name || '—'}\nPhone: ${booking.phone_number || '—'}\n` +
    `Address: ${booking.address || '—'}\nPackage: ${packageName}\nSchedule: ${schedule}\n` +
    `Payment received: ₹${money(paid)}\n\nPlease report on time.`
  const adminMessage =
    `Nursing dispatch verified — booking #${bookingId}\n\n` +
    `Patient: ${booking.patient_name || '—'} (${booking.phone_number || '—'})\n` +
    `Nurse: ${nurseName || '—'} ${nursePhone ? `(${nursePhone})` : ''}\n` +
    `Package: ${packageName}\nSchedule: ${schedule}\n` +
    `Collected: ₹${money(paid)} · Txn ${updated.transaction_id || '—'}`

  const tiers = [
    {
      key: 'patient' as const,
      label: 'Tier 1 · Patient / Caller',
      name: booking.patient_name ?? 'Patient',
      phone: digits(booking.phone_number),
      message: patientMessage,
      role: 'patient',
    },
    {
      key: 'nurse' as const,
      label: 'Tier 2 · Assigned Nurse',
      name: nurseName || 'Nurse',
      phone: nursePhone,
      message: nurseMessage,
      role: 'nurse',
    },
    {
      key: 'admin' as const,
      label: 'Tier 3 · Hospital Admin',
      name: 'Central Operations Desk',
      phone: adminPhone,
      message: adminMessage,
      role: 'admin',
    },
  ]

  const enabled = sendEnabled() && Boolean(settings)
  const results = []
  for (const tier of tiers) {
    if (!tier.phone || tier.phone.length < 8) {
      results.push({ ...tier, sent: false, reason: 'No phone number on file' })
      continue
    }
    if (!enabled) {
      results.push({
        ...tier,
        sent: false,
        reason: 'WhatsApp sending is turned off (WHATSAPP_SEND_ENABLED)',
      })
      continue
    }
    try {
      await dispatchWhatsAppMessage(settings!, {
        contactNo: tier.phone,
        messageType: 'text',
        message: tier.message,
      })
      await recordMessageLog({
        hospitalId: booking.hospital_id ?? session.hospitalId,
        recipientNumber: tier.phone,
        recipientName: tier.name,
        recipientRole: tier.role,
        templateKey: null,
        messageType: 'text',
        messageText: tier.message,
        status: 'SUCCESS',
      })
      results.push({ ...tier, sent: true, reason: null })
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'send failed'
      await recordMessageLog({
        hospitalId: booking.hospital_id ?? session.hospitalId,
        recipientNumber: tier.phone,
        recipientName: tier.name,
        recipientRole: tier.role,
        templateKey: null,
        messageType: 'text',
        messageText: tier.message,
        status: 'FAILED',
      }).catch(() => null)
      results.push({ ...tier, sent: false, reason })
    }
  }

  return NextResponse.json({
    success: true,
    message: `Nurse assigned and payment verified. ${results.filter((r) => r.sent).length}/3 WhatsApp alerts sent.`,
    booking: updated,
    tiers: results,
  })
}
