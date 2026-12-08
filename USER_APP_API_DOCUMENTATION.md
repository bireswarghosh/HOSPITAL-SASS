# Appstromed User App (Patient App) — API Documentation

> **Base URL (Production):** `https://appstromate.vercel.app`  
> **Default Hospital Code (Tenant):** `LORDS` (`hospital_id: 1`)  
> **Auth Header:** `Authorization: Bearer <token>`

This document is maintained **module by module** so you can test and verify each User App feature one at a time.

---

## Module 1: User App Authentication (Phase 1)

All User App accounts are **hospital-scoped** (`hospital_code: "LORDS"` -> `hospital_id: 1`).  
After `signup` or `signin`, you receive:
- `token` / `access_token` (Bearer JWT, expires in `3600` seconds / 1 hour)
- `refresh_token` (Single-use rotating refresh token, expires in `2592000` seconds / 30 days)
- `patient` (includes `patient.id`)
- `hospital` (includes `hospital.id`, `hospital.code`, `hospital.name`, `hospital.logoUrl`)

---

### 1. Hospital Lookup (Check Hospitals Linked to a Mobile Number)
Used on the login screen when a user enters their mobile number to see which hospitals they have an active account with.

- **Endpoint:** `GET /api/v1/patient/hospitals?mobileNo=9876543210`
- **Auth:** Public (Rate-limited: 10 requests / 15 min per IP)

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/hospitals?mobileNo=9876543210" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "hospitals": [
      {
        "id": 1,
        "code": "LORDS",
        "name": "LORDS HEALTH CARE (NURSING HOME)",
        "logo": "...",
        "city": "..."
      }
    ]
  }
}
```

---

### 2. User Signup (Register New Patient)
Creates a new patient account linked to the given `hospital_code` (e.g. `"LORDS"`) and immediately returns a Bearer `token` + `refresh_token`.

- **Endpoint:** `POST /api/v1/patient-auth/signup`
- **Auth:** Public
- **Required Fields:** `fullName`, `email`, `mobileNo`, `gender` (`Male` | `Female` | `Others`), `password`
- **Optional Fields:** `countryCode` (default `+91`), `confirmPassword`, `hospital_code` (e.g. `"LORDS"`), `fcm_token`, `device_id`

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient-auth/signup" \
  -H "Content-Type: application/json" \
  -d '{
    "fullName": "Rahul Das",
    "email": "rahul.das@example.com",
    "countryCode": "+91",
    "mobileNo": "9876543210",
    "gender": "Male",
    "password": "Password@123",
    "confirmPassword": "Password@123",
    "hospital_code": "LORDS",
    "device_id": "android-device-001"
  }'
```

**Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Signup successful. You are signed in.",
  "token": "<ACCESS_TOKEN>",
  "access_token": "<ACCESS_TOKEN>",
  "refresh_token": "<REFRESH_TOKEN>",
  "token_type": "Bearer",
  "expires_in": 3600,
  "refresh_expires_in": 2592000,
  "patient": {
    "id": 101,
    "fullName": "Rahul Das",
    "email": "rahul.das@example.com",
    "countryCode": "+91",
    "mobileNo": "9876543210",
    "gender": "Male",
    "fcm_token": null
  },
  "hospital": {
    "id": 1,
    "code": "LORDS",
    "name": "LORDS HEALTH CARE (NURSING HOME)",
    "logo": "...",
    "image": "...",
    "logoUrl": "...",
    "city": "..."
  }
}
```

---

### 3. User Signin (Login)
Authenticates a patient using `mobileNo`, `password`, and `hospital_code` (recommended for multi-tenant SaaS).

- **Endpoint:** `POST /api/v1/patient-auth/signin`
- **Auth:** Public (Rate-limited: 5 attempts / 15 min per IP + mobile)

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient-auth/signin" \
  -H "Content-Type: application/json" \
  -d '{
    "mobileNo": "9876543210",
    "password": "Password@123",
    "hospital_code": "LORDS",
    "device_id": "android-device-001"
  }'
```

**Success Response (`200 OK`):**
Returns `message: "Signin successful"`, `token`, `access_token`, `refresh_token`, `token_type: "Bearer"`, `expires_in: 3600`, `refresh_expires_in: 2592000`, `patient`, and `hospital`.

---

### 4. Get Current Session & Profile
Verifies the Bearer token and returns the currently logged-in patient's profile and linked hospital info.

- **Endpoint:** `GET /api/v1/patient/session`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/session" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "patient": {
    "id": 101,
    "fullName": "Rahul Das",
    "email": "rahul.das@example.com",
    "mobileNo": "9876543210",
    "gender": "Male",
    "bloodGroup": null,
    "age": null,
    "weight": null,
    "image": null,
    "hospital_id": 1,
    "hospitalCode": "LORDS",
    "hospital": {
      "id": 1,
      "code": "LORDS",
      "name": "LORDS HEALTH CARE (NURSING HOME)"
    }
  }
}
```

---

### 5. Get Patient Profile by ID
Fetch a patient's profile by numeric ID. If `Authorization: Bearer <ACCESS_TOKEN>` is sent, it must match `{patientId}` (`403` otherwise).

- **Endpoint:** `GET /api/v1/patient-auth/profile/{patientId}`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient-auth/profile/101" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

---

### 6. Update Patient Profile (Partial Update)
Updates only the supplied fields for `{patientId}`.  
Editable fields: `fullName`, `email`, `countryCode`, `mobileNo`, `gender`, `bloodGroup`, `age`, `weight`, `image`, `fcm_token`.

- **Endpoint:** `PUT /api/v1/patient-auth/profile/{patientId}`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X PUT "https://appstromate.vercel.app/api/v1/patient-auth/profile/101" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "fullName": "Rahul Kumar Das",
    "email": "rahul.das@example.com",
    "countryCode": "+91",
    "mobileNo": "9876543210",
    "gender": "Male",
    "bloodGroup": "O+",
    "age": 29,
    "weight": 68,
    "image": "https://example.com/avatar.jpg",
    "fcm_token": "fcm-token-optional"
  }'
```

