import 'server-only'

import { prisma } from '@/lib/prisma'

/**
 * Tenant scope for `whatsapp_logs` readers.
 *
 * Rows whose `hospital_id` is NULL predate tenancy (migration 0010) and
 * belong to the default `lords-health-care` hospital that owned them, so only
 * that tenant sees them. Every other tenant sees exactly its own rows.
 */
export async function whatsappLogWhere(hospitalId: number) {
  const def = await prisma.hospital
    .findFirst({ where: { slug: 'lords-health-care' }, select: { hospital_id: true } })
    .catch(() => null)
  if (def !== null && def.hospital_id === hospitalId) {
    return { OR: [{ hospital_id: hospitalId }, { hospital_id: null }] }
  }
  return { hospital_id: hospitalId }
}

/**
 * Tenant scope for `whatsapp_templates` readers.
 *
 * Same rule as the logs: NULL rows predate tenancy and belong to the default
 * hospital only. Every other tenant sees exactly its own library, so one
 * hospital's hand-edited body can never leak into another's sends.
 */
export async function whatsappTemplateWhere(hospitalId: number) {
  const def = await prisma.hospital
    .findFirst({ where: { slug: 'lords-health-care' }, select: { hospital_id: true } })
    .catch(() => null)
  if (def !== null && def.hospital_id === hospitalId) {
    return { OR: [{ hospital_id: hospitalId }, { hospital_id: null }] }
  }
  return { hospital_id: hospitalId }
}
