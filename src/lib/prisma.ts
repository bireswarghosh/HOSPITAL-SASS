import 'server-only'

import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

function buildDatasourceUrl(): string | undefined {
  const raw = process.env.DATABASE_URL
  if (!raw) return undefined
  if (!raw.startsWith('postgres://') && !raw.startsWith('postgresql://')) return raw
  if (raw.includes('connection_limit=')) return raw
  const sep = raw.includes('?') ? '&' : '?'
  return `${raw}${sep}connection_limit=1&pool_timeout=20`
}

const datasourceUrl = buildDatasourceUrl()

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : {}),
    log:
      process.env.NODE_ENV === 'development'
        ? ['query', 'warn', 'error']
        : ['error'],
  })

globalForPrisma.prisma = prisma