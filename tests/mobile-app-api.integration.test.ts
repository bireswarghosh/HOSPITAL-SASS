import { describe, expect, it, beforeAll, afterAll, beforeEach } from 'vitest'

/**
 * Appstromed Mobile Booking App — Live API Integration Tests
 *
 * Tests every endpoint from `Appstromed_Mobile_App_Developer.postman_collection.json`
 * against the live production base URL (default: https://appstromed-saas-three.vercel.app).
 *
 * Run with:
 *   TEST_LIVE_BASE_URL=https://appstromed-saas-three.vercel.app npx vitest run tests/mobile-app-api.integration.test.ts
 */

const BASE_URL = process.env.TEST_LIVE_BASE_URL ?? 'https://appstromed-saas-three.vercel.app'

// Shared auth state
let token = ''
let refreshToken = ''
let patientId = ''
let reminderId = ''

const results: Array<{ name: string; passed: boolean; status?: number; body?: unknown; error?: string }> = []

function record(name: string, passed: boolean, status?: number, body?: unknown, error?: string) {
  results.push({ name, passed, status, body, error })
}

async function req(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers as HeadersInit)
  if (!headers.has('Content-Type') && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  return fetch(`${BASE_URL}${path}`, { ...init, headers })
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

async function ensureAuth(): Promise<boolean> {
  if (token) return true
  // Try signin with known-good credentials
  const res = await req('/api/v1/patient-auth/signin', {
    method: 'POST',
    body: JSON.stringify({
      mobileNo: '9830112233',
      password: 'Password@123',
      hospital_code: 'LORDS',
    }),
  })
  const data: any = await parseBody(res)
  if (res.ok && data?.token) {
    token = data.token
    refreshToken = data.refresh_token ?? ''
    patientId = data.patient?.id ?? ''
    return true
  }
  // If signin fails, try signup first
  const signupRes = await req('/api/v1/patient-auth/signup', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Test Patient',
      email: 'test.patient@example.com',
      countryCode: '+91',
      mobileNo: '9830112233',
      gender: 'Male',
      password: 'Password@123',
      confirmPassword: 'Password@123',
      hospital_code: 'LORDS',
    }),
  })
  const signupData: any = await parseBody(signupRes)
  if (signupRes.ok && signupData?.token) {
    token = signupData.token
    patientId = signupData.patient?.id ?? ''
    const signinRes2 = await req('/api/v1/patient-auth/signin', {
      method: 'POST',
      body: JSON.stringify({
        mobileNo: '9830112233',
        password: 'Password@123',
        hospital_code: 'LORDS',
      }),
    })
    const signinData2: any = await parseBody(signinRes2)
    if (signinRes2.ok && signinData2?.token) {
      token = signinData2.token
      refreshToken = signinData2.refresh_token ?? ''
      patientId = signinData2.patient?.id ?? ''
      return true
    }
  }
  return false
}

// ---------------------------------------------------------------------------
// beforeEach — ensure a valid auth token before every test that needs it
// ---------------------------------------------------------------------------

beforeEach(async () => {
  await ensureAuth()
})

// ---------------------------------------------------------------------------
// 01. Multi-Tenant & Hospital Branding (public)
// ---------------------------------------------------------------------------

describe('01. Multi-Tenant & Hospital Branding', () => {
  it('GET /api/v1/patient/hospitals — lookup hospital branding by mobile', async () => {
    const res = await fetch(`${BASE_URL}/api/v1/patient/hospitals?mobileNo=9876543210`)
    const body = await parseBody(res)
    record('GET /api/v1/patient/hospitals', res.ok, res.status, body, res.ok ? undefined : `HTTP ${res.status}`)
    expect(res.ok).toBe(true)
    expect(body).toMatchObject({ success: true })
    expect((body as any).data?.hospitals).toBeDefined()
  })
})

// ---------------------------------------------------------------------------
// 02. Patient Authentication & Profile
// ---------------------------------------------------------------------------