---

### 7. Refresh Access Token
Issues a new `access_token` and rotates the single-use `refresh_token`. Calling again with an already-used `refresh_token` returns `401`.

- **Endpoint:** `POST /api/v1/patient-auth/refresh`
- **Auth:** Public (uses `refresh_token` in body)

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient-auth/refresh" \
  -H "Content-Type: application/json" \
  -d '{
    "refresh_token": "<REFRESH_TOKEN>",
    "device_id": "android-device-001"
  }'
```

---

### 8. Forgot Password (Request OTP)
Starts password recovery. Accepts email, mobile number, or numeric patient ID in `identifier` (and sends a 6-digit OTP valid for 10 minutes to the patient's email).

- **Endpoint:** `POST /api/v1/patient-auth/forgot-password`
- **Auth:** Public (Rate-limited: 5 requests / 15 min per IP)

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient-auth/forgot-password" \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "rahul.das@example.com"
  }'
```

---

### 9. Verify OTP
Verifies the 6-digit OTP and returns a short-lived `reset_token` to be used in Step 10 (`reset-password`).

- **Endpoint:** `POST /api/v1/patient-auth/verify-otp`
- **Auth:** Public

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient-auth/verify-otp" \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "rahul.das@example.com",
    "otp": "123456"
  }'
```

**Success Response (`200 OK`):**
Returns `{ "success": true, "message": "...", "reset_token": "<RESET_TOKEN>", "expires_in": ... }`.

---

### 10. Reset Password
Sets the new password using `reset_token` (from `verify-otp`) and revokes all existing refresh tokens for security.

- **Endpoint:** `POST /api/v1/patient-auth/reset-password`
- **Auth:** Public (uses `reset_token`)

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient-auth/reset-password" \
  -H "Content-Type: application/json" \
  -d '{
    "reset_token": "<RESET_TOKEN>",
    "password": "NewPassword@123"
  }'
```

---

### 11. User Signout (Logout)
Revokes the active session. Supports 3 scopes:
- `{ "refresh_token": "<REFRESH_TOKEN>" }` -> logs out this session only
- `{ "device_id": "android-device-001" }` -> logs out this device (requires `Authorization: Bearer <ACCESS_TOKEN>`)
- `{ "all_devices": true }` -> logs out all devices (requires `Authorization: Bearer <ACCESS_TOKEN>`)

- **Endpoint:** `POST /api/v1/patient-auth/signout`

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient-auth/signout" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "refresh_token": "<REFRESH_TOKEN>"
  }'
```

---

## Module 2: Ambulance (Phase 2)

All Ambulance User App endpoints require `Authorization: Bearer <ACCESS_TOKEN>` and are automatically scoped to the patient's home hospital (`hospital_id`).

---

### 1. List Ambulance Categories
Returns the hospital's active ambulance fleet categories (`id`, `name`, `logo`, `image`).

- **Endpoint:** `GET /api/v1/patient/ambulances`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/ambulances" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

---

### 2. Book an Ambulance
Creates a `pending` ambulance pickup request for the signed-in patient under their hospital.

- **Endpoint:** `POST /api/v1/patient/bookings/ambulance`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`
- **Required Fields:** `ambulance_id`, `pickup_area`, `destination_area`
- **Optional Fields:** `pickup_address`, `destination_address`, `phone_number`, `notes`

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/bookings/ambulance" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "ambulance_id": 1,
    "pickup_area": "Howrah Station",
    "pickup_address": "Platform 14 Exit Gate",
    "destination_area": "Lords Hospital",
    "destination_address": "Emergency Trauma Bay",
    "phone_number": "9876543210",
    "notes": "Wheelchair required"
  }'
```

---

### 3. My Ambulance Bookings History
Returns the signed-in patient's ambulance pickup requests.

- **Endpoint:** `GET /api/v1/patient/records?tab=ambulance`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/records?tab=ambulance" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "tab": "ambulance",
  "pickupRequests": [
    {
      "id": 87,
      "ambulance_id": 45,
      "pickup_area": "Park Street, Kolkata",
      "pickup_address": "12 Park Street, Kolkata, West Bengal - 700016",
      "destination_area": "Alipore, Kolkata",
      "destination_address": "CMRI Hospital, Alipore",
      "name": "Akash",
      "phone_number": "+919570325649",
      "status": "completed",
      "patient_id": 140,
      "hospital_id": 1,
      "createdAt": "2026-12-07T16:22:01.000Z",
      "updatedAt": "2026-12-07T16:22:01.000Z",
      "driver_id": 3,
      "driver_name": "Dipak Kumar",
      "driver_phone": "9832778899",
      "vehicle_number": "WB 12 CD 9012",
      "fare_amount": 1400,
      "payment_status": "paid",
      "payment_method": "Razorpay",
      "transaction_id": "pay_xxx",
      "notes": "Patient requires oxygen support",
      "ambulance_name": "Ambulance ICU",
      "patient_name": "Akash",
      "pickupArea": "Park Street, Kolkata",
      "pickupLandmark": "12 Park Street, Kolkata, West Bengal - 700016",
      "destinationArea": "Alipore, Kolkata",
      "destinationLandmark": "CMRI Hospital, Alipore",
      "phone": "+919570325649"
    }
  ]
}
```

