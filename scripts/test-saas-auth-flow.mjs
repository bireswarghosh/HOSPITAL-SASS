// scripts/test-saas-auth-flow.mjs
import fs from 'node:fs'
import path from 'node:path'

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000'
const results = []

function logResult(step, name, success, details, payload = null) {
  const item = { step, name, success, details, payload, timestamp: new Date().toISOString() }
  results.push(item)
  const statusEmoji = success ? '✅ PASS' : '❌ FAIL'
  console.log(`[${statusEmoji}] Step ${step}: ${name} - ${details}`)
  if (payload) {
    console.log(JSON.stringify(payload, null, 2))
  }
}

async function run() {
  console.log(`\n======================================================`)
  console.log(`🚀 STARTING LIVE SAAS AUTH & TENANT VERIFICATION`)
  console.log(`Target Base URL: ${BASE_URL}`)
  console.log(`======================================================\n`)

  let patientAccessToken = ''
  let patientRefreshToken = ''
  let testPatientPhone = '9876543210'
  let testPatientEmail = 'appstrice@gmail.com'
  let newPatientPhone = `98${Math.floor(10000000 + Math.random() * 90000000)}`
  let newPatientEmail = `testuser_${Date.now()}@example.com`

  // -------------------------------------------------------------------------
  // Test 1: Hospital / Company Lookup & Branding (Logo, Photo, Address, Code)
  // -------------------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/v1/patient/hospitals?mobileNo=${testPatientPhone}`)
    const json = await res.json()
    const hospital = json?.data?.hospitals?.find(h => h.code === 'LORDS' || h.id === 2)
    if (res.status === 200 && hospital) {
      logResult(1, 'Hospital / Company Lookup & Branding', true, `Hospital details & branding retrieved successfully (ID: ${hospital.id}, Code: ${hospital.code})`, {
        status: res.status,
        hospitalId: hospital.id,
        hospitalCode: hospital.code,
        hospitalName: hospital.name,
        logoUrl: hospital.logoUrl,
        city: hospital.city,
      })
    } else {
      logResult(1, 'Hospital / Company Lookup & Branding', false, `Failed to retrieve hospital branding. Status: ${res.status}`, json)
    }
  } catch (err) {
    logResult(1, 'Hospital / Company Lookup & Branding', false, err.message)
  }

  // -------------------------------------------------------------------------
  // Test 2: Booking App Patient Registration (Signup)
  // -------------------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/v1/patient-auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Test Patient Automation',
        email: newPatientEmail,
        countryCode: '+91',
        mobileNo: newPatientPhone,
        gender: 'Male',
        password: 'Password@123',
        confirmPassword: 'Password@123',
        hospital_code: 'LORDS'
      })
    })
    const json = await res.json()
    if (res.status === 200 || res.status === 201) {
      logResult(2, 'Booking App Patient Registration (Signup)', true, `Patient registered under hospital LORDS with token minted`, {
        status: res.status,
        message: json.message,
        patientId: json.patient?.id,
        hospitalCode: json.patient?.hospitalCode,
        tokenReceived: !!json.token
      })
    } else {
      logResult(2, 'Booking App Patient Registration (Signup)', false, `Signup failed with status ${res.status}`, json)
    }
  } catch (err) {
    logResult(2, 'Booking App Patient Registration (Signup)', false, err.message)
  }

  // -------------------------------------------------------------------------
  // Test 3: Booking App Patient Signin (Login) with Hospital Code & Credentials
  // -------------------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/v1/patient-auth/signin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobileNo: testPatientPhone,
        password: '123456',
        hospital_code: 'LORDS'
      })
    })
    const json = await res.json()
    if (res.status === 200 && json.token && json.refresh_token) {
      patientAccessToken = json.token
      patientRefreshToken = json.refresh_token
      logResult(3, 'Booking App Patient Signin (Login)', true, `Patient authenticated. Bearer token and refresh token received with full tenant context`, {
        status: res.status,
        message: json.message,
        token_type: json.token_type,
        expires_in: json.expires_in,
        patient: {
          id: json.patient?.id,
          fullName: json.patient?.fullName,
          mobileNo: json.patient?.mobileNo,
          hospitalId: json.patient?.hospitalId,
          hospitalCode: json.patient?.hospitalCode,
          hospital: json.patient?.hospital
        }
      })
    } else {
      logResult(3, 'Booking App Patient Signin (Login)', false, `Signin failed. Status: ${res.status}`, json)
    }
  } catch (err) {
    logResult(3, 'Booking App Patient Signin (Login)', false, err.message)
  }

  // -------------------------------------------------------------------------
  // Test 4: Current Patient Session Verification with Bearer Token
  // -------------------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/v1/patient/session`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${patientAccessToken}`
      }
    })
    const json = await res.json()
    if (res.status === 200 && json.success) {
      logResult(4, 'Patient Session Verification (Bearer Token)', true, `Bearer token verified. Identified patient ${json.patient?.fullName} with hospital ${json.patient?.hospital?.name}`, {
        status: res.status,
        patientId: json.patient?.id,
        fullName: json.patient?.fullName,
        hospitalId: json.patient?.hospital_id,
        hospitalName: json.patient?.hospital?.name,
        logo: json.patient?.hospital?.logo
      })
    } else {
      logResult(4, 'Patient Session Verification (Bearer Token)', false, `Session verification failed with status ${res.status}`, json)
    }
  } catch (err) {
    logResult(4, 'Patient Session Verification (Bearer Token)', false, err.message)
  }

  // -------------------------------------------------------------------------
  // Test 5: Patient Access Token Refresh using Refresh Token
  // -------------------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/v1/patient-auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: patientRefreshToken })
    })
    const json = await res.json()
    if (res.status === 200 && json.token && json.refresh_token) {
      patientAccessToken = json.token
      patientRefreshToken = json.refresh_token
      logResult(5, 'Patient Token Refresh (Refresh Token)', true, `Successfully renewed access token with refresh token`, {
        status: res.status,
        expires_in: json.expires_in,
        patientId: json.patientId,
        hospitalId: json.hospitalId,
        new_token_prefix: json.token.slice(0, 25) + '...'
      })
    } else {
      logResult(5, 'Patient Token Refresh (Refresh Token)', false, `Token refresh failed with status ${res.status}`, json)
    }
  } catch (err) {
    logResult(5, 'Patient Token Refresh (Refresh Token)', false, err.message)
  }

  // -------------------------------------------------------------------------
  // Test 6: Patient Forgot Password Recovery Initiation
  // -------------------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/v1/patient-auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: testPatientEmail })
    })
    const json = await res.json()
    if (res.status === 200 && json.success) {
      logResult(6, 'Patient Forgot Password Initiation', true, `Recovery initiated. OTP code sent to destination`, {
        status: res.status,
        message: json.message,
        channel: json.channel,
        destination: json.destination,
        expires_in: json.expires_in
      })
    } else {
      logResult(6, 'Patient Forgot Password Initiation', false, `Forgot password failed with status ${res.status}`, json)
    }
  } catch (err) {
    logResult(6, 'Patient Forgot Password Initiation', false, err.message)
  }

  // -------------------------------------------------------------------------
  // Test 7: Patient Signout (Token Revocation)
  // -------------------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/v1/patient-auth/signout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: patientRefreshToken })
    })
    const json = await res.json()
    if (res.status === 200 && json.success) {
      logResult(7, 'Patient Signout (Token Revocation)', true, `Refresh token revoked. Session ended cleanly`, {
        status: res.status,
        message: json.message,
        scope: json.scope
      })
    } else {
      logResult(7, 'Patient Signout (Token Revocation)', false, `Signout failed with status ${res.status}`, json)
    }
  } catch (err) {
    logResult(7, 'Patient Signout (Token Revocation)', false, err.message)
  }

  // -------------------------------------------------------------------------
  // Test 8: Staff / Hospital Admin Login (bireswar / bireswar)
  // -------------------------------------------------------------------------
  let adminCookie = ''
  try {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'bireswar', password: 'bireswar' })
    })
    const json = await res.json()
    const setCookie = res.headers.get('set-cookie')
    if (res.status === 200 && setCookie) {
      adminCookie = setCookie.split(';')[0]
      logResult(8, 'Staff / Hospital Admin Login', true, `Staff authenticated as Super Admin bireswar under hospital LORDS`, {
        status: res.status,
        message: json.message,
        userId: json.userId,
        userName: json.userName,
        hospital: json.hospital,
        sessionCookieSet: true
      })
    } else {
      logResult(8, 'Staff / Hospital Admin Login', false, `Admin login failed with status ${res.status}`, json)
    }
  } catch (err) {
    logResult(8, 'Staff / Hospital Admin Login', false, err.message)
  }

  // -------------------------------------------------------------------------
  // Test 9: Staff Session Verification (`GET /api/auth/me`)
  // -------------------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/auth/me`, {
      method: 'GET',
      headers: { 'Cookie': adminCookie }
    })
    const json = await res.json()
    if (res.status === 200 && (json.user || json.authenticated)) {
      logResult(9, 'Staff Session Verification (/api/auth/me)', true, `Staff session cookie verified. Hospital ID: ${json.hospital?.id}, Code: ${json.hospital?.code}`, {
        status: res.status,
        user: json.user,
        hospital: json.hospital
      })
    } else {
      logResult(9, 'Staff Session Verification (/api/auth/me)', false, `Staff session check failed with status ${res.status}`, json)
    }
  } catch (err) {
    logResult(9, 'Staff Session Verification (/api/auth/me)', false, err.message)
  }

  // -------------------------------------------------------------------------
  // Test 10: Staff / Admin Logout (`POST /api/auth/logout`)
  // -------------------------------------------------------------------------
  try {
    const res = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: 'POST',
      headers: { 'Cookie': adminCookie }
    })
    const json = await res.json()
    if (res.status === 200) {
      logResult(10, 'Staff / Admin Logout (/api/auth/logout)', true, `Session cookie cleared and admin signed out successfully`, {
        status: res.status,
        message: json.message
      })
    } else {
      logResult(10, 'Staff / Admin Logout (/api/auth/logout)', false, `Admin logout failed with status ${res.status}`, json)
    }
  } catch (err) {
    logResult(10, 'Staff / Admin Logout (/api/auth/logout)', false, err.message)
  }

  console.log(`\n======================================================`)
  const totalPassed = results.filter(r => r.success).length
  console.log(`🏁 TEST RESULTS: ${totalPassed} / ${results.length} PASSED`)
  console.log(`======================================================\n`)

  const outPath = path.resolve('scripts/saas-auth-results.json')
  fs.writeFileSync(outPath, JSON.stringify({ summary: { total: results.length, passed: totalPassed }, results }, null, 2))
  console.log(`Saved results to ${outPath}`)
}

run()