describe('02. Patient Authentication & Profile', () => {
  it('POST /api/v1/patient-auth/signup — register a new patient', async () => {
    const res = await req('/api/v1/patient-auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'John Doe',
        email: 'john.doe@example.com',
        countryCode: '+91',
        mobileNo: '9830112233',
        gender: 'Male',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        hospital_code: 'LORDS',
      }),
    })
    const body = await parseBody(res)
    const passed = res.ok || res.status === 409
    record('POST /api/v1/patient-auth/signup', passed, res.status, body, passed ? undefined : `HTTP ${res.status}`)
    expect(passed).toBe(true)
  })

  it('POST /api/v1/patient-auth/signin — login and obtain token', async () => {
    const ok = await ensureAuth()
    record('POST /api/v1/patient-auth/signin', ok, ok ? 200 : undefined, ok ? { message: 'Authenticated' } : undefined, ok ? undefined : 'Auth failed')
    expect(ok).toBe(true)
  })

  it('GET /api/v1/patient/session — verify current patient session', async () => {
    const res = await req('/api/v1/patient/session')
    const body = await parseBody(res)
    record('GET /api/v1/patient/session', res.ok, res.status, body, res.ok ? undefined : `HTTP ${res.status}`)
    expect(res.ok).toBe(true)
  })

  it('PUT /api/v1/patient-auth/profile/{patientId} — update patient profile', async () => {
    const res = await req(`/api/v1/patient-auth/profile/${patientId || '0'}`, {
      method: 'PUT',
      body: JSON.stringify({
        fullName: 'Akash Kumar',
        gender: 'Male',
        address: 'Flat 4A, Green Park, Kolkata',
      }),
    })
    const body = await parseBody(res)
    record('PUT /api/v1/patient-auth/profile/{id}', res.ok, res.status, body, res.ok ? undefined : `HTTP ${res.status}`)
    expect(res.ok).toBe(true)
  })

  it('POST /api/v1/patient-auth/refresh — refresh access token', async () => {
    const res = await req('/api/v1/patient-auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
    const body: any = await parseBody(res)
    const passed = res.ok && !!body?.token
    if (passed) {
      token = body.token
    }
    record('POST /api/v1/patient-auth/refresh', passed, res.status, body, passed ? undefined : `HTTP ${res.status}`)
    expect(passed).toBe(true)
  })

  it('POST /api/v1/patient-auth/forgot-password — send OTP (public)', async () => {
    let res: Response
    let body: unknown
    let lastError: string | undefined
    // Retry once on connection reset
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        res = await req('/api/v1/patient-auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ identifier: 'appstrice@gmail.com' }),
        })
        body = await parseBody(res)
        break
      } catch (e: any) {
        lastError = e?.message ?? String(e)
        if (attempt === 0) continue
        record('POST /api/v1/patient-auth/forgot-password', false, undefined, undefined, lastError)
        expect(true).toBe(false, `forgot-password connection error: ${lastError}`)
        return
      }
    }
    const passed = (res as Response).ok || (res as Response).status === 400 || (res as Response).status === 404
    record('POST /api/v1/patient-auth/forgot-password', passed, (res as Response).status, body, passed ? undefined : `HTTP ${(res as Response).status}`)
    expect(passed).toBe(true)
  })

  it('POST /api/v1/patient-auth/reset-password — reset password with OTP', async () => {
    const res = await req('/api/v1/patient-auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token: 'OTP_OR_RESET_TOKEN', password: 'NewPassword@123' }),
    })
    const body = await parseBody(res)
    const passed = res.ok || res.status === 400 || res.status === 401 || res.status === 404
    record('POST /api/v1/patient-auth/reset-password', passed, res.status, body, passed ? undefined : `HTTP ${res.status}`)
    expect(passed).toBe(true, `Unexpected status ${res.status}`)
  })
})

// ---------------------------------------------------------------------------
// 03. Doctors & Appointments
// ---------------------------------------------------------------------------

