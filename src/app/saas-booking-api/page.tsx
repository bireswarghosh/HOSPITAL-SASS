import { headers } from 'next/headers'
import SwaggerClient, { type ApiEndpoint } from '@/components/saas-booking-api/swagger-client'
import { buildApiCatalog } from '@/lib/api-catalog.server'
import { prisma } from '@/lib/prisma'
import { hospitalLogoUrl } from '@/lib/hospital-logo'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'SaaS Booking App API Console & Swagger Docs | Appstromed',
  description: 'Interactive Swagger UI & Live API test runner for the Hospital SaaS Booking Application.',
}

export default async function SaasBookingApiPage() {
  const headerStore = await headers()
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host') ?? 'localhost:3000'
  const proto = headerStore.get('x-forwarded-proto') ?? 'http'
  const baseUrl = `${proto}://${host}`

  // Fetch hospital branding
  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: 2 },
    select: {
      hospital_id: true,
      hospital_code: true,
      hospital_name: true,
      hospital_logo: true,
      address: true,
      city: true,
      phone: true,
      hospital_email: true,
    },
  })

  const logo = hospital ? await hospitalLogoUrl(hospital) : '/assets/lords.png'

  const hospitalInfo = {
    id: hospital?.hospital_id ?? 2,
    code: hospital?.hospital_code ?? 'LORDS',
    name: hospital?.hospital_name ?? 'LORDS HEALTH CARE (NURSING HOME)',
    logo: logo ?? '/assets/lords.png',
    address: hospital?.address ?? '13/3, Circular 2nd Bye Lane, Kona Expressway, Howrah - 711102',
    city: hospital?.city ?? 'Howrah',
    phone: hospital?.phone ?? '8272904444',
    email: hospital?.hospital_email ?? 'patientdesk@lordshealthcare.org',
  }

  // Build API catalog
  const catalog = buildApiCatalog()

  // Filter and format Booking App and Auth routes
  const relevantApis = catalog.entries.filter(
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

  const formattedApis: ApiEndpoint[] = relevantApis.map((a) => {
    let authType: 'patient-bearer' | 'session-cookie' | 'public' = 'public'
    if (a.auth) {
      if (a.path.includes('/api/v1/patient') || a.path.includes('/api/v1/booking')) {
        authType = 'patient-bearer'
      } else {
        authType = 'session-cookie'
      }
    }

    return {
      id: a.id,
      method: a.method,
      path: a.path,
      group: a.group,
      description: a.description || `${a.method} ${a.path}`,
      authRequired: a.auth,
      authType,
      params: Array.from(a.path.matchAll(/\{([^}]+)\}/g)).map((m) => ({
        name: m[1],
        type: 'string',
        example: '1',
        description: `Path parameter ${m[1]}`,
      })),
      query: (a.query || []).map((q) => ({
        name: q.name,
        type: q.type || 'string',
        example: String(q.example ?? ''),
        description: q.description || '',
      })),
      bodyExample: a.bodyExample,
      responseExample: a.responseExample,
    }
  })

  // Ensure crucial specific endpoints are present with crystal-clear descriptions
  const ensureList: Partial<ApiEndpoint>[] = [
    {
      id: 'get-hospitals-branding',
      method: 'GET',
      path: '/api/v1/patient/hospitals',
      group: '🏥 Hospital & Multi-Tenancy',
      description: 'Query hospital info, logo URL, name, and address by patient phone number for app launch & theming',
      authRequired: false,
      authType: 'public',
      query: [{ name: 'mobileNo', type: 'string', example: '9876543210', description: 'Patient 10-digit mobile number' }],
      responseExample: {
        success: true,
        data: {
          hospitals: [
            {
              id: 2,
              code: 'LORDS',
              name: 'LORDS HEALTH CARE (NURSING HOME)',
              logo: '/assets/lords.png',
              city: 'Howrah',
            },
          ],
        },
      },
    },
    {
      id: 'post-patient-signup',
      method: 'POST',
      path: '/api/v1/patient-auth/signup',
      group: '📱 Patient Auth & Tokens',
      description: 'Register a new patient account linked to hospital_code (LORDS). Returns 7-day JWT Bearer token.',
      authRequired: false,
      authType: 'public',
      bodyExample: {
        fullName: 'Akash Kumar',
        email: 'akash@example.com',
        countryCode: '+91',
        mobileNo: '9876543210',
        gender: 'Male',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        hospital_code: 'LORDS',
      },
      responseExample: {
        message: 'Signup successful. You are signed in.',
        token: 'eyJhbGciOiJIUzI1NiJ9...',
        patient: { id: 101, fullName: 'Akash Kumar', hospitalCode: 'LORDS' },
      },
    },
    {
      id: 'post-patient-signin',
      method: 'POST',
      path: '/api/v1/patient-auth/signin',
      group: '📱 Patient Auth & Tokens',
      description: 'Authenticate patient with mobile number, password and hospital_code (LORDS). Returns JWT Bearer token & Refresh Token.',
      authRequired: false,
      authType: 'public',
      bodyExample: {
        mobileNo: '9876543210',
        password: 'Password@123',
        hospital_code: 'LORDS',
      },
      responseExample: {
        message: 'Signin successful',
        token: 'eyJhbGciOiJIUzI1NiJ9...',
        token_type: 'Bearer',
        expires_in: 3600,
        patient: {
          id: 97,
          fullName: 'Akash',
          hospitalId: 2,
          hospitalCode: 'LORDS',
          hospital: { id: 2, name: 'LORDS HEALTH CARE', logo: '/assets/lords.png' },
        },
      },
    },
    {
      id: 'get-patient-session',
      method: 'GET',
      path: '/api/v1/patient/session',
      group: '📱 Patient Auth & Tokens',
      description: 'Get currently authenticated patient profile and hospital context via Authorization: Bearer <token>',
      authRequired: true,
      authType: 'patient-bearer',
      responseExample: {
        success: true,
        patient: {
          id: 97,
          fullName: 'Akash',
          hospital_id: 2,
          hospitalCode: 'LORDS',
          hospital: { id: 2, name: 'LORDS HEALTH CARE', logo: '/assets/lords.png' },
        },
      },
    },
    {
      id: 'post-patient-refresh',
      method: 'POST',
      path: '/api/v1/patient-auth/refresh',
      group: '📱 Patient Auth & Tokens',
      description: 'Renew expired JWT access token using the long-lived refresh_token without re-prompting password',
      authRequired: false,
      authType: 'public',
      bodyExample: { refresh_token: 'mIue28hG1s1UteVWYTKxgT_...' },
      responseExample: {
        token: 'eyJhbGciOiJIUzI1NiJ9...',
        access_token: 'eyJhbGciOiJIUzI1NiJ9...',
        refresh_token: 'new_refresh_token_...',
        expires_in: 3600,
      },
    },
    {
      id: 'post-patient-forgot-password',
      method: 'POST',
      path: '/api/v1/patient-auth/forgot-password',
      group: '📱 Patient Auth & Tokens',
      description: 'Send 6-digit OTP verification code to patient email/phone for password recovery',
      authRequired: false,
      authType: 'public',
      bodyExample: { identifier: 'appstrice@gmail.com' },
      responseExample: {
        success: true,
        message: 'Verification code sent.',
        destination: 'ap*******@gmail.com',
        expires_in: 600,
      },
    },
    {
      id: 'post-patient-signout',
      method: 'POST',
      path: '/api/v1/patient-auth/signout',
      group: '📱 Patient Auth & Tokens',
      description: 'Revoke active refresh token and end session',
      authRequired: false,
      authType: 'public',
      bodyExample: { refresh_token: 'wctbTRlu6bVpsAqUPLMys9...' },
      responseExample: { success: true, message: 'Signed out.', scope: 'token' },
    },
    {
      id: 'post-staff-login',
      method: 'POST',
      path: '/api/auth/login',
      group: '👨‍💼 Staff & Admin Auth',
      description: 'Hospital staff admin authentication (bireswar/bireswar). Mints session cookie for hospital_id = 2.',
      authRequired: false,
      authType: 'public',
      bodyExample: { username: 'bireswar', password: 'bireswar' },
      responseExample: {
        message: 'Login successful',
        userId: 48,
        userName: 'bireswar',
        hospital: { id: 2, slug: 'lords-health-care', name: 'LORDS HEALTH CARE' },
      },
    },
    {
      id: 'get-staff-me',
      method: 'GET',
      path: '/api/auth/me',
      group: '👨‍💼 Staff & Admin Auth',
      description: 'Verify active staff session cookie and read user details & tenant hospital info',
      authRequired: true,
      authType: 'session-cookie',
      responseExample: {
        user: { userId: 48, userName: 'bireswar', adminLevel: 1 },
        hospital: { id: 2, code: 'LORDS', name: 'LORDS HEALTH CARE' },
      },
    },
    {
      id: 'post-staff-logout',
      method: 'POST',
      path: '/api/auth/logout',
      group: '👨‍💼 Staff & Admin Auth',
      description: 'Clear staff session cookie and sign out admin user',
      authRequired: true,
      authType: 'session-cookie',
      responseExample: { message: 'Logout successful' },
    },
  ]

  // Merge custom high-priority items at the top
  const mergedMap = new Map<string, ApiEndpoint>()
  for (const item of ensureList) {
    if (item.id && item.path && item.method) {
      mergedMap.set(`${item.method} ${item.path}`, item as ApiEndpoint)
    }
  }
  for (const api of formattedApis) {
    const key = `${api.method} ${api.path}`
    if (!mergedMap.has(key)) {
      mergedMap.set(key, api)
    }
  }

  const allApis = Array.from(mergedMap.values())

  return (
    <SwaggerClient
      initialApis={allApis}
      initialBaseUrl={baseUrl}
      hospitalInfo={hospitalInfo}
    />
  )
}
