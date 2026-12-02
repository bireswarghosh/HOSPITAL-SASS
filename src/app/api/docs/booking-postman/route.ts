import { NextResponse, type NextRequest } from 'next/server'
import fs from 'node:fs'
import path from 'node:path'
import { buildApiCatalog } from '@/lib/api-catalog.server'
import { getApiAuth } from '@/lib/api-auth'

export const dynamic = 'force-dynamic'

/**
 * GET /api/docs/booking-postman
 * Serves a ready-to-import Postman collection (v2.1) tailored specifically for
 * the SaaS Booking App mobile and frontend developers.
 */
export async function GET(request: NextRequest) {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? 'localhost:3000'
  const proto = request.headers.get('x-forwarded-proto') ?? 'http'
  const baseUrl = `${proto}://${host}`

  const staticFilePath = path.resolve(process.cwd(), 'Appstromed_Booking_App.postman_collection.json')
  if (fs.existsSync(staticFilePath)) {
    try {
      const rawContent = fs.readFileSync(staticFilePath, 'utf8')
      const parsed = JSON.parse(rawContent)
      if (Array.isArray(parsed.variable)) {
        const baseVar = parsed.variable.find((v: any) => v.key === 'baseUrl')
        if (baseVar) baseVar.value = baseUrl
      }
      return new NextResponse(JSON.stringify(parsed, null, 2), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="Appstromed_Booking_App.postman_collection.json"',
        },
      })
    } catch (e) {
      console.error('Error loading static Postman file:', e)
    }
  }

  const catalog = buildApiCatalog()

  const bookingApis = catalog.entries.filter(
    (a) =>
      a.group === 'Booking App' ||
      a.group === 'Booking App Patients' ||
      a.group === 'Platform Users' ||
      a.group === 'Cards & Loyalty' ||
      a.path.includes('/api/v1/patient') ||
      a.path.includes('/api/v1/booking-dashboard') ||
      a.path.includes('/api/v1/diagnostic-bookings') ||
      a.path.includes('/api/v1/notifications') ||
      a.path.includes('/api/booking') ||
      a.path.includes('/api/ambulance') ||
      a.path.includes('/api/blood') ||
      a.path.includes('/api/nursing') ||
      a.path.includes('/api/pickup-requests') ||
      a.path.includes('/api/medicine-reminders') ||
      a.path.includes('/api/health-packages') ||
      a.path.includes('/api/prescription-deliveries') ||
      a.path.includes('/api/generic-medicines') ||
      a.path.includes('/api/appointments') ||
      a.path.includes('/api/app-settings') ||
      a.path.includes('/api/video-providers') ||
      a.path.includes('/api/whatsapp-settings') ||
      a.path === '/api/auth/login' ||
      a.path === '/api/auth/me' ||
      a.path === '/api/auth/logout'
  )

  const grouped = new Map<string, typeof bookingApis>()
  for (const api of bookingApis) {
    const list = grouped.get(api.group) ?? []
    list.push(api)
    grouped.set(api.group, list)
  }

  const collection = {
    info: {
      name: 'Appstromed — SaaS Booking App API Collection',
      description:
        `Comprehensive Postman collection for the Booking Mobile App and Web Portals. ` +
        `Includes Hospital selection & branding, Patient authentication & tokens, and all 15 Booking App modules. ` +
        `Current Base URL: {{baseUrl}}`,
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    variable: [
      {
        key: 'baseUrl',
        value: baseUrl,
        type: 'string',
      },
      {
        key: 'token',
        value: '',
        type: 'string',
        description: 'Patient JWT Bearer Token',
      },
      {
        key: 'hospitalCode',
        value: 'LORDS',
        type: 'string',
      },
    ],
    item: Array.from(grouped.entries()).map(([group, apis]) => ({
      name: group,
      item: apis.map((api) => {
        const auth = getApiAuth(api.path, api.auth)
        const isPatientAuth = api.path.includes('/api/v1/patient') || String(auth.kind) === 'patient-bearer'

        const headers: { key: string; value: string; type: string }[] = []
        if (isPatientAuth) {
          headers.push({ key: 'Authorization', value: 'Bearer {{token}}', type: 'text' })
        } else if (auth.cookie) {
          headers.push({ key: 'Cookie', value: 'session={{sessionCookie}}', type: 'text' })
        }

        let body: any = undefined
        if (api.bodyExample && api.bodyType === 'multipart') {
          body = {
            mode: 'formdata',
            formdata: Object.entries(api.bodyExample as Record<string, unknown>).map(([k, v]) => ({
              key: k,
              value: String(v),
              type: 'text',
            })),
          }
        } else if (api.bodyExample) {
          headers.push({ key: 'Content-Type', value: 'application/json', type: 'text' })
          body = {
            mode: 'raw',
            raw: JSON.stringify(api.bodyExample, null, 2),
            options: { raw: { language: 'json' } },
          }
        }

        const segments = api.path.replace(/^\//, '').split('/')
        return {
          name: `${api.method} ${api.path} — ${api.description}`,
          request: {
            method: api.method,
            header: headers,
            body,
            url: {
              raw: `{{baseUrl}}${api.path}`,
              host: ['{{baseUrl}}'],
              path: segments,
              query: (api.query ?? []).map((q) => ({
                key: q.name,
                value: String(q.example ?? ''),
                description: q.description,
              })),
            },
            description: `${api.description}\n\n**Auth:** ${auth.label}`,
          },
          response: api.responseExample
            ? [
                {
                  name: '200 OK',
                  originalRequest: { method: api.method, url: { raw: `{{baseUrl}}${api.path}` } },
                  status: 'OK',
                  code: 200,
                  _postman_previewlanguage: 'json',
                  header: [{ key: 'Content-Type', value: 'application/json' }],
                  body: JSON.stringify(api.responseExample, null, 2),
                },
              ]
            : [],
        }
      }),
    })),
  }

  return new NextResponse(JSON.stringify(collection, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="booking_app_postman_collection.json"',
    },
  })
}