---

### 4. Track Assigned Driver & Fare
Returns the assigned driver's details (`id`, `name`, `phone`, `vehicleNumber`, `assignedAt`), `fare_amount`, `payment_status`, `payment_method`, `transaction_id`, and the full `booking` object for `{bookingId}`.

- **Endpoint:** `GET /api/v1/patient/bookings/ambulance/{bookingId}/driver`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/bookings/ambulance/87/driver" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

---

### 5. Ambulance Payment (Create Razorpay Order & Verify Online/Cash)
- **Create Order:** `POST /api/v1/patient/bookings/ambulance/{bookingId}/payment/create-order` (uses the hospital's Razorpay credentials & `fare_amount`, or optional `{ "amount": 1400 }`)
- **Verify Payment / Cash:** `POST /api/v1/patient/bookings/ambulance/{bookingId}/payment/verify`
  - Online Razorpay: `{ "payment_method": "razorpay", "razorpay_order_id": "...", "razorpay_payment_id": "...", "razorpay_signature": "..." }` -> sets `payment_status = "paid"`, `status = "confirmed"`, notifies admin.
  - Cash: `{ "payment_method": "cash" }` -> sets `payment_status = "cash_pending"`, `payment_method = "Cash"`.

---

## Module 3: Nursing Care (Phase 3)

All Nursing Care User App endpoints require `Authorization: Bearer <ACCESS_TOKEN>` and are automatically scoped to the patient's home hospital (`hospital_id`).

---

### 1. List Nursing Care Packages
Returns active home nursing care packages (`id`, `package_name`, `category`, `duration`, `price`, `description`, `service_type`) for the hospital.

- **Endpoint:** `GET /api/v1/patient/nursing-packages`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/nursing-packages" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

---

### 2. List Available Nurses
Returns active nurse staff (`NurseId`, `Nurse`, `qualification`, `specialization`, `experience`, `shift`, `status`, `rating`) for the hospital.

- **Endpoint:** `GET /api/v1/patient/nurses`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/nurses" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

---

### 3. Book Nursing Care Package
Creates a `pending` nursing care booking for the signed-in patient under their hospital.

- **Endpoint:** `POST /api/v1/patient/bookings/nursing`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`
- **Required Fields:** `nursing_package_id`, `start_date` (`YYYY-MM-DD`), `end_date` (`YYYY-MM-DD`), `address`
- **Optional Fields:** `preferred_nurse_id`, `preferred_nurse_name`

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/bookings/nursing" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "nursing_package_id": 1,
    "start_date": "2026-12-10",
    "end_date": "2026-12-15",
    "address": "14B Park Street, Kolkata 700016",
    "preferred_nurse_id": 1
  }'
```

---

### 4. My Nursing Bookings History
Returns the signed-in patient's nursing bookings with full fields (`id`, `nursing_package_id`, `package_name`, `duration`, `price`, `advance_booking_price`, `patient_id`, `patient_name`, `phone_number`, `address`, `status`, `payment_status`, `payment_method`, `assigned_nurse_id`, `assigned_nurse_name`, `assigned_nurse_phone`, `notes`, `hospital_id`, `start_date`, `end_date`).

- **Endpoint:** `GET /api/v1/patient/records?tab=nursing`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/records?tab=nursing" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

---

### 5. Nursing Care Payment (Create Razorpay Order & Verify Online/Cash)
- **Create Order:** `POST /api/v1/patient/bookings/nursing/{bookingId}/payment/create-order` (uses the hospital's Razorpay credentials & package price/advance, or optional `{ "amount": 1500 }`)
- **Verify Payment / Cash:** `POST /api/v1/patient/bookings/nursing/{bookingId}/payment/verify`
  - Online Razorpay: `{ "payment_method": "razorpay", "razorpay_order_id": "...", "razorpay_payment_id": "...", "razorpay_signature": "..." }` -> sets `payment_status = "paid"`, `status = "confirmed"`, notifies admin.
  - Cash: `{ "payment_method": "cash" }` -> sets `payment_status = "cash_pending"`, `payment_method = "Cash"`.

---

## Module 4: Diagnostic Bookings (Phase 4)

All Diagnostic endpoints require `Authorization: Bearer <ACCESS_TOKEN>` and are automatically scoped to the patient's home hospital (`hospital_id`).

---

### 1. List Diagnostic Tests
Returns the hospital's active diagnostic test master (`tests[]`), never another tenant's rows.

- **Endpoint:** `GET /api/v1/patient/diagnostic-tests`
- **Query:** optional `?hospital_id=1` (defaults to the patient's home hospital)
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/diagnostic-tests" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "tests": [
    {
      "id": 12,
      "name": "Complete Blood Count (CBC)",
      "code": "CBC",
      "rate": 350,
      "delivery": "Same Day",
      "deliveryAfter": 6,
      "subDepartmentId": 4
    },
    {
      "id": 27,
      "name": "Lipid Profile",
      "code": "LIPID",
      "rate": 600,
      "delivery": "Next Day",
      "deliveryAfter": 24,
      "subDepartmentId": 4
    }
  ]
}
```

---

### 2. Check 5 km Home Collection Radius
Validates the patient's GPS coordinates against the hospital's home-collection / home-delivery radius before a `home_collection` booking is allowed.

- **Endpoint:** `POST /api/v1/patient/check-distance`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`
- **Required Fields:** `lat`, `lng`
- **Optional Fields:** `hospital_id`

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/check-distance" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "lat": 22.5726,
    "lng": 88.3639
  }'
