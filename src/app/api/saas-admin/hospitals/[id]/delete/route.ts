import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

/** Tables whose rows disappear automatically with the hospital (DB cascades / SET NULL). */
const AUTO_HANDLED = new Set([
  'hospital_role',
  'hospital_user',
  'review_social_event',
  'review_submission',
  'subscription',
  'subscription_payment',
  'support_ticket',
  'tenant_setting',
  'whatsapp_settings',
  'monitoring_api_log',
]);

/**
 * `POST /api/saas-admin/hospitals/[id]/delete` — permanently delete a hospital.
 *
 * Only empty shells can be deleted (test/duplicate tenants). The handler
 * scans EVERY table carrying a `hospital_id` column: any rows outside the
 * auto-cascading sidecars (roles, memberships, subscriptions, settings,
 * reviews, support tickets) or patient home-links (nulled, accounts are
 * platform-global and survive) block the delete with a 409 naming the tables
 * and row counts. Deleting a hospital with real business data is refused —
 * deactivate/suspend it instead.
 *
 * The default hospital (`lords-health-care`, owner of all pre-tenancy rows)
 * and the marked demo hospital can never be deleted this way.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const hospitalId = Number(id)
  if (!Number.isInteger(hospitalId)) {
    return NextResponse.json({ success: false, message: 'Invalid hospital id' }, { status: 400 })
  }

  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: hospitalId },
    select: { hospital_id: true, hospital_name: true, slug: true, is_demo: true },
  })
  if (!hospital) return NextResponse.json({ success: false, message: 'Hospital not found' }, { status: 404 })
  if (hospital.slug === 'lords-health-care') {
    return NextResponse.json(
      { success: false, message: 'The default hospital owns all pre-tenancy rows and cannot be deleted.' },
      { status: 400 }
    )
  }
  if (hospital.is_demo) {
    return NextResponse.json(
      { success: false, message: 'This is the demo hospital. Unmark it as demo before deleting.' },
      { status: 400 }
    )
  }

  // Every table carrying a hospital_id column. Counts are cheap point queries;
  // the hospital_id indexes from the tenancy migrations keep each one fast.
  const tables = (await prisma.$queryRaw<Array<{ table_name: string }>>`
    SELECT table_name FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name = 'hospital_id'
  `).map((row) => row.table_name)

  const blocking: Array<{ table: string; rows: number }> = []
  let patientLinks = 0
  for (const table of tables) {
    if (table === 'hospital' || AUTO_HANDLED.has(table)) continue
    if (!/^[a-z0-9_]+$/.test(table)) continue
    let count = 0
    try {
      const rows = (await prisma.$queryRawUnsafe<Array<{ c: number }>>(
        `SELECT count(*)::int AS c FROM "${table}" WHERE "hospital_id" = ${hospitalId}`
      )) as Array<{ c: number }>
      count = rows[0]?.c ?? 0
    } catch {
      continue
    }
    if (count === 0) continue
    if (table === 'appointment_booking_app_patient') {
      patientLinks = count
      continue
    }
    blocking.push({ table, rows: count })
  }

  if (blocking.length > 0) {
    blocking.sort((a, b) => b.rows - a.rows)
    const summary = blocking
      .slice(0, 10)
      .map((b) => `${b.table} (${b.rows.toLocaleString('en-IN')})`)
      .join(', ')
    return NextResponse.json(
      {
        success: false,
        message: `Hospital "${hospital.hospital_name}" still has data and cannot be deleted: ${summary}${blocking.length > 10 ? `, plus ${blocking.length - 10} more table(s)` : ''}. Deactivate or suspend it instead.`,
        blocking,
      },
      { status: 409 }
    )
  }

  try {
    await prisma.$transaction(async (tx) => {
      // Patient accounts are platform-global; only their home link is cleared.
      if (patientLinks > 0) {
        await tx.appointment_booking_app_patient.updateMany({
          where: { hospital_id: hospitalId },
          data: { hospital_id: null },
        })
      }
      await tx.hospital.delete({ where: { hospital_id: hospitalId } })
    })
    await logSaasAction({
      admin: access.admin,
      action: 'hospital.delete',
      page: '/saas-admin/hospitals',
      details: `Deleted hospital #${hospitalId} "${hospital.hospital_name}" (unlinked ${patientLinks} patient home(s))`,
      request,
    })
    return NextResponse.json({ success: true, message: `Hospital "${hospital.hospital_name}" deleted` })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: `Delete failed: ${e instanceof Error ? e.message.slice(0, 300) : 'unknown database error'}` },
      { status: 500 }
    )
  }
}
