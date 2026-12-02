import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { buildApiCatalog } from '@/lib/api-catalog.server'
import { getApiAuth } from '@/lib/api-auth'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * GET /api/docs/postman
 *
 * Serves the generated Postman collection from the same live inventory used by
 * /api-docs. A newly added route handler under `src/app/api` is included on the
 * next download without editing `api-catalog.ts`.
 *
 * Authenticated on purpose. The collection embeds the full route inventory and
 * the example request bodies from `api-catalog`, which include working sample
 * credentials and internal table/field names. Handing that to an anonymous
 * caller is a reconnaissance gift: it tells an attacker every endpoint that
 * exists and what they expect. A signed-in hospital user still gets it, which
 * is who the file is actually for.
 *
 * Platform sessions are refused too, via `getHospitalSession` - the catalogue
 * describes the tenant app, not the console.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || request.nextUrl.origin
  const catalog = buildApiCatalog()

  const grouped = new Map<string, typeof catalog.entries>()
  for (const api of catalog.entries) {
    const list = grouped.get(api.group) ?? []
    list.push(api)
    grouped.set(api.group, list)
  }

  const collection = {
    info: {
      name: 'Appstromed — API Collection (Auto-updated)',
      description:
        `Auto-generated from the live ${catalog.stats.totalRoutes} route files (${catalog.stats.totalEndpoints} endpoints). ` +
        'Add a route under src/app/api/**/route.ts and it appears here on the next download. ' +
        `Base URL: ${baseUrl}`,
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    item: Array.from(grouped.entries()).map(([group, apis]) => ({
      name: group,
      item: apis.map((api) => ({
        name: `${api.method} ${api.path} — ${api.description}`,
        request: {
          method: api.method,
          header: (() => {
            const auth = getApiAuth(api.path, api.auth)
            if (auth.cookie) return [{ key: 'Cookie', value: 'session=...', type: 'text', disabled: false }]
            if (auth.headerName) return [{ key: auth.headerName, value: auth.headerExample ?? '', type: 'text', disabled: false }]
            return []
          })(),
          url: {
            raw: `${baseUrl}${api.path}`,
            host: [baseUrl.replace(/^https?:\/\//, '')],
            path: api.path.replace(/^\//, '').split('/'),
            query: api.query?.map((q) => ({ key: q.name, value: q.example, description: q.description, disabled: true })) || [],
          },
          body: api.bodyExample
            ? { mode: 'raw', raw: JSON.stringify(api.bodyExample, null, 2), options: { raw: { language: 'json' } } }
            : undefined,
          description: api.description + ` (${getApiAuth(api.path, api.auth).label})`,
        },
        response: api.responseExample
          ? [{ name: 'Example', originalRequest: { method: api.method, url: { raw: baseUrl + api.path } }, body: JSON.stringify(api.responseExample, null, 2), code: 200 }]
          : [],
      })),
    })),
    variable: [{ key: 'baseUrl', value: baseUrl }],
  }
  return NextResponse.json(collection, {
    headers: {
      'Content-Disposition': 'attachment; filename="Lords-SaaS.postman_collection.json"',
      'Cache-Control': 'no-store',
    },
  })
}