```

**Success Response (`200 OK`) — inside radius:**
```json
{
  "success": true,
  "data": {
    "distance_km": 3.42,
    "max_radius_km": 5,
    "is_allowed": true,
    "hospital_location": {
      "lat": 22.5534,
      "lng": 88.3108,
      "address": "13/3, Circular 2nd Bye Lane, Kona Expressway, Shibpur, Howrah-711102"
    },
    "message": "Address is within 3.42 km (Service radius limit: 5 km). Home service is available!"
  }
}
```

**Success Response (`200 OK`) — outside radius:**
```json
{
  "success": true,
  "data": {
    "distance_km": 12.87,
    "max_radius_km": 5,
    "is_allowed": false,
    "hospital_location": {
      "lat": 22.5534,
      "lng": 88.3108,
      "address": "13/3, Circular 2nd Bye Lane, Kona Expressway, Shibpur, Howrah-711102"
    },
    "message": "Address is 12.87 km away, which exceeds our 5 km doorstep radius. Please choose Hospital / Center Visit."
  }
}
```

---

### 3. Book Diagnostic Test
Creates a `pending` row in `diagnostic_bookings` with the master `rate` (never a client-supplied amount). The lab confirms the slot afterwards.

- **Endpoint:** `POST /api/v1/patient/bookings/diagnostic`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`
- **Required Fields:** `test_id`, `appointment_date` (`YYYY-MM-DD`, today or future)
- **Optional Fields:** `appointment_time` (`HH:mm`), `collection_type` (`center_visit` default | `home_collection`), `address` (required when `collection_type = home_collection`)

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/bookings/diagnostic" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "test_id": 12,
    "appointment_date": "2026-12-10",
    "appointment_time": "09:30",
    "collection_type": "home_collection",
    "address": "14B Park Street, Kolkata 700016"
  }'
```

**Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Complete Blood Count (CBC) booked successfully",
  "booking": {
    "id": 311,
    "test_id": 12,
    "status": "pending",
    "appointment_date": "2026-12-10T00:00:00.000Z",
    "appointment_time": "1970-01-01T09:30:00.000Z"
  }
}
```

> `appointment_time` is a time-only value stored as a `DateTime`; the app should read only the `HH:mm` part.

**Error Responses:**
| Status | Body `message` | Cause |
|---|---|---|
| `400` | `Test and appointment date are required` | `test_id` / `appointment_date` missing or invalid |
| `400` | `Collection address is required` | `collection_type = home_collection` without `address` |
| `400` | `Date cannot be in the past` | `appointment_date` before today |
| `404` | `Test not found` | Test id not in this hospital's active master |
| `401` | `Not signed in` | Missing / expired Bearer token |

---

### 4. My Diagnostic Bookings
Returns the signed-in patient's diagnostic bookings, newest first.

- **Endpoint:** `GET /api/v1/patient/records?tab=diagnostic`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/records?tab=diagnostic" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "tab": "diagnostic",
  "data": [
    {
      "id": 311,
      "test_id": 12,
      "patient_id": 140,
      "hospital_id": 1,
      "name": "Akash",
      "phone": "9876543210",
      "status": "confirmed",
      "collection_type": "home_collection",
      "collection_address": "14B Park Street, Kolkata 700016",
      "total_rate": 350,
      "advance_amount": 350,
      "due_amount": 0,
      "razorpay_order_id": "order_xxx",
      "razorpay_payment_id": "pay_xxx",
      "receipt_no": null,
      "case_entry_id": null,
      "case_entry_status": null,
      "booking_date": "2026-12-08T10:12:45.000Z",
      "appointment_date": "2026-12-10T00:00:00.000Z",
      "appointment_time": "1970-01-01T09:30:00.000Z",
      "diagnostic_prescription": null
    }
  ]
}
```

---

## Module 5: Health Packages (Phase 5)

All Health Package endpoints require `Authorization: Bearer <ACCESS_TOKEN>` and are hospital-scoped.

---

### 1. List Health Packages
Returns the hospital's active packages with their included services.

- **Endpoint:** `GET /api/v1/patient/health-packages`
- **Query:** `?type=normal` or `?type=diagnostic` (omit for all), optional `?hospital_id=1`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/health-packages?type=normal" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "packages": [
    {
      "id": 5,
      "packageName": "Full Body Health Checkup",
      "packagePrice": 2499,
      "packageDescription": "Complete preventive screening for adults.",
      "packageType": "normal",
      "packageImage": "/uploads/packages/full-body.png",
      "services": [
        {
          "id": 18,
          "serviceName": "CBC",
          "serviceDescription": "Complete blood count"
        },
        {
          "id": 19,
          "serviceName": "Lipid Profile",
          "serviceDescription": "Cholesterol panel"
        }
      ]
    }
  ]
}
```

---

### 2. Book Health Package
Creates a `pending` purchase in `appointment_booking_app_package_purchases`. The amount is always the master `packagePrice`.

- **Endpoint:** `POST /api/v1/patient/bookings/package`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`
- **Required Fields:** `package_id`
- **Optional Fields:** `payment_method` (`Cash` default | `UPI` | `Card` | `Online`), `notes`

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/bookings/package" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "package_id": 5,
    "payment_method": "UPI",
    "notes": "Morning fasting slot"
  }'
```

**Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Full Body Health Checkup booked successfully",
  "booking": {
    "id": 64,
    "purchaseAmount": 2499,
    "paymentStatus": "pending",
    "purchaseDate": "2026-12-08T10:20:11.000Z"
  }
}
```

**Error Responses:**
| Status | Body `message` |
|---|---|
| `400` | `Package is required` |
| `404` | `Package not found` |
| `409` | `This package is no longer available` |

---

### 3. My Package Purchases
- **Endpoint:** `GET /api/v1/patient/records?tab=packages`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/records?tab=packages" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "tab": "packages",
  "purchases": [
    {
      "id": 64,
      "packageId": 5,
      "hospital_id": 1,
      "package": {
        "packageName": "Full Body Health Checkup",
        "packageType": "normal"
      },
      "purchaseAmount": 2499,
      "paymentMethod": "UPI",
      "paymentStatus": "paid",
      "notes": "Morning fasting slot",
      "purchaseDate": "2026-12-08T10:20:11.000Z"
    }
  ]
}
```

---

## Module 6: Prescription Delivery (Phase 6)

All Prescription Delivery endpoints require `Authorization: Bearer <ACCESS_TOKEN>`.

---

### 1. My Prescription Deliveries
Returns the signed-in patient's own delivery requests, newest first (max 100).

- **Endpoint:** `GET /api/v1/patient/prescription-deliveries`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/prescription-deliveries" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "deliveries": [
    {
      "id": 21,
      "delivery_type": "home_delivery",
      "home_delivery_location": "Park Street",
      "home_delivery_address": "14B Park Street, Kolkata 700016",
      "status": "pending",
      "createdAt": "2026-12-08T10:31:02.000Z",
      "prescription_image": "/uploads/prescriptions/rx-1723100000000-123.png"
    }
  ]
}
```

---

### 2. Request Prescription Delivery
Accepts `multipart/form-data` (not JSON).

- **Endpoint:** `POST /api/v1/patient/prescription-deliveries`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`
- **Form Fields (required):** `name`, `phone_number`
- **Form Fields (delivery type):** `delivery_type` = `home_delivery` (default) | `hospital_pickup`
- **Form Fields (required for `home_delivery`):** `home_delivery_location`, `home_delivery_address`
- **File (optional):** `prescription_image` — `jpeg` / `jpg` / `png` / `pdf`, max **5 MB**

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/prescription-deliveries" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -F "name=Akash" \
  -F "phone_number=9876543210" \
  -F "delivery_type=home_delivery" \
  -F "home_delivery_location=Park Street" \
  -F "home_delivery_address=14B Park Street, Kolkata 700016" \
  -F "prescription_image=@./prescription.png"
```

**Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Prescription delivery requested",
  "delivery": {
    "id": 21,
    "delivery_type": "home_delivery",
    "status": "pending",
    "createdAt": "2026-12-08T10:31:02.000Z",
    "prescription_image": "/uploads/prescriptions/rx-1723100000000-123.png"
  }
}
```

**Error Responses:**
| Status | Body `message` |
|---|---|
| `400` | `Name and phone number are required` |
| `400` | `Invalid delivery type` |
| `400` | `Location and address are required for home delivery` |
| `400` | `File must be at most 5 MB` / unsupported file type |

---

## Module 7: Medicine Reminders (Phase 7)

All Medicine Reminder endpoints require `Authorization: Bearer <ACCESS_TOKEN>`. Every reminder is stamped with the patient's `hospital_id`.

**Validation rules**
- `medicine_name` — required, max 150 chars
- `dosage` — optional, max 100 chars
- `frequency` — `daily` | `weekly` | `custom` (default `daily`)
- `days` — required for `weekly` (any of `mon tue wed thu fri sat sun`)
- `times` — **1 to 10** entries, each `HH:mm` (24-hour). Returned sorted.
- `start_date` / `end_date` — `YYYY-MM-DD`, `end_date` cannot precede `start_date`
- `notes` — optional, max 300 chars

---

### 1. List Medicine Reminders
- **Endpoint:** `GET /api/v1/patient/medicine-reminders`
- **Query:** optional `?active=true` or `?active=false`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/medicine-reminders?active=true" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "count": 1,
  "reminders": [
    {
      "id": 9,
      "patient_id": 140,
      "medicine_name": "Metformin",
      "dosage": "500 mg",
      "frequency": "daily",
      "days": [],
      "times": ["08:00", "20:00"],
      "start_date": "2026-12-03",
      "end_date": "2026-12-31",
      "notes": "After food",
      "active": true,
      "created_by": "patient",
      "created_at": "2026-12-03T06:10:00.000Z",
      "updated_at": "2026-12-03T06:10:00.000Z",
      "logs": [
        {
          "id": 44,
          "scheduled_for": "2026-12-08T08:00:00.000Z",
          "status": "taken",
          "taken_at": "2026-12-08T08:03:12.000Z",
          "note": "after food"
        }
      ]
    }
  ]
}
```

> `logs` contains only the **last 7 days** of dose history (newest first).

---

### 2. Create Medicine Reminder
- **Endpoint:** `POST /api/v1/patient/medicine-reminders`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/medicine-reminders" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "medicine_name": "Metformin",
    "dosage": "500 mg",
    "frequency": "daily",
    "times": ["08:00", "20:00"],
    "start_date": "2026-12-03",
    "end_date": "2026-12-31",
    "notes": "After food",
    "active": true
  }'
```

