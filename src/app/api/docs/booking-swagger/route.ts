import { NextResponse, type NextRequest } from 'next/server'
import { buildApiCatalog } from '@/lib/api-catalog.server'
import { getApiAuth } from '@/lib/api-auth'

export const dynamic = 'force-dynamic'

/**
 * GET /api/docs/booking-swagger
 * Serves a complete OpenAPI 3.1 / Swagger specification for the SaaS Booking App.
 * Publicly accessible so mobile app developers, swagger-ui, and automated tools can load it.
 */
export async function GET(request: NextRequest) {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? 'localhost:3000'
  const proto = request.headers.get('x-forwarded-proto') ?? 'http'
  const baseUrl = `${proto}://${host}`

  const catalog = buildApiCatalog()

  // Filter routes relevant to Booking App and Authentication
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

  const paths: Record<string, any> = {}

  for (const api of bookingApis) {
    const openApiPath = api.path.replace(/\{([^}]+)\}/g, '{$1}')
    if (!paths[openApiPath]) {
      paths[openApiPath] = {}
    }

    const authInfo = getApiAuth(api.path, api.auth)
    const methodLower = api.method.toLowerCase()

    const parameters: any[] = []

    // Path parameters
    const matches = Array.from(api.path.matchAll(/\{([^}]+)\}/g))
    for (const m of matches) {
      parameters.push({
        name: m[1],
        in: 'path',
        required: true,
        schema: { type: 'string' },
        description: `Path parameter: ${m[1]}`,
      })
    }

    // Query parameters
    if (api.query?.length) {
      for (const q of api.query) {
        parameters.push({
          name: q.name,
          in: 'query',
          required: false,
          schema: { type: q.type || 'string' },
          example: q.example,
          description: q.description,
        })
      }
    }

    const operation: any = {
      tags: [api.group || 'Booking App'],
      summary: api.description || `${api.method} ${api.path}`,
      description: `${api.description}\n\n**Authentication:** ${authInfo.label}`,
      parameters: parameters.length ? parameters : undefined,
      responses: {
        '200': {
          description: 'Successful Response',
          content: {
            'application/json': {
              schema: { type: 'object' },
              example: api.responseExample || { success: true, data: {} },
            },
          },
        },
        '400': { description: 'Bad Request / Validation Error' },
        '401': { description: 'Unauthorized / Missing or Invalid Token' },
        '403': { description: 'Forbidden / Account Suspended or Inactive' },
        '500': { description: 'Internal Server Error' },
      },
    }

    // Security definition
    if (api.auth) {
      if (String(authInfo.kind) === 'patient-bearer' || api.path.includes('/api/v1/patient')) {
        operation.security = [{ PatientBearerAuth: [] }]
      } else if (authInfo.cookie) {
        operation.security = [{ SessionCookieAuth: [] }]
      }
    }

    // Request body
    if (['post', 'put', 'patch'].includes(methodLower)) {
      if (api.bodyExample && api.bodyType === 'multipart') {
        operation.requestBody = {
          content: {
            'multipart/form-data': {
              schema: { type: 'object' },
            },
          },
        }
      } else if (api.bodyExample) {
        operation.requestBody = {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object' },
              example: api.bodyExample,
            },
          },
        }
      }
    }

    paths[openApiPath][methodLower] = operation
  }

  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'Appstromed — SaaS Booking App API (স্যাস বুকিং অ্যাপ এপিআই)',
      version: '1.0.0',
      description:
        'Complete REST & JSON API specification for the Hospital SaaS Booking Application. ' +
        'Includes Hospital / Tenant lookup & branding, Patient authentication & token lifecycle, ' +
        'Staff session authentication, and all 15 Booking App core modules.',
      contact: {
        name: 'Appstromed SaaS Team',
        email: 'patientdesk@lordshealthcare.org',
      },
    },
    servers: [
      {
        url: baseUrl,
        description: 'Current Environment Server',
      },
      {
        url: 'http://127.0.0.1:3000',
        description: 'Localhost Development Server',
      },
      {
        url: 'https://appstromed-saas-three.vercel.app',
        description: 'Production Live Server (Vercel)',
      },
    ],
    components: {
      securitySchemes: {
        PatientBearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description:
            'JWT access token returned by POST /api/v1/patient-auth/signin or signup. Send as Authorization: Bearer <token>',
        },
        SessionCookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: 'session',
          description: 'Staff admin HTTP-only session cookie minted by POST /api/auth/login.',
        },
      },
    },
    paths,
  }

  return NextResponse.json(spec, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Content-Type': 'application/json; charset=utf-8',
    },
  })
}
