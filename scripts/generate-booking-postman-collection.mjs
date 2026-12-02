import fs from 'node:fs';
import path from 'node:path';

const collection = {
  info: {
    _postman_id: "appstromed-saas-booking-collection-complete-crud-v3",
    name: "Appstromed — SaaS Booking App Full CRUD API Collection (Verified)",
    description: `### Appstromed SaaS Booking App — Verified Full-CRUD Postman Collection
এই কালেকশনে দুটি আলাদা Auth সিস্টেম সঠিকভাবে সাজানো আছে:
1. **Staff Admin Cookie Auth (\`/api/auth/login\`):** এডমিন পোর্টাল ও ড্যাশবোর্ডের সব রুট (Ambulance, Nursing, Packages, Generic Medicines, Patients, Pickup Requests, Settings) এই Cookie সেশন ব্যবহার করে। পোস্টম্যান অটোমেটিক কুকি সেভ করে নেয়।
2. **Patient Bearer JWT (\`/api/v1/patient-auth/signup\` ও \`signin\`):** মোবাইল অ্যাপের \`/api/v1/patient/...\` রুটগুলো এই \`Bearer {{token}}\` ব্যবহার করে।

#### 🚀 রান করার নিয়ম:
1. \`Run Collection\` এ ক্লিক করলে ওপর থেকে নিচে একের পর এক সব এপিআই অটোমেটিক চলবে এবং **POST** থেকে তৈরি হওয়া আইডিগুলো পরবর্তী **GET, PUT, PATCH, DELETE** রিকোয়েস্টে অটো-বসে যাবে!`,
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  variable: [
    { key: "baseUrl", value: "http://127.0.0.1:3000", type: "string" },
    { key: "token", value: "", type: "string" },
    { key: "refreshToken", value: "", type: "string" },
    { key: "hospitalCode", value: "LORDS", type: "string" },
    { key: "randomPhone", value: "9830112233", type: "string" },
    { key: "randomEmail", value: "rohan.test@example.com", type: "string" },
    { key: "createdAmbulanceId", value: "1", type: "string" },
    { key: "createdPickupId", value: "1", type: "string" },
    { key: "createdNursingId", value: "1", type: "string" },
    { key: "nursingPackageId", value: "1", type: "string" },
    { key: "createdNursingBookingId", value: "1", type: "string" },
    { key: "createdReminderId", value: "1", type: "string" },
    { key: "createdPackageId", value: "1", type: "string" },
    { key: "createdDeliveryId", value: "1", type: "string" },
    { key: "createdMedicineId", value: "1", type: "string" }
  ],
  item: [
    // 01. BRANDING
    {
      name: "01. Multi-Tenant & Branding",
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
            }
          }
        }
      ]
    },

    // 02. STAFF ADMIN LOGIN (MUST RUN FOR ADMIN PORTAL ROUTES)
    {
      name: "02. Staff Admin Auth (Sets Session Cookie)",
      item: [
        {
          name: "POST - Staff Admin Login (bireswar / bireswar)",
          request: {
            method: "POST",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({ username: "bireswar", password: "bireswar" }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/auth/login", host: ["{{baseUrl}}"], path: ["api", "auth", "login"] }
          }
        },
        {
          name: "GET - Verify Staff Admin Session (/api/auth/me)",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/auth/me", host: ["{{baseUrl}}"], path: ["api", "auth", "me"] }
          }
        }
      ]
    },

    // 03. PATIENT AUTHENTICATION (SETS BEARER TOKEN)
    {
      name: "03. Patient Authentication (Sets Bearer Token)",
      item: [
        {
          name: "POST - Patient Signup / Registration (User Create)",
          event: [
            {
              listen: "prerequest",
              script: {
                exec: [
                  "const ts = Date.now().toString();",
                  "pm.collectionVariables.set('randomPhone', '98' + ts.slice(-8));",
                  "pm.collectionVariables.set('randomEmail', 'user.' + ts + '@example.com');"
                ],
                type: "text/javascript"
              }
            },
            {
              listen: "test",
              script: {
                exec: [
                  "if (pm.response.code === 201 || pm.response.code === 200) {",
                  "    var json = pm.response.json();",
                  "    if (json.token) pm.collectionVariables.set('token', json.token);",
                  "    if (json.refresh_token) pm.collectionVariables.set('refreshToken', json.refresh_token);",
                  "}"
                ],
                type: "text/javascript"
              }
            }
          ],
          request: {
            method: "POST",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                fullName: "Rohan Das",
                email: "{{randomEmail}}",
                countryCode: "+91",
                mobileNo: "{{randomPhone}}",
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
          name: "POST - Patient Signin / Login",
          event: [{
            listen: "test",
            script: {
              exec: [
                "if (pm.response.code === 200) {",
                "    var json = pm.response.json();",
                "    if (json.token) pm.collectionVariables.set('token', json.token);",
                "    if (json.refresh_token) pm.collectionVariables.set('refreshToken', json.refresh_token);",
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
          name: "GET - Current Patient Session & Profile",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/session", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "session"] }
          }
        },
        {
          name: "PUT - Update Patient Profile Details",
          request: {
            method: "PUT",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }, { key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                fullName: "Akash Kumar Roy",
                gender: "Male",
                address: "Flat 4A, Green Park, Kolkata"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/v1/patient-auth/profile/97", host: ["{{baseUrl}}"], path: ["api", "v1", "patient-auth", "profile", "97"] }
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
        }
      ]
    },

    // 04. ALL PATIENT LIST (/Patient-list)
    {
      name: "04. All Patient List (/Patient-list)",
      item: [
        {
          name: "GET - All Patients List (Paginated & Search)",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/booking-patients?page=1&limit=25", host: ["{{baseUrl}}"], path: ["api", "booking-patients"], query: [{ key: "page", value: "1" }, { key: "limit", value: "25" }] }
          }
        },
        {
          name: "GET - Single Patient Details by ID",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/booking-patients/97", host: ["{{baseUrl}}"], path: ["api", "booking-patients", "97"] }
          }
        },
        {
          name: "PUT - Update Patient Details by ID",
          request: {
            method: "PUT",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                fullName: "Akash Kumar",
                email: "appstrice@gmail.com",
                mobileNo: "9876543210",
                gender: "Male"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/booking-patients/97", host: ["{{baseUrl}}"], path: ["api", "booking-patients", "97"] }
          }
        },
        {
          name: "PATCH - Toggle Patient Active Status",
          request: {
            method: "PATCH",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify({ status: "ACTIVE" }, null, 2), options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/api/booking-patients/97/status", host: ["{{baseUrl}}"], path: ["api", "booking-patients", "97", "status"] }
          }
        }
      ]
    },

    // 05. AMBULANCE CATEGORY (/ambulance-list)
    {
      name: "05. Ambulance Category (/ambulance-list)",
      item: [
        {
          name: "GET - List All Ambulances",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/ambulances", host: ["{{baseUrl}}"], path: ["api", "ambulances"] }
          }
        },
        {
          name: "POST - Create New Ambulance Category",
          event: [{
            listen: "test",
            script: {
              exec: [
                "var j = pm.response.json();",
                "if (j.ambulance && j.ambulance.id) pm.collectionVariables.set('createdAmbulanceId', j.ambulance.id);",
                "else if (j.id) pm.collectionVariables.set('createdAmbulanceId', j.id);"
              ],
              type: "text/javascript"
            }
          }],
          request: {
            method: "POST",
            header: [],
            body: {
              mode: "formdata",
              formdata: [{ key: "name", value: "Test Cardiac Mobile ICU", type: "text" }]
            },
            url: { raw: "{{baseUrl}}/api/ambulances", host: ["{{baseUrl}}"], path: ["api", "ambulances"] }
          }
        },
        {
          name: "GET - Single Ambulance by ID",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/ambulances/{{createdAmbulanceId}}", host: ["{{baseUrl}}"], path: ["api", "ambulances", "{{createdAmbulanceId}}"] }
          }
        },
        {
          name: "PUT - Update Ambulance Category by ID",
          request: {
            method: "PUT",
            header: [],
            body: {
              mode: "formdata",
              formdata: [{ key: "name", value: "Updated Cardiac Mobile ICU", type: "text" }]
            },
            url: { raw: "{{baseUrl}}/api/ambulances/{{createdAmbulanceId}}", host: ["{{baseUrl}}"], path: ["api", "ambulances", "{{createdAmbulanceId}}"] }
          }
        }
      ]
    },

    // 06. AMBULANCE BOOKING REQUESTS (/pickup-requests)
    {
      name: "06. Ambulance Booking Requests (/pickup-requests)",
      item: [
        {
          name: "GET - List Pickup Requests",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/pickup-requests?page=1&limit=25", host: ["{{baseUrl}}"], path: ["api", "pickup-requests"], query: [{ key: "page", value: "1" }, { key: "limit", value: "25" }] }
          }
        },
        {
          name: "POST - Create Emergency Pickup Request",
          event: [{
            listen: "test",
            script: {
              exec: [
                "var j = pm.response.json();",
                "if (j.pickupRequest && j.pickupRequest.id) pm.collectionVariables.set('createdPickupId', j.pickupRequest.id);",
                "else if (j.id) pm.collectionVariables.set('createdPickupId', j.id);"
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
                ambulance_id: "{{createdAmbulanceId}}",
                name: "Akash Kumar",
                phone: "9876543210",
                pickupArea: "Howrah Station",
                pickupLandmark: "Gate 2",
                destinationArea: "LORDS Hospital",
                destinationLandmark: "Emergency"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/pickup-requests", host: ["{{baseUrl}}"], path: ["api", "pickup-requests"] }
          }
        },
        {
          name: "GET - Single Pickup Request by ID",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/pickup-requests/{{createdPickupId}}", host: ["{{baseUrl}}"], path: ["api", "pickup-requests", "{{createdPickupId}}"] }
          }
        },
        {
          name: "PUT - Update Pickup Request by ID",
          request: {
            method: "PUT",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                ambulance_id: "{{createdAmbulanceId}}",
                name: "Akash Kumar Updated",
                phone: "9876543210",
                pickupArea: "Howrah Maidan",
                destinationArea: "LORDS Hospital ICU"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/pickup-requests/{{createdPickupId}}", host: ["{{baseUrl}}"], path: ["api", "pickup-requests", "{{createdPickupId}}"] }
          }
        },
        {
          name: "DELETE - Delete Pickup Request by ID",
          request: {
            method: "DELETE",
            header: [],
            url: { raw: "{{baseUrl}}/api/pickup-requests/{{createdPickupId}}", host: ["{{baseUrl}}"], path: ["api", "pickup-requests", "{{createdPickupId}}"] }
          }
        },
        {
          name: "DELETE - Cleanup Created Ambulance Category",
          request: {
            method: "DELETE",
            header: [],
            url: { raw: "{{baseUrl}}/api/ambulances/{{createdAmbulanceId}}", host: ["{{baseUrl}}"], path: ["api", "ambulances", "{{createdAmbulanceId}}"] }
          }
        }
      ]
    },

    // 07. BLOOD AVAILABILITY (/blood-availability)
    {
      name: "07. Blood Availability (/blood-availability)",
      item: [
        {
          name: "GET - Search Blood Stock by State, District & Group",
          request: {
            method: "GET",
            header: [],
            url: {
              raw: "{{baseUrl}}/api/blood-availability?stateCode=19&districtCode=338&bloodGroup=all",
              host: ["{{baseUrl}}"],
              path: ["api", "blood-availability"],
              query: [{ key: "stateCode", value: "19" }, { key: "districtCode", value: "338" }, { key: "bloodGroup", value: "all" }]
            }
          }
        },
        {
          name: "GET - State Districts for Blood Search",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/blood-availability/districts?stateCode=19", host: ["{{baseUrl}}"], path: ["api", "blood-availability", "districts"], query: [{ key: "stateCode", value: "19" }] }
          }
        }
      ]
    },

    // 08. NURSING CARE CATEGORY (/nurshing_care)
    {
      name: "08. Nursing Care Category (/nurshing_care)",
      item: [
        {
          name: "GET - List Nursing Care Categories",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/nursing", host: ["{{baseUrl}}"], path: ["api", "nursing"] }
          }
        },
        {
          name: "POST - Create Nursing Care Category",
          event: [{
            listen: "test",
            script: {
              exec: [
                "var j = pm.response.json();",
                "if (j.category && j.category.id) pm.collectionVariables.set('createdNursingId', j.category.id);",
                "else if (j.id) pm.collectionVariables.set('createdNursingId', j.id);"
              ],
              type: "text/javascript"
            }
          }],
          request: {
            method: "POST",
            header: [],
            body: {
              mode: "formdata",
              formdata: [{ key: "name", value: "Test Physiotherapy Care", type: "text" }]
            },
            url: { raw: "{{baseUrl}}/api/nursing", host: ["{{baseUrl}}"], path: ["api", "nursing"] }
          }
        },
        {
          name: "PUT - Update Nursing Care Category by ID",
          request: {
            method: "PUT",
            header: [],
            body: {
              mode: "formdata",
              formdata: [{ key: "name", value: "Updated Physiotherapy Care", type: "text" }]
            },
            url: { raw: "{{baseUrl}}/api/nursing/{{createdNursingId}}", host: ["{{baseUrl}}"], path: ["api", "nursing", "{{createdNursingId}}"] }
          }
        },
        {
          name: "POST - Create Nursing Package under Category",
          event: [{
            listen: "test",
            script: {
              exec: [
                "var j = pm.response.json();",
                "if (j.package && j.package.id) pm.collectionVariables.set('nursingPackageId', j.package.id);",
                "else if (j.id) pm.collectionVariables.set('nursingPackageId', j.id);"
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
                nursing_category_id: "{{createdNursingId}}",
                package_name: "Test 7-Day Home Care Package",
                duration: "7 Days",
                price: 5500,
                description: "Comprehensive post-surgery home care"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/nursing/packages", host: ["{{baseUrl}}"], path: ["api", "nursing", "packages"] }
          }
        }
      ]
    },

    // 09. NURSING BOOKING (/nursing-bookings)
    {
      name: "09. Nursing Booking (/nursing-bookings)",
      item: [
        {
          name: "GET - List Nursing Packages (Gets Package ID)",
          event: [{
            listen: "test",
            script: {
              exec: [
                "var j = pm.response.json();",
                "if (j.packages && j.packages.length) pm.collectionVariables.set('nursingPackageId', j.packages[0].id);"
              ],
              type: "text/javascript"
            }
          }],
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/nursing/packages", host: ["{{baseUrl}}"], path: ["api", "nursing", "packages"] }
          }
        },
        {
          name: "GET - List Nursing Bookings",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/nursing-bookings?page=1&limit=25", host: ["{{baseUrl}}"], path: ["api", "nursing-bookings"], query: [{ key: "page", value: "1" }, { key: "limit", value: "25" }] }
          }
        },
        {
          name: "POST - Create Nursing Booking",
          event: [{
            listen: "test",
            script: {
              exec: [
                "var j = pm.response.json();",
                "if (j.booking && j.booking.id) pm.collectionVariables.set('createdNursingBookingId', j.booking.id);",
                "else if (j.id) pm.collectionVariables.set('createdNursingBookingId', j.id);"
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
                nursing_package_id: "{{nursingPackageId}}",
                start_date: "2026-12-05",
                end_date: "2026-12-10",
                existing_patient: "no",
                patient_name: "Akash Kumar",
                phone_number: "9876543210",
                email: "appstrice@gmail.com",
                address: "Flat 4B, Howrah Road",
                gender: "Male",
                age: 32
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/nursing-bookings", host: ["{{baseUrl}}"], path: ["api", "nursing-bookings"] }
          }
        },
        {
          name: "PUT - Update Nursing Booking Details by ID",
          request: {
            method: "PUT",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: {
              mode: "raw",
              raw: JSON.stringify({
                patient_name: "Akash Kumar Updated",
                address: "Flat 4B, Howrah Road (Gate 2)",
                status: "confirmed"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/nursing-bookings/{{createdNursingBookingId}}", host: ["{{baseUrl}}"], path: ["api", "nursing-bookings", "{{createdNursingBookingId}}"] }
          }
        },
        {
          name: "DELETE - Cancel Nursing Booking by ID",
          request: {
            method: "DELETE",
            header: [],
            url: { raw: "{{baseUrl}}/api/nursing-bookings/{{createdNursingBookingId}}", host: ["{{baseUrl}}"], path: ["api", "nursing-bookings", "{{createdNursingBookingId}}"] }
          }
        },
        {
          name: "DELETE - Cleanup Nursing Package",
          request: {
            method: "DELETE",
            header: [],
            url: { raw: "{{baseUrl}}/api/nursing/packages/{{nursingPackageId}}", host: ["{{baseUrl}}"], path: ["api", "nursing", "packages", "{{nursingPackageId}}"] }
          }
        },
        {
          name: "DELETE - Cleanup Nursing Category",
          request: {
            method: "DELETE",
            header: [],
            url: { raw: "{{baseUrl}}/api/nursing/{{createdNursingId}}", host: ["{{baseUrl}}"], path: ["api", "nursing", "{{createdNursingId}}"] }
          }
        }
      ]
    },

    // 10. DIAGNOSTIC BOOKINGS (/DiagnosticBookingList)
    {
      name: "10. Diagnostic Bookings (/DiagnosticBookingList)",
      item: [
        {
          name: "GET - List Diagnostic Bookings",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/v1/diagnostic-bookings?page=1&limit=25", host: ["{{baseUrl}}"], path: ["api", "v1", "diagnostic-bookings"] }
          }
        }
      ]
    },

    // 11. MEDICINE REMINDERS (/medicine-reminders)
    {
      name: "11. Medicine Reminders (/medicine-reminders)",
      item: [
        {
          name: "GET - List Medicine Reminders",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/medicine-reminders", host: ["{{baseUrl}}"], path: ["api", "medicine-reminders"] }
          }
        },
        {
          name: "POST - Create Medicine Reminder",
          event: [{
            listen: "test",
            script: {
              exec: [
                "var j = pm.response.json();",
                "if (j.reminder && j.reminder.id) pm.collectionVariables.set('createdReminderId', j.reminder.id);",
                "else if (j.id) pm.collectionVariables.set('createdReminderId', j.id);"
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
                patientId: 97,
                medicine_name: "Pantoprazole 40mg",
                dosage: "1 Capsule",
                frequency: "daily",
                times: ["07:30"],
                notes: "Before Breakfast"
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/medicine-reminders", host: ["{{baseUrl}}"], path: ["api", "medicine-reminders"] }
          }
        },
        {
          name: "PATCH - Toggle Reminder Active/Inactive",
          request: {
            method: "PATCH",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify({ active: false }, null, 2), options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/api/medicine-reminders/{{createdReminderId}}", host: ["{{baseUrl}}"], path: ["api", "medicine-reminders", "{{createdReminderId}}"] }
          }
        },
        {
          name: "DELETE - Delete Medicine Reminder",
          request: {
            method: "DELETE",
            header: [],
            url: { raw: "{{baseUrl}}/api/medicine-reminders/{{createdReminderId}}", host: ["{{baseUrl}}"], path: ["api", "medicine-reminders", "{{createdReminderId}}"] }
          }
        }
      ]
    },

    // 12. PACKAGE BOOKING LIST (/PackageManagement)
    {
      name: "12. Package Booking List (/PackageManagement)",
      item: [
        {
          name: "GET - List Health Packages",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/health-packages", host: ["{{baseUrl}}"], path: ["api", "health-packages"] }
          }
        },
        {
          name: "POST - Create Health Package (FormData)",
          event: [{
            listen: "test",
            script: {
              exec: [
                "var j = pm.response.json();",
                "if (j.packageId) pm.collectionVariables.set('createdPackageId', j.packageId);"
              ],
              type: "text/javascript"
            }
          }],
          request: {
            method: "POST",
            header: [],
            body: {
              mode: "formdata",
              formdata: [
                { key: "packageName", value: "Test Cardiac Wellness Package", type: "text" },
                { key: "packagePrice", value: "3499", type: "text" },
                { key: "packageDescription", value: "Complete Heart Checkup", type: "text" },
                { key: "packageType", value: "diagnostic", type: "text" },
                { key: "isActive", value: "1", type: "text" }
              ]
            },
            url: { raw: "{{baseUrl}}/api/health-packages", host: ["{{baseUrl}}"], path: ["api", "health-packages"] }
          }
        },
        {
          name: "PUT - Update Health Package by ID",
          request: {
            method: "PUT",
            header: [],
            body: {
              mode: "formdata",
              formdata: [
                { key: "packageName", value: "Updated Cardiac Wellness Package", type: "text" },
                { key: "packagePrice", value: "3299", type: "text" }
              ]
            },
            url: { raw: "{{baseUrl}}/api/health-packages/{{createdPackageId}}", host: ["{{baseUrl}}"], path: ["api", "health-packages", "{{createdPackageId}}"] }
          }
        },
        {
          name: "PATCH - Toggle Health Package Active Status",
          request: {
            method: "PATCH",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify({ isActive: 0 }, null, 2), options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/api/health-packages/{{createdPackageId}}/toggle-status", host: ["{{baseUrl}}"], path: ["api", "health-packages", "{{createdPackageId}}", "toggle-status"] }
          }
        },
        {
          name: "DELETE - Delete Health Package by ID",
          request: {
            method: "DELETE",
            header: [],
            url: { raw: "{{baseUrl}}/api/health-packages/{{createdPackageId}}", host: ["{{baseUrl}}"], path: ["api", "health-packages", "{{createdPackageId}}"] }
          }
        }
      ]
    },

    // 13. PRESCRIPTION DELIVERY (/prescription-delivery)
    {
      name: "13. Prescription Delivery (/prescription-delivery)",
      item: [
        {
          name: "GET - List Prescription Deliveries",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/prescription-deliveries?page=1&limit=25", host: ["{{baseUrl}}"], path: ["api", "prescription-deliveries"], query: [{ key: "page", value: "1" }, { key: "limit", value: "25" }] }
          }
        },
        {
          name: "POST - Create Prescription Delivery",
          event: [{
            listen: "test",
            script: {
              exec: [
                "var j = pm.response.json();",
                "if (j.delivery && j.delivery.id) pm.collectionVariables.set('createdDeliveryId', j.delivery.id);",
                "else if (j.id) pm.collectionVariables.set('createdDeliveryId', j.id);"
              ],
              type: "text/javascript"
            }
          }],
          request: {
            method: "POST",
            header: [],
            body: {
              mode: "formdata",
              formdata: [
                { key: "name", value: "Akash Kumar", type: "text" },
                { key: "phone_number", value: "9876543210", type: "text" },
                { key: "delivery_type", value: "home_delivery", type: "text" },
                { key: "home_delivery_location", value: "Howrah", type: "text" },
                { key: "home_delivery_address", value: "Flat 4B, Park Street", type: "text" }
              ]
            },
            url: { raw: "{{baseUrl}}/api/prescription-deliveries", host: ["{{baseUrl}}"], path: ["api", "prescription-deliveries"] }
          }
        },
        {
          name: "PUT - Update Prescription Delivery Status",
          request: {
            method: "PUT",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify({ status: "confirmed" }, null, 2), options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/api/prescription-deliveries/{{createdDeliveryId}}/status", host: ["{{baseUrl}}"], path: ["api", "prescription-deliveries", "{{createdDeliveryId}}", "status"] }
          }
        },
        {
          name: "DELETE - Delete Prescription Delivery by ID",
          request: {
            method: "DELETE",
            header: [],
            url: { raw: "{{baseUrl}}/api/prescription-deliveries/{{createdDeliveryId}}", host: ["{{baseUrl}}"], path: ["api", "prescription-deliveries", "{{createdDeliveryId}}"] }
          }
        }
      ]
    },

    // 14. DOCTOR WISE APPOINTMENTS (/doctor-wise-appointments)
    {
      name: "14. Doctor Wise Appointments (/doctor-wise-appointments)",
      item: [
        {
          name: "GET - List All Doctor Appointments",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/appointments?page=1&limit=25", host: ["{{baseUrl}}"], path: ["api", "appointments"], query: [{ key: "page", value: "1" }, { key: "limit", value: "25" }] }
          }
        },
        {
          name: "GET - List Active Doctors (Mobile App)",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/doctors", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "doctors"] }
          }
        }
      ]
    },

    // 15. GENERIC MEDICINE MANAGEMENT (/GenericMedicineManagement)
    {
      name: "15. Generic Medicine Management (/GenericMedicineManagement)",
      item: [
        {
          name: "GET - Search Generic Medicines",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/generic-medicines?search=Paracetamol&page=1&limit=25", host: ["{{baseUrl}}"], path: ["api", "generic-medicines"], query: [{ key: "search", value: "Paracetamol" }] }
          }
        },
        {
          name: "POST - Create Generic Medicine Record",
          event: [{
            listen: "test",
            script: {
              exec: [
                "var j = pm.response.json();",
                "if (j.data && j.data.id) pm.collectionVariables.set('createdMedicineId', j.data.id);"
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
                name: "Test Atorva 10mg",
                genericName: "Atorvastatin 10mg",
                manufacturer: "Cipla Ltd",
                strength: "10mg",
                dosageForm: "Tablet",
                price: 35.0
              }, null, 2),
              options: { raw: { language: "json" } }
            },
            url: { raw: "{{baseUrl}}/api/generic-medicines", host: ["{{baseUrl}}"], path: ["api", "generic-medicines"] }
          }
        },
        {
          name: "PUT - Update Generic Medicine by ID",
          request: {
            method: "PUT",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify({ price: 32.0 }, null, 2), options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/api/generic-medicines/{{createdMedicineId}}", host: ["{{baseUrl}}"], path: ["api", "generic-medicines", "{{createdMedicineId}}"] }
          }
        },
        {
          name: "PATCH - Toggle Generic Medicine Active Status",
          request: {
            method: "PATCH",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify({ is_active: false }, null, 2), options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/api/generic-medicines/{{createdMedicineId}}/status", host: ["{{baseUrl}}"], path: ["api", "generic-medicines", "{{createdMedicineId}}", "status"] }
          }
        },
        {
          name: "DELETE - Delete Generic Medicine by ID",
          request: {
            method: "DELETE",
            header: [],
            url: { raw: "{{baseUrl}}/api/generic-medicines/{{createdMedicineId}}", host: ["{{baseUrl}}"], path: ["api", "generic-medicines", "{{createdMedicineId}}"] }
          }
        }
      ]
    },

    // 16. APP SETTINGS (/app-settings)
    {
      name: "16. App Settings & Video / WhatsApp (/app-settings)",
      item: [
        {
          name: "GET - Telemedicine Video Providers Settings",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/video-providers", host: ["{{baseUrl}}"], path: ["api", "video-providers"] }
          }
        },
        {
          name: "GET - WhatsApp Notification Settings",
          request: {
            method: "GET",
            header: [],
            url: { raw: "{{baseUrl}}/api/whatsapp-settings", host: ["{{baseUrl}}"], path: ["api", "whatsapp-settings"] }
          }
        }
      ]
    },

    // 17. MOBILE APP PATIENT READ & BOOKINGS (BEARER TOKEN)
    {
      name: "17. Mobile App Patient APIs (Bearer Token)",
      item: [
        {
          name: "GET - Mobile App Ambulances",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/ambulances", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "ambulances"] }
          }
        },
        {
          name: "GET - Mobile App Health Packages",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/health-packages", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "health-packages"] }
          }
        },
        {
          name: "GET - Mobile App Diagnostic Tests",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/diagnostic-tests", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "diagnostic-tests"] }
          }
        },
        {
          name: "GET - Mobile App Nursing Packages",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/nursing-packages", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "nursing-packages"] }
          }
        },
        {
          name: "GET - Mobile App Patient Notifications",
          request: {
            method: "GET",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }],
            url: { raw: "{{baseUrl}}/api/v1/patient/notifications", host: ["{{baseUrl}}"], path: ["api", "v1", "patient", "notifications"] }
          }
        },
        {
          name: "POST - Patient Signout (Final Step)",
          request: {
            method: "POST",
            header: [{ key: "Authorization", value: "Bearer {{token}}" }, { key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify({ refresh_token: "{{refreshToken}}" }, null, 2), options: { raw: { language: "json" } } },
            url: { raw: "{{baseUrl}}/api/v1/patient-auth/signout", host: ["{{baseUrl}}"], path: ["api", "v1", "patient-auth", "signout"] }
          }
        }
      ]
    }
  ]
};

const projectPath = path.resolve(process.cwd(), 'Appstromed_Booking_App.postman_collection.json');
fs.writeFileSync(projectPath, JSON.stringify(collection, null, 2), 'utf8');
console.log('✅ Regenerated collection:', projectPath);

const artifactDir = 'C:\\Users\\LENOVO\\.gemini\\antigravity\\brain\\46702398-a203-4bca-9bb3-91afcc09167b';
if (fs.existsSync(artifactDir)) {
  const artifactPath = path.join(artifactDir, 'Appstromed_Booking_App.postman_collection.json');
  fs.writeFileSync(artifactPath, JSON.stringify(collection, null, 2), 'utf8');
  console.log('✅ Regenerated artifact collection:', artifactPath);
}
