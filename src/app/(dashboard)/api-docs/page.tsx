import { headers } from 'next/headers'

import ApiDocsClient from '@/components/api-docs/api-docs-client'
import { buildApiCatalog } from '@/lib/api-catalog.server'

export const dynamic = 'force-dynamic'

/**
 * Server-rendered so the live route inventory is built on every request. A new
 * route file under `src/app/api` is visible immediately after saving; no manual
 * catalog entry is needed for it to appear.
 */
export default async function ApiDocsPage() {
  const catalog = buildApiCatalog()
  const headerStore = await headers()
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host') ?? 'localhost:3000'
  const proto = headerStore.get('x-forwarded-proto') ?? 'http'
  const baseUrl = `${proto}://${host}`
  return <ApiDocsClient initialCatalog={catalog.entries} stats={catalog.stats} baseUrl={baseUrl} />
}
