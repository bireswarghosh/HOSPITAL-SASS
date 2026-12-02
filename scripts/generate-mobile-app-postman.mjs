import fs from 'node:fs';
import path from 'node:path';

const mobileCollection = {
  info: {
    _postman_id: "appstromed-mobile-app-developer-collection-en",
    name: "Appstromed — Mobile Booking App API Collection (English)",
    description: `### Appstromed SaaS Booking App — Mobile Developer API Collection
This Postman collection is designed specifically for **Mobile App Developers** (Flutter / React Native / iOS / Android).
It includes only **Patient-facing & Mobile App endpoints** (Hospital Branding, Patient Auth, Doctors, Ambulances, Nursing, Diagnostics, Health Packages, Medicine Reminders, Prescription Delivery, Notifications).

#### Quick Start:
1. Import this JSON file into Postman.
2. Default \`baseUrl\` is \`https://appstromed-saas-three.vercel.app\` (change to \`http://127.0.0.1:3000\` for local testing).
3. Run **02. Patient Authentication > Signin** (or **Signup**). The test script automatically saves \`{{token}}\` and \`{{refreshToken}}\` for all subsequent requests.`,
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  variable: [
    { key: "baseUrl", value: "https://appstromed-saas-three.vercel.app", type: "string" },
    { key: "token", value: "", type: "string" },
    { key: "refreshToken", value: "", type: "string" },
    { key: "hospitalCode", value: "LORDS", type: "string" },
    { key: "patientId", value: "97", type: "string" },
    { key: "reminderId", value: "1", type: "string" }
  ],
  item: [
    {
      name: "01. Multi-Tenant & Hospital Branding",
      description: "Fetch hospital branding (logo, name, hospital_code, city) before login/signup.",
      item: [
        {
          name: "GET - Lookup Hospital Branding by Mobile",
          request: {
            method: "GET",
            header: [],
            url: {
              raw: "{{baseUrl}}/api/v1/patient/hospitals?mobileNo=9876543210",
              host: ["{{baseUrl}}"],
              path: ["api", "v1", "patient", "hospitals"],
              query: [{ key: "mobileNo", value: "9876543210" }]
            },
            description: "Public endpoint. Returns the hospital list & branding assets for the given mobile number."
          }
        }
      ]
    },
    {
      name: "02. Patient Authentication & Profile",
      description: "Patient registration, login, session verification, profile update, token refresh, password recovery, and signout.",
      item: [
        {
          name: "POST - Patient Signup (Register)",
          event: [{
            listen: "test",
            script: {
              exec: [
                "if (pm.response.code === 201 || pm.response.code === 200) {",
                "    var j = pm.response.json();",
                "    if (j.token) pm.collectionVariables.set('token', j.token);",
                "    if (j.patient && j.patient.id) pm.collectionVariables.set('patientId', j.patient.id);",
                "}"
              ],
              type: "text/javascript"
            }
          }],
          request: {
            method: "POST",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                fullName: "John Doe",
                email: "john.doe@example.com",
                countryCode: "+91",
                mobileNo: "9830112233",
                gender: "Male",
                password: "Password@123",
                confirmPassword: "Password@123",
                hospital_code: "{{hospitalCode}}"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/v1/patient-auth/signup", host: ["{{baseUrl}}"], path: ["api", "v1", "patient-auth", "signup"] }
          }
        },
        {
          name: "POST - Patient Signin (Login)",
          event: [{
            listen: "test",
            script: {
              exec: [
                "if (pm.response.code === 200) {",
                "    var j = pm.response.json();",
                "    if (j.token) pm.collectionVariables.set('token', j.token);",
                "    if (j.refresh_token) pm.collectionVariables.set('refreshToken', j.refresh_token);",
                "    if (j.patient && j.patient.id) pm.collectionVariables.set('patientId', j.patient.id);",
                "}"
              ],
              type: "text/javascript"
            }
          }],
          request: {
            method: "POST",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                mobileNo: "9876543210",
                password: "Password@123",
                hospital_code: "{{hospitalCode}}"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/v1/patient-auth/signin", host: ["{{baseUrl}}"], path: ["api", "v1", "patient-auth", "signin"] }
          }
        },
        {
          name: "GET - Get Current Patient Session",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/session", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "session"] }
          }
        },
        {
          name: "PUT - Update Patient Profile",
          request: {
            method: "PUT",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }, { key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                fullName: "Akash Kumar",
                gender: "Male",
                address: "Flat 4A, Green Park, Kolkata"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/v1/patient-auth/profile/{{patientId}}", host: ["{{baseUrl}}"], path: ["api", "v1", "patient-auth", "profile", "{{patientId}}"] }
          }
        },
        {
          name: "POST - Refresh Access Token",
          request: {
            method: "POST",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify({ refresh_token: "{{refreshToken}}" }, null, 2), options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/api/v1/patient-auth/refresh", host: ["{{baseUrl}}"], path: ["api", "v1", "patient-auth", "refresh"] }
          }
        },
        {
          name: "POST - Forgot Password (Send OTP)",
          request: {
            method: "POST",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify({ identifier: "appstrice@gmail.com" }, null, 2), options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/api/v1/patient-auth/forgot-password", host: ["{{baseUrl}}"], path: ["api", "v1", "patient-auth", "forgot-password"] }
          }
        },
        {
          name: "POST - Reset Password",
          request: {
            method: "POST",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify({ token: "OTP_OR_RESET_TOKEN", password: "NewPassword@123" }, null, 2), options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/api/v1/patient-auth/reset-password", host: ["{{baseUrl}}"], path: ["api", "v1", "patient-auth", "reset-password"] }
          }
        },
        {
          name: "POST - Signout",
          request: {
            method: "POST",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }, { key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify({ refresh_token: "{{refreshToken}}" }, null, 2), options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/api/v1/patient-auth/signout", host: ["{{baseUrl}}"], path: ["api", "v1", "patient-auth", "signout"] }
          }
        }
      ]
    },
    {
      name: "03. Doctors & Appointments",
      item: [
        {
          name: "GET - List Available Doctors",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/doctors", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "doctors"] }
          }
        },
        {
          name: "POST - Book Doctor Appointment",
          request: {
            method: "POST",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }, { key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                doctorId: 1,
                appointmentDate: "2026-12-05",
                slotTime: "11:30 AM",
                consultationType: "In-Hospital Visit",
                notes: "Routine checkup"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/v1/patient/bookings/appointment", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "bookings", "appointment"] }
          }
        }
      ]
    },
    {
      name: "04. Ambulance & Emergency Pickup",
      item: [
        {
          name: "GET - List Ambulance Categories",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/ambulances", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "ambulances"] }
          }
        },
        {
          name: "POST - Book Ambulance Pickup",
          request: {
            method: "POST",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }, { key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                ambulanceId: 1,
                pickupArea: "Howrah Station",
                destinationArea: "LORDS Hospital",
                notes: "Emergency pickup"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/v1/patient/bookings/ambulance", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "bookings", "ambulance"] }
          }
        }
      ]
    },
    {
      name: "05. Nursing Care & Bookings",
      item: [
        {
          name: "GET - List Nursing Packages",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/nursing-packages", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "nursing-packages"] }
          }
        },
        {
          name: "POST - Book Nursing Package",
          request: {
            method: "POST",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }, { key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                packageId: 1,
                startDate: "2026-12-05",
                endDate: "2026-12-10",
                address: "Flat 4B, Park Street"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/v1/patient/bookings/nursing", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "bookings", "nursing"] }
          }
        }
      ]
    },
    {
      name: "06. Diagnostic Tests & Bookings",
      item: [
        {
          name: "GET - List Diagnostic Tests",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/diagnostic-tests", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "diagnostic-tests"] }
          }
        },
        {
          name: "POST - Book Diagnostic Test",
          request: {
            method: "POST",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }, { key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                testIds: [1, 2],
                appointmentDate: "2026-12-04",
                homeCollection: true,
                address: "Howrah"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/v1/patient/bookings/diagnostic", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "bookings", "diagnostic"] }
          }
        }
      ]
    },
    {
      name: "07. Health Checkup Packages",
      item: [
        {
          name: "GET - List Health Packages",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/health-packages", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "health-packages"] }
          }
        },
        {
          name: "POST - Book Health Package",
          request: {
            method: "POST",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }, { key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                packageId: 1,
                preferredDate: "2026-12-04"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/v1/patient/bookings/package", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "bookings", "package"] }
          }
        }
      ]
    },
    {
      name: "08. Medicine Reminders",
      item: [
        {
          name: "GET - List My Medicine Reminders",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/medicine-reminders", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "medicine-reminders"] }
          }
        },
        {
          name: "POST - Create Medicine Reminder",
          request: {
            method: "POST",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }, { key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                medicine_name: "Pantoprazole 40mg",
                dosage: "1 Capsule",
                frequency: "daily",
                times: ["07:30"],
                notes: "Before Breakfast"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/v1/patient/medicine-reminders", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "medicine-reminders"] }
          }
        },
        {
          name: "POST - Log Medicine Dose (Taken / Skipped)",
          request: {
            method: "POST",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }, { key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify({ status: "taken" }, null, 2), options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/api/v1/patient/medicine-reminders/{{reminderId}}/log", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "medicine-reminders", "{{reminderId}}", "log"] }
          }
        }
      ]
    },
    {
      name: "09. Prescription Deliveries",
      item: [
        {
          name: "GET - List My Prescription Deliveries",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/prescription-deliveries", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "prescription-deliveries"] }
          }
        },
        {
          name: "POST - Request Prescription Delivery",
          request: {
            method: "POST",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            body: {
              mode: "formdata",
              formdata: [
                { key: "delivery_type", value: "home_delivery", type: "text" },
                { key: "home_delivery_location", value: "Howrah", type: "text" },
                { key: "home_delivery_address", value: "Flat 4B, Park Street", type: "text" }
              ]
            },
            url: { raw: "{{baseUrl}}/api/v1/patient/prescription-deliveries", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "prescription-deliveries"] }
          }
        }
      ]
    },
    {
      name: "10. Notifications & Device Setup",
      item: [
        {
          name: "GET - List My Notifications",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/notifications", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "notifications"] }
          }
        },
        {
          name: "POST - Register FCM Push Token",
          request: {
            method: "POST",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }, { key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify({ fcm_token: "sample_fcm_token_string" }, null, 2), options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/api/v1/patient/fcm-token", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "fcm-token"] }
          }
        }
      ]
    }
  ]
};

const outPath = path.resolve(process.cwd(), 'Appstromed_Mobile_App_Developer.postman_collection.json');
fs.writeFileSync(outPath, JSON.stringify(mobileCollection, null, 2), 'utf8');
console.log('✅ Created Mobile App Developer Postman Collection:', outPath);
