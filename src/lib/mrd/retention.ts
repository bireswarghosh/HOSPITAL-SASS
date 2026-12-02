import 'server-only'

import { prisma } from '@/lib/prisma'

/** Apply all active retention policies for one hospital. Legal holds are skipped. */
export async function applyRetention(hospitalId: number): Promise<{ archived: number; trashed: number }> {
  const policies = await prisma.mrd_retention_policy.findMany({ where: { hospital_id: hospitalId, active: true } })
  let archived = 0
  let trashed = 0
  for (const policy of policies) {
    const cutoff = new Date(Date.now() - policy.after_days * 86400000)
    const where = {
      hospital_id: hospitalId,
      deleted_at: null,
      legal_hold: false,
      ...(policy.category_id ? { category_id: policy.category_id } : {}),
      created_at: { lte: cutoff },
      ...(policy.action === 'archive' ? { archived: false } : {}),
    }
    const count = await prisma.mrd_document.count({ where })
    if (!count) continue
    if (policy.action === 'archive') {
      await prisma.mrd_document.updateMany({ where, data: { archived: true } })
      archived += count
    } else {
      await prisma.mrd_document.updateMany({ where, data: { deleted_at: new Date() } })
      trashed += count
    }
  }
  return { archived, trashed }
}