**Weekly example body:** `"frequency": "weekly", "days": ["mon", "wed", "fri"]`

**Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Medicine reminder saved. You will be notified at the times you set.",
  "reminder": {
    "id": 9,
    "patient_id": 140,
    "medicine_name": "Metformin",
    "dosage": "500 mg",
    "frequency": "daily",
    "days": [],
    "times": ["08:00", "20:00"],
    "start_date": "2026-12-03",
    "end_date": "2026-12-31",
    "notes": "After food",
    "active": true,
    "created_by": "patient",
    "created_at": "2026-12-03T06:10:00.000Z",
    "updated_at": "2026-12-03T06:10:00.000Z"
  }
}
```

---

### 3. Update / Pause a Reminder
Partial update — send only the fields that change. `{ "active": false }` pauses the reminder without deleting its dose history.

- **Endpoint:** `PATCH /api/v1/patient/medicine-reminders/{id}`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X PATCH "https://appstromate.vercel.app/api/v1/patient/medicine-reminders/9" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{ "active": false }'
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Reminder updated",
  "reminder": {
    "id": 9,
    "patient_id": 140,
    "medicine_name": "Metformin",
    "dosage": "500 mg",
    "frequency": "daily",
    "days": [],
    "times": ["08:00", "20:00"],
    "start_date": "2026-12-03",
    "end_date": "2026-12-31",
    "notes": "After food",
    "active": false,
    "created_by": "patient",
    "created_at": "2026-12-03T06:10:00.000Z",
    "updated_at": "2026-12-08T10:45:00.000Z"
  }
}
```

---

### 4. Delete a Reminder
- **Endpoint:** `DELETE /api/v1/patient/medicine-reminders/{id}`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X DELETE "https://appstromate.vercel.app/api/v1/patient/medicine-reminders/9" \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Reminder deleted"
}
```

> Dose history rows are removed by the foreign-key cascade.

---

### 5. Record a Dose
- **Endpoint:** `POST /api/v1/patient/medicine-reminders/{id}/log`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`
- **Fields:** `status` = `taken` (default) | `skipped` | `snoozed`, `scheduled_for` (ISO date-time), `note` (max 200 chars)

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/medicine-reminders/9/log" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "taken",
    "scheduled_for": "2026-12-08T08:00:00",
    "note": "after food"
  }'
```

**Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Dose marked taken",
  "log": {
    "id": 44,
    "reminder_id": 9,
    "scheduled_for": "2026-12-08T08:00:00.000Z",
    "status": "taken",
    "taken_at": "2026-12-08T08:03:12.000Z",
    "note": "after food",
    "created_at": "2026-12-08T08:03:12.000Z"
  }
}
```

---

### 6. Dose History (Last 30 Logs)
- **Endpoint:** `GET /api/v1/patient/medicine-reminders/{id}/log`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/medicine-reminders/9/log" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "logs": [
    {
      "id": 44,
      "reminder_id": 9,
      "scheduled_for": "2026-12-08T08:00:00.000Z",
      "status": "taken",
      "taken_at": "2026-12-08T08:03:12.000Z",
      "note": "after food",
      "created_at": "2026-12-08T08:03:12.000Z"
    }
  ]
}
```

---

## Module 8: Blood Availability & App Banners (Phase 8)

All endpoints require `Authorization: Bearer <ACCESS_TOKEN>`.

---

### 1. Blood Availability Districts
Live district list from the Government of India **eRaktKosh** service for the selected state.

- **Endpoint:** `GET /api/v1/patient/blood-availability/districts?stateCode=19`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/blood-availability/districts?stateCode=19" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "data": [
    { "id": "342", "name": "Kolkata" },
    { "id": "344", "name": "Howrah" }
  ]
}
```

---

### 2. Blood Availability (Live Stock)
Proxy to eRaktKosh live stock search. Results are cached for **60 seconds**.

- **Endpoint:** `GET /api/v1/patient/blood-availability`
- **Query:** `stateCode` (default `19`), `districtCode` (default `-1`), `bloodGroup` (default `all`; accepts `11`–`18`, `22`, `23`), `bloodComponent` (default `11`)
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/blood-availability?stateCode=19&districtCode=342&bloodGroup=all" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "data": [
    {
      "id": "WB01234",
      "name": "Central Blood Bank",
      "address": "12 Park Street, Kolkata, West Bengal - 700016",
      "phone": "033-22223333",
      "email": "info@centralbloodbank.org",
      "type": "Government",
      "available": true,
      "availabilityText": "APos: 12 BPos: 8 OPos: 5 ABPos: 3 ANeg: 1 BNeg: 0 ONeg: 2 ABNeg: 0",
      "counts": {
        "APos": 12,
        "BPos": 8,
        "OPos": 5,
        "ABPos": 3,
        "ANeg": 1,
        "BNeg": 0,
        "ONeg": 2,
        "ABNeg": 0
      },
      "updatedAt": "2026-12-08T09:55:00.000Z",
      "category": "Government"
    }
  ],
  "meta": {
    "stateCode": "19",
    "districtCode": "342",
    "bloodGroup": "all",
    "bloodComponent": "11",
    "count": 1,
    "fetchedAt": "2026-12-08T10:50:12.000Z",
    "cached": false
  }
}
```

**Error Responses:**
| Status | Body `message` | Cause |
|---|---|---|
| `400` | `Invalid blood group` / `Invalid blood component` / `Invalid state or district` | Bad query values |
| `502` | `eRaktKosh returned 5xx` or upstream error text | Government service unreachable |

---

### 3. App Home Banners
Active banners for the patient's hospital, ordered by `sort_order`.

- **Endpoint:** `GET /api/v1/patient/app-banners`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/app-banners" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "banners": [
    {
      "id": 3,
      "title": "Free Health Checkup Camp",
      "description": "Book your slot for 12th December",
      "image_url": "/uploads/banners/camp.png",
      "sort_order": 1
    }
  ]
}
```