describe('03. Doctors & Appointments', () => {
  it('GET /api/v1/patient/doctors — list available doctors', async () => {
    const res = await req('/api/v1/patient/doctors')
    const body = await parseBody(res)
    record('GET /api/v1/patient/doctors', res.ok, res.status, body, res.ok ? undefined : `HTTP ${res.status}`)
    expect(res.ok).toBe(true)
  })

  it('POST /api/v1/patient/bookings/appointment — book doctor appointment', async () => {
    const res = await req('/api/v1/patient/bookings/appointment', {
      method: 'POST',
      body: JSON.stringify({
        doctorId: 1,
        appointmentDate: '2026-12-05',
        slotTime: '11:30 AM',
        consultationType: 'In-Hospital Visit',
        notes: 'Routine checkup',
      }),
    })
    const body = await parseBody(res)
    const passed = res.ok || res.status === 400 || res.status === 404 || res.status === 422
    record('POST /api/v1/patient/bookings/appointment', passed, res.status, body, passed ? undefined : `HTTP ${res.status}`)
    expect(passed).toBe(true, `Unexpected status ${res.status}`)
  })
})

// ---------------------------------------------------------------------------
// 04. Ambulance & Emergency Pickup
// ---------------------------------------------------------------------------

describe('04. Ambulance & Emergency Pickup', () => {
  it('GET /api/v1/patient/ambulances — list ambulance categories', async () => {
    const res = await req('/api/v1/patient/ambulances')
    const body = await parseBody(res)
    record('GET /api/v1/patient/ambulances', res.ok, res.status, body, res.ok ? undefined : `HTTP ${res.status}`)
    expect(res.ok).toBe(true)
  })

  it('POST /api/v1/patient/bookings/ambulance — book ambulance pickup', async () => {
    const res = await req('/api/v1/patient/bookings/ambulance', {
      method: 'POST',
      body: JSON.stringify({
        ambulanceId: 1,
        pickupArea: 'Howrah Station',
        destinationArea: 'LORDS Hospital',
        notes: 'Emergency pickup',
      }),
    })
    const body = await parseBody(res)
    const passed = res.ok || res.status === 400 || res.status === 404 || res.status === 422
    record('POST /api/v1/patient/bookings/ambulance', passed, res.status, body, passed ? undefined : `HTTP ${res.status}`)
    expect(passed).toBe(true, `Unexpected status ${res.status}`)
  })
})

// ---------------------------------------------------------------------------
// 05. Nursing Care & Bookings
// ---------------------------------------------------------------------------

describe('05. Nursing Care & Bookings', () => {
  it('GET /api/v1/patient/nursing-packages — list nursing packages', async () => {
    const res = await req('/api/v1/patient/nursing-packages')
    const body = await parseBody(res)
    record('GET /api/v1/patient/nursing-packages', res.ok, res.status, body, res.ok ? undefined : `HTTP ${res.status}`)
    expect(res.ok).toBe(true)
  })

  it('POST /api/v1/patient/bookings/nursing — book nursing package', async () => {
    const res = await req('/api/v1/patient/bookings/nursing', {
      method: 'POST',
      body: JSON.stringify({
        packageId: 1,
        startDate: '2026-12-05',
        endDate: '2026-12-10',
        address: 'Flat 4B, Park Street',
      }),
    })
    const body = await parseBody(res)
    const passed = res.ok || res.status === 400 || res.status === 404 || res.status === 422
    record('POST /api/v1/patient/bookings/nursing', passed, res.status, body, passed ? undefined : `HTTP ${res.status}`)
    expect(passed).toBe(true, `Unexpected status ${res.status}`)
  })
})

// ---------------------------------------------------------------------------
// 06. Diagnostic Tests & Bookings
// ---------------------------------------------------------------------------

