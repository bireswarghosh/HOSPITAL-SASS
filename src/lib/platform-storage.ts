import 'server-only'

import { prisma } from '@/lib/prisma'
import { mrdStorageInfo } from '@/lib/mrd/storage'

export type StorageTable = {
  schema: string
  table: string
  bytes: number
  rows: number
}

export type StorageOverview = {
  databaseName: string
  databaseBytes: number
  tableCount: number
  tables: StorageTable[]
  /** Every user table above 5 MB, for the backup-center storage modal. */
  largeTables: StorageTable[]
  mrd: ReturnType<typeof mrdStorageInfo>
}

/** Read-only storage inventory for the platform console. Super-admin only callers. */
export async function getStorageOverview(): Promise<StorageOverview> {
  const [database] = await prisma.$queryRaw<{ name: string; bytes: bigint }[]>`
    SELECT current_database() AS name, pg_database_size(current_database())::bigint AS bytes
  `
  const tables = await prisma.$queryRaw<
    { schema: string; table: string; bytes: bigint; rows: bigint }[]
  >`
    SELECT
      schemaname AS schema,
      relname AS table,
      pg_total_relation_size(relid)::bigint AS bytes,
      COALESCE(n_live_tup, 0)::bigint AS rows
    FROM pg_stat_user_tables
    ORDER BY pg_total_relation_size(relid) DESC
    LIMIT 20
  `
  const largeTables = await prisma.$queryRaw<
    { schema: string; table: string; bytes: bigint; rows: bigint }[]
  >`
    SELECT
      schemaname AS schema,
      relname AS table,
      pg_total_relation_size(relid)::bigint AS bytes,
      COALESCE(n_live_tup, 0)::bigint AS rows
    FROM pg_stat_user_tables
    WHERE pg_total_relation_size(relid) > 5 * 1024 * 1024
    ORDER BY pg_total_relation_size(relid) DESC
  `
  const [{ count }] = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*)::bigint AS count FROM pg_stat_user_tables
  `

  return {
    databaseName: database?.name ?? 'unknown',
    databaseBytes: Number(database?.bytes ?? 0),
    tableCount: Number(count ?? 0),
    tables: tables.map((row) => ({
      schema: row.schema,
      table: row.table,
      bytes: Number(row.bytes),
      rows: Number(row.rows),
    })),
    largeTables: largeTables.map((row) => ({
      schema: row.schema,
      table: row.table,
      bytes: Number(row.bytes),
      rows: Number(row.rows),
    })),
    mrd: mrdStorageInfo(),
  }
}

export function formatStorage(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`
}
