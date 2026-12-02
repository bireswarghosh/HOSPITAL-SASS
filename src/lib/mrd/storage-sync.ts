import 'server-only'

import { prisma } from '@/lib/prisma'
import { getActiveStorageConfig, type MrdStorageProvider } from '@/lib/mrd/storage-config'
import { deleteMrdFile, readMrdFile, storeMrdGeneratedFile } from '@/lib/mrd/storage'

export type StorageSyncResult = {
  provider: MrdStorageProvider
  migrated: number
  failed: number
  remaining: number
  errors: string[]
}

/**
 * Copies objects that live on a previously active provider over to the active
 * one, updating each row's key/provider so reads keep working afterwards. Runs
 * in bounded batches so a large archive can be migrated without a long request.
 */
export async function syncMrdFilesToActiveStorage(hospitalId: number, limit = 20): Promise<StorageSyncResult> {
  const active = await getActiveStorageConfig(hospitalId)
  const errors: string[] = []
  let migrated = 0
  let failed = 0

  const [documentFiles, requestUploads] = await Promise.all([
    prisma.mrd_document_file.findMany({
      where: { hospital_id: hospitalId, storage_provider: { not: active.provider } },
      orderBy: { id: 'asc' },
      take: limit,
    }),
    prisma.mrd_request_upload.findMany({
      where: { hospital_id: hospitalId, storage_provider: { not: active.provider } },
      orderBy: { id: 'asc' },
      take: limit,
    }),
  ])

  const batches = [
    ...documentFiles.map((row) => ({ kind: 'document' as const, row })),
    ...requestUploads.map((row) => ({ kind: 'request' as const, row })),
  ].slice(0, limit)

  for (const item of batches) {
    const { row } = item
    try {
      const bytes = await readMrdFile(row.storage_key, row.storage_provider)
      const stored = await storeMrdGeneratedFile(hospitalId, row.original_name, row.mime_type, bytes, active.provider)
      if (item.kind === 'document') {
        await prisma.mrd_document_file.update({
          where: { id: row.id },
          data: { storage_key: stored.storageKey, storage_provider: stored.storageProvider },
        })
      } else {
        await prisma.mrd_request_upload.update({
          where: { id: row.id },
          data: { storage_key: stored.storageKey, storage_provider: stored.storageProvider },
        })
      }
      await deleteMrdFile(row.storage_key, row.storage_provider)
      migrated += 1
    } catch (error) {
      failed += 1
      errors.push(
        `#${row.id} ${row.original_name}: ${error instanceof Error ? error.message : 'migration failed'}`
      )
    }
  }

  const [documentRemaining, requestRemaining] = await Promise.all([
    prisma.mrd_document_file.count({ where: { hospital_id: hospitalId, storage_provider: { not: active.provider } } }),
    prisma.mrd_request_upload.count({ where: { hospital_id: hospitalId, storage_provider: { not: active.provider } } }),
  ])

  return {
    provider: active.provider,
    migrated,
    failed,
    remaining: documentRemaining + requestRemaining,
    errors: errors.slice(0, 10),
  }
}

/** Counts used by the settings page banner. */
export async function mrdStorageFileStats(hospitalId: number, provider: MrdStorageProvider) {
  const [total, onActive, bytes] = await Promise.all([
    prisma.mrd_document_file.count({ where: { hospital_id: hospitalId } }),
    prisma.mrd_document_file.count({ where: { hospital_id: hospitalId, storage_provider: provider } }),
    prisma.mrd_document_file.aggregate({ where: { hospital_id: hospitalId }, _sum: { size_bytes: true } }),
  ])
  return { total, onActive, pending: total - onActive, bytes: bytes._sum.size_bytes ?? 0 }
}