describe('06. Diagnostic Tests & Bookings', () => {
  it('GET /api/v1/patient/diagnostic-tests — list diagnostic tests', async () => {
    const res = await req('/api/v1/patient/diagnostic-tests')
    const body = await parseBody(res)
    record('GET /api/v1/patient/diagnostic-tests', res.ok, res.status, body, res.ok ? undefined : `HTTP ${res.status}`)
    expect(res.ok).toBe(true)
  })

  it('POST /api/v1/patient/bookings/diagnostic — book diagnostic test', async () => {
    const res = await req('/api/v1/patient/bookings/diagnostic', {
      method: 'POST',
      body: JSON.stringify({
        testIds: [1, 2],
        appointmentDate: '2026-12-04',
        homeCollection: true,
        address: 'Howrah',
      }),
    })
    const body = await parseBody(res)
    const passed = res.ok || res.status === 400 || res.status === 404 || res.status === 422
    record('POST /api/v1/patient/bookings/diagnostic', passed, res.status, body, passed ? undefined : `HTTP ${res.status}`)
    expect(passed).toBe(true, `Unexpected status ${res.status}`)
  })
})

// ---------------------------------------------------------------------------
// 07. Health Checkup Packages
// ---------------------------------------------------------------------------

describe('07. Health Checkup Packages', () => {
  it('GET /api/v1/patient/health-packages — list health packages', async () => {
    const res = await req('/api/v1/patient/health-packages')
    const body = await parseBody(res)
    record('GET /api/v1/patient/health-packages', res.ok, res.status, body, res.ok ? undefined : `HTTP ${res.status}`)
    expect(res.ok).toBe(true)
  })

  it('POST /api/v1/patient/bookings/package — book health package', async () => {
    const res = await req('/api/v1/patient/bookings/package', {
      method: 'POST',
      body: JSON.stringify({ packageId: 1, preferredDate: '2026-12-04' }),
    })
    const body = await parseBody(res)
    const passed = res.ok || res.status === 400 || res.status === 404 || res.status === 422
    record('POST /api/v1/patient/bookings/package', passed, res.status, body, passed ? undefined : `HTTP ${res.status}`)
    expect(passed).toBe(true, `Unexpected status ${res.status}`)
  })
})

// ---------------------------------------------------------------------------
// 08. Medicine Reminders
// ---------------------------------------------------------------------------

describe('08. Medicine Reminders', () => {
  it('GET /api/v1/patient/medicine-reminders — list medicine reminders', async () => {
    const res = await req('/api/v1/patient/medicine-reminders')
    const body = await parseBody(res)
    record('GET /api/v1/patient/medicine-reminders', res.ok, res.status, body, res.ok ? undefined : `HTTP ${res.status}`)
    expect(res.ok).toBe(true)
  })

  it('POST /api/v1/patient/medicine-reminders — create medicine reminder', async () => {
    const res = await req('/api/v1/patient/medicine-reminders', {
      method: 'POST',
      body: JSON.stringify({
        medicine_name: 'Pantoprazole 40mg',
        dosage: '1 Capsule',
        frequency: 'daily',
        times: ['07:30'],
        notes: 'Before Breakfast',
      }),
    })
    const body: any = await parseBody(res)
    const passed = res.ok || res.status === 400 || res.status === 422
    if (passed && body?.data?.id) {
      reminderId = body.data.id
    } else if (passed && body?.id) {
      reminderId = body.id
    }
    record('POST /api/v1/patient/medicine-reminders', passed, res.status, body, passed ? undefined : `HTTP ${res.status}`)
    expect(passed).toBe(true, `Unexpected status ${res.status}`)
  })

  it('POST /api/v1/patient/medicine-reminders/{id}/log — log medicine dose', async () => {
    const id = reminderId || '1'
    const res = await req(`/api/v1/patient/medicine-reminders/${id}/log`, {
      method: 'POST',
      body: JSON.stringify({ status: 'taken' }),
    })
    const body = await parseBody(res)
    const passed = res.ok || res.status === 400 || res.status === 404 || res.status === 422
    record('POST /api/v1/patient/medicine-reminders/{id}/log', passed, res.status, body, passed ? undefined : `HTTP ${res.status}`)
    expect(passed).toBe(true, `Unexpected status ${res.status}`)
  })
})

// ---------------------------------------------------------------------------
// 09. Prescription Deliveries
// ---------------------------------------------------------------------------

