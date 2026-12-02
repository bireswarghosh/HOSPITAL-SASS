import { NextResponse } from 'next/server'

import { getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { getActiveStorageConfig } from '@/lib/mrd/storage-config'
import { mrdStorageFileStats, syncMrdFilesToActiveStorage } from '@/lib/mrd/storage-sync'

export const dynamic = 'force-dynamic'

/**
 * POST /api/mrd/settings/storage/sync
 * Copies files that still sit on a previous provider to the active storage in
 * small batches. Repeat until `remaining` is 0; credentials for the old
 * provider must still be saved in order to read the originals.
 */
export async function POST(request: Request) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!access.canSettings) {
    return NextResponse.json(
      { success: false, message: 'You do not have permission to manage MRD settings.' },
      { status: 403 }
    )
  }

  const body = await request.json().catch(() => null)
  const limit = Math.min(Math.max(Number((body as { limit?: number } | null)?.limit ?? 15) || 15, 1), 50)

  const result = await syncMrdFilesToActiveStorage(access.hospitalId, limit)
  const active = await getActiveStorageConfig(access.hospitalId)
  const stats = await mrdStorageFileStats(access.hospitalId, active.provider)

  if (result.migrated > 0) {
    await recordMrdAudit({
      hospitalId: access.hospitalId,
      action: 'settings.storage.sync',
      description: `Synced ${result.migrated} file(s) to ${active.provider.toUpperCase()} storage`,
      actorId: access.userId,
      actorName: access.userName,
    })
  }

  return NextResponse.json({
    success: result.failed === 0,
    message:
      result.remaining > 0
        ? `Moved ${result.migrated} file(s); ${result.remaining} still pending.`
        : `All files are stored on ${active.provider === 'local' ? 'local disk' : active.provider.toUpperCase()}.`,
    data: { ...result, stats },
  })
}