---

## Module 9: Doctor Appointments, Payments & All History (Phase 9)

All endpoints require `Authorization: Bearer <ACCESS_TOKEN>`.

---

### 1. List Doctors
Returns the hospital roster with public fields only (`online_rate`, `offline_rate`, booking flags, schedule, photo).

- **Endpoint:** `GET /api/v1/patient/doctors`
- **Query:** optional `?hospital_id=1`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/doctors" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "doctors": [
    {
      "id": 1,
      "doctor_name": "Dr. A. K. Roy",
      "qualification": "MBBS, MD (Medicine)",
      "speciality": "General Medicine",
      "online_rate": 500,
      "offline_rate": 700,
      "canBookOnline": true,
      "canBookOffline": true,
      "schedule": {
        "mon": ["10:00-13:00"],
        "wed": ["17:00-20:00"]
      },
      "on_call": "Yes",
      "experience": "12 years",
      "area_of_expertise": "Diabetes, Hypertension",
      "legacy_doctor_id": 2742,
      "photo": "/api/v1/patient/doctors/1/photo?token=<ACCESS_TOKEN>",
      "photo_url": "/api/v1/patient/doctors/1/photo?token=<ACCESS_TOKEN>",
      "image": "/api/v1/patient/doctors/1/photo?token=<ACCESS_TOKEN>",
      "hasPhoto": true,
      "isOnlineVideo": true
    }
  ],
  "total": 1,
  "onlineVideoCount": 1
}
```

> `canBookOnline` = `online_rate > 0`, `canBookOffline` = `offline_rate > 0`. Hide the video button when `canBookOnline` is `false`.

---

### 2. Book Doctor Appointment
Books a `video` or `clinic` visit for the signed-in patient and creates the video meeting automatically for online visits.

- **Endpoint:** `POST /api/v1/patient/bookings/appointment`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`
- **Required Fields:** `doctor_id`, `appointment_type` (`video` | `clinic`), `date` (`YYYY-MM-DD`, today or future), `time` (`HH:mm`)
- **Optional Fields:** `problem` (max 255 chars)

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/bookings/appointment" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "doctor_id": 1,
    "appointment_type": "video",
    "date": "2026-12-12",
    "time": "11:30",
    "problem": "Recurring fever for 3 days"
  }'
```

**Success Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Appointment booked successfully",
  "appointment": {
    "id": 912,
    "date": "2026-12-12T00:00:00.000Z",
    "time": "11:30",
    "status": "pending",
    "appointment_type": "video",
    "booking_price": 500
  }
}
```

**Error Responses:**
| Status | Body `message` |
|---|---|
| `400` | `doctor_id, appointment_type, date and time are required` |
| `400` | `Appointment date cannot be in the past` |
| `400` | `This doctor is currently not accepting appointments` |
| `400` | `Online video consultation is not available for this doctor (online rate is 0)` |
| `400` | `Offline OPD visit is not available for this doctor (offline rate is 0)` |
| `404` | `Doctor not found` |

---

### 3. Create Razorpay Order
Creates a Razorpay order for any booking, using the **booking's hospital** Razorpay credentials.

- **Endpoint:** `POST /api/v1/patient/payments/create-order`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`
- **Required Fields:** `booking_type` (`ambulance` | `nursing` | `diagnostic` | `package` | `appointment`), `booking_id`
- **Optional Fields:** `amount` (positive override; otherwise auto-computed from the booking)

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/payments/create-order" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "booking_type": "appointment",
    "booking_id": 912
  }'
```

**Auto-computed amount by booking type**
| `booking_type` | Amount used |
|---|---|
| `ambulance` | `fare_amount` |
| `nursing` | package `advance_booking_price`, else package `price` |
| `diagnostic` | `due_amount`, else `total_rate` |
| `package` | `purchaseAmount` |
| `appointment` | `booking_price` |

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "order_id": "order_xxx",
  "amount": 1400,
  "amount_paise": 140000,
  "currency": "INR",
  "key_id": "rzp_live_xxx",
  "booking_type": "ambulance",
  "booking_id": 87
}
```

**Error Responses:**
| Status | Body `message` |
|---|---|
| `400` | `booking_type must be one of: ambulance, nursing, diagnostic, package, appointment` |
| `400` | `Valid booking_id is required` |
| `400` | `Booking amount is not set yet; provide a positive amount or wait for admin fare assignment` |
| `400` | `Razorpay payment gateway is not configured for this hospital` |
| `404` | `<Type> booking not found` (booking belongs to another patient) |
| `502` | Razorpay error description |

---

### 4. Verify Razorpay Payment (or Cash)
Verifies the HMAC-SHA256 signature, or records a **cash** choice (`cash_pending`), then notifies the hospital dashboard.

- **Endpoint:** `POST /api/v1/patient/payments/verify`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`
- **Required (Razorpay):** `booking_type`, `booking_id`, `payment_method: "razorpay"`, `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature`
- **Required (Cash):** `booking_type`, `booking_id`, `payment_method: "cash"`

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/payments/verify" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "booking_type": "ambulance",
    "booking_id": 87,
    "payment_method": "razorpay",
    "razorpay_order_id": "order_xxx",
    "razorpay_payment_id": "pay_xxx",
    "razorpay_signature": "hmac_sha256_hex"
  }'