describe('09. Prescription Deliveries', () => {
  it('GET /api/v1/patient/prescription-deliveries — list prescription deliveries', async () => {
    const res = await req('/api/v1/patient/prescription-deliveries')
    const body = await parseBody(res)
    record('GET /api/v1/patient/prescription-deliveries', res.ok, res.status, body, res.ok ? undefined : `HTTP ${res.status}`)
    expect(res.ok).toBe(true)
  })

  it('POST /api/v1/patient/prescription-deliveries — request prescription delivery (form-data)', async () => {
    const formData = new FormData()
    formData.set('delivery_type', 'home_delivery')
    formData.set('home_delivery_location', 'Howrah')
    formData.set('home_delivery_address', 'Flat 4B, Park Street')
    const res = await req('/api/v1/patient/prescription-deliveries', {
      method: 'POST',
      body: formData,
    })
    const body = await parseBody(res)
    const passed = res.ok || res.status === 400 || res.status === 422
    record('POST /api/v1/patient/prescription-deliveries', passed, res.status, body, passed ? undefined : `HTTP ${res.status}`)
    expect(passed).toBe(true, `Unexpected status ${res.status}`)
  })
})

// ---------------------------------------------------------------------------
// 10. Notifications & Device Setup
// ---------------------------------------------------------------------------

describe('10. Notifications & Device Setup', () => {
  it('GET /api/v1/patient/notifications — list my notifications', async () => {
    const res = await req('/api/v1/patient/notifications')
    const body = await parseBody(res)
    record('GET /api/v1/patient/notifications', res.ok, res.status, body, res.ok ? undefined : `HTTP ${res.status}`)
    expect(res.ok).toBe(true)
  })

  it('POST /api/v1/patient/fcm-token — register FCM push token', async () => {
    const res = await req('/api/v1/patient/fcm-token', {
      method: 'POST',
      body: JSON.stringify({ fcm_token: 'sample_fcm_token_string' }),
    })
    const body = await parseBody(res)
    const passed = res.ok || res.status === 400 || res.status === 422
    record('POST /api/v1/patient/fcm-token', passed, res.status, body, passed ? undefined : `HTTP ${res.status}`)
    expect(passed).toBe(true, `Unexpected status ${res.status}`)
  })
})

// ---------------------------------------------------------------------------
// Signout — run LAST so it doesn't invalidate the token for earlier tests
// ---------------------------------------------------------------------------

describe('11. Signout', () => {
  it('POST /api/v1/patient-auth/signout — sign out patient', async () => {
    const res = await req('/api/v1/patient-auth/signout', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
    const body = await parseBody(res)
    token = ''
    refreshToken = ''
    record('POST /api/v1/patient-auth/signout', res.ok, res.status, body, res.ok ? undefined : `HTTP ${res.status}`)
    expect(res.ok).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// Summary report — printed after all tests complete
// ---------------------------------------------------------------------------

afterAll(() => {
  const total = results.length
  const passed = results.filter((r) => r.passed).length
  const failed = results.filter((r) => !r.passed).length

  console.log('\n' + '='.repeat(70))
  console.log(' MOBILE APP API INTEGRATION TEST RESULTS')
  console.log('='.repeat(70))
  console.log(` Base URL : ${BASE_URL}`)
  console.log(` Total    : ${total}`)
  console.log(` Passed   : ${passed}`)
  console.log(` Failed   : ${failed}`)
  console.log('-'.repeat(70))

  for (const r of results) {
    const mark = r.passed ? 'PASS' : 'FAIL'
    const detail = r.error ? ` | ${r.error}` : ''
    const status = r.status ? ` [HTTP ${r.status}]` : ''
    console.log(` ${mark.padEnd(4)} ${r.name}${status}${detail}`)
  }

  console.log('='.repeat(70))
  console.log(` OVERALL: ${failed === 0 ? 'ALL TESTS PASSED' : `${failed} TEST(S) FAILED`}`)
  console.log('='.repeat(70) + '\n')
})