```

**Success Response (`200 OK`) — Razorpay:**
```json
{
  "success": true,
  "message": "Payment verified and booking confirmed",
  "booking_type": "ambulance",
  "booking_id": 87,
  "payment_status": "paid",
  "payment_method": "Razorpay",
  "transaction_id": "pay_xxx"
}
```

**Success Response (`200 OK`) — Cash:**
```json
{
  "success": true,
  "message": "Cash payment selected",
  "booking_type": "ambulance",
  "booking_id": 87,
  "payment_status": "cash_pending",
  "payment_method": "Cash",
  "transaction_id": null
}
```

**Error Responses:**
| Status | Body `message` |
|---|---|
| `400` | `razorpay_order_id, razorpay_payment_id, and razorpay_signature are required` |
| `400` | `Invalid payment signature` |
| `400` | `Razorpay secret not configured` |
| `404` | `<Type> booking not found` |

---

### 5. All History (Unified)
Returns every booking type in one payload (each list capped at the latest 50 rows).

- **Endpoint:** `GET /api/v1/patient/records?tab=all`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/records?tab=all" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

**Success Response (`200 OK`):**
```json
{
  "success": true,
  "tab": "all",
  "history": {
    "appointments": [
      {
        "id": 912,
        "doctor": "Dr. A. K. Roy",
        "appointment_type": "video",
        "date": "2026-12-12T00:00:00.000Z",
        "time": "11:30",
        "status": "confirmed",
        "booking_price": 500,
        "payment_method": "Razorpay",
        "transaction_id": "pay_xxx"
      }
    ],
    "diagnostic": [
      {
        "id": 311,
        "test_id": 12,
        "appointment_date": "2026-12-10T00:00:00.000Z",
        "collection_type": "home_collection",
        "status": "confirmed",
        "total_rate": 350,
        "advance_amount": 350,
        "due_amount": 0,
        "razorpay_payment_id": "pay_xxx",
        "case_entry_id": null
      }
    ],
    "packages": [
      {
        "id": 64,
        "package_id": 5,
        "packageName": "Full Body Health Checkup",
        "packageType": "normal",
        "amount": 2499,
        "payment_status": "paid",
        "payment_method": "UPI",
        "created_at": "2026-12-08T10:20:11.000Z"
      }
    ],
    "nursing": [
      {
        "id": 33,
        "package_name": "Post-operative Care",
        "price": 3500,
        "start_date": "2026-12-10T00:00:00.000Z",
        "end_date": "2026-12-15T00:00:00.000Z",
        "status": "confirmed",
        "payment_status": "paid",
        "payment_method": "Razorpay",
        "assigned_nurse_name": "Sister Maya",
        "assigned_nurse_phone": "9830011223"
      }
    ],
    "ambulance": [
      {
        "id": 87,
        "ambulance_name": "Ambulance ICU",
        "pickup_area": "Park Street, Kolkata",
        "destination_area": "Alipore, Kolkata",
        "status": "completed",
        "fare_amount": 1400,
        "payment_status": "paid",
        "payment_method": "Razorpay",
        "transaction_id": "pay_xxx",
        "driver_name": "Dipak Kumar",
        "driver_phone": "9832778899",
        "vehicle_number": "WB 12 CD 9012"
      }
    ],
    "prescriptions": [
      {
        "id": 21,
        "delivery_type": "home_delivery",
        "home_delivery_location": "Park Street",
        "status": "pending",
        "prescription_image": "rx-1723100000000-123.png",
        "createdAt": "2026-12-08T10:31:02.000Z"
      }
    ]
  }
}
```

---

## Common Notes for the App Developer

1. **Base URL** — `https://appstromate.vercel.app` (staging/production). Keep `{baseUrl}/api/v1` as the API root.
2. **Auth header** — every Module 2–9 request needs `Authorization: Bearer <access_token>`. The access token lives **1 hour**; call `POST /api/v1/patient-auth/refresh` with the `refresh_token` before expiry.
3. **Tenant scoping** — the token carries the hospital; every response is already filtered by `hospital_id`. Never send `hospital_id` to read another tenant.
4. **Money format** — all amounts are **rupees (decimal)**, never paise; `amount_paise` is returned only by `payments/create-order` for Razorpay checkout.
5. **Dates** — `YYYY-MM-DD` in requests; responses return ISO-8601 UTC strings. Time-only values (`appointment_time`) are stored as `1970-01-01T<HH:mm>` — read the `HH:mm` part only.
6. **Status values** — `pending` → `confirmed` → `completed`, or `cancelled`. `payment_status`: `unpaid` | `pending` | `cash_pending` | `paid`.
7. **Environment** — Razorpay `key_id` comes from the backend; never hardcode keys in the app.

### Error Envelope
Every failure uses the same shape:
```json
{ "success": false, "message": "Human readable reason" }
```
| Status | Meaning |
|---|---|
| `400` | Validation failed — show `message` next to the field |
| `401` | Token missing/expired — refresh or re-login |
| `404` | Booking/id not found (or belongs to another patient) |
| `409` | Record no longer available (e.g. package deactivated) |
| `500` | Server error — retry, then contact support |
| `502` | Upstream failure (Razorpay / eRaktKosh) |
