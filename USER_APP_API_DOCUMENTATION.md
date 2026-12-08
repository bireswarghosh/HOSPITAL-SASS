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

### 4. Track Assigned Driver
Returns the assigned driver's name, phone, vehicle number, and booking status for `{bookingId}`.

- **Endpoint:** `GET /api/v1/patient/bookings/ambulance/{bookingId}/driver`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/bookings/ambulance/1/driver" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

---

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
Returns the signed-in patient's nursing bookings, including admin-updated status, payment status, and assigned nurse details.

- **Endpoint:** `GET /api/v1/patient/records?tab=nursing`
- **Auth:** `Authorization: Bearer <ACCESS_TOKEN>`

```bash
curl -X GET "https://appstromate.vercel.app/api/v1/patient/records?tab=nursing" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Accept: application/json"
```

---

---

## Module 4: Diagnostic Bookings (Phase 4)

- `GET /api/v1/patient/diagnostic-tests` — List hospital-scoped diagnostic tests (returns `id` / `TestId`, `name`, `code`, `rate`)
- `POST /api/v1/patient/check-distance` — Check if patient coordinates (`lat`, `lng`) are within the 5 km home collection / home delivery radius
- `POST /api/v1/patient/bookings/diagnostic` — Book a diagnostic test (`test_id`, `appointment_date`, `appointment_time`, `collection_type`: `center_visit` | `home_collection`, `address`)
- `GET /api/v1/patient/records?tab=diagnostic` — My diagnostic bookings

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/bookings/diagnostic" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "test_id": 1,
    "appointment_date": "2026-12-10",
    "appointment_time": "09:30",
    "collection_type": "center_visit"
  }'
```

---

## Module 5: Health Packages (Phase 5)

- `GET /api/v1/patient/health-packages?type=normal` or `?type=diagnostic` — List hospital-scoped health packages (filter by `normal` or `diagnostic`)
- `POST /api/v1/patient/bookings/package` — Purchase/book a health package (`package_id`, `payment_method`, `notes`)
- `GET /api/v1/patient/records?tab=packages` — My package purchases

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/bookings/package" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "package_id": 1,
    "payment_method": "UPI",
    "notes": "Morning fasting slot"
  }'
```

---

## Module 6: Prescription Delivery (Phase 6)

- `GET /api/v1/patient/prescription-deliveries` — List my prescription delivery requests
- `POST /api/v1/patient/prescription-deliveries` — Create delivery request (`multipart/form-data`: `delivery_type`, `home_delivery_location`, `home_delivery_address`, `prescription_image`)

---

## Module 7: Medicine Reminders (Phase 7)

- `GET /api/v1/patient/medicine-reminders` — List my reminders
- `POST /api/v1/patient/medicine-reminders` — Create reminder (`medicine_name`, `dosage`, `frequency`, `times`, `start_date`, `end_date`, `notes`, `active`)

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
    "notes": "After food",
    "active": true
  }'
```

---

## Module 8: Blood Availability & App Banners (Phase 8)

- `GET /api/v1/patient/blood-availability?stateCode=19&districtCode=342&bloodGroup=all` — Live blood bank stock
- `GET /api/v1/patient/app-banners` — Active home-screen banners for the patient's hospital

---

---

## Module 9: Payments & All History (Phase 9)

- `GET /api/v1/patient/doctors` — List hospital-scoped doctors with `online_rate`, `offline_rate`, `canBookOnline` (`online_rate > 0`), `canBookOffline` (`offline_rate > 0`), `schedule` (`telemedicine_schedule`), `speciality`, `qualification`, `photo`
- `POST /api/v1/patient/bookings/appointment` — Book doctor appointment (`doctor_id`, `appointment_type`: `"video" | "clinic"`, `date`, `time`, `problem`). Rejects `video` if `online_rate <= 0` and rejects `clinic` if `offline_rate <= 0`.
- `POST /api/v1/patient/payments/create-order` — Create a Razorpay order for any booking (`booking_type`: `"ambulance" | "nursing" | "diagnostic" | "package" | "appointment"`, `booking_id`, optional `amount`). Uses the booking's `hospital_id` Razorpay credentials.
- `POST /api/v1/patient/payments/verify` — Verify Razorpay HMAC signature (`payment_method`: `"razorpay"`, `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature`) OR mark `"cash"` (`payment_method`: `"cash"`). Confirms the booking and notifies the hospital admin.
- `GET /api/v1/patient/records?tab=all` — Unified **All History** endpoint returning `appointments`, `diagnostic`, `packages`, `nursing`, `ambulance`, and `prescriptions` together (in addition to per-module tabs).

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/payments/create-order" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "booking_type": "ambulance",
    "booking_id": 1
  }'
```

```bash
curl -X POST "https://appstromate.vercel.app/api/v1/patient/payments/verify" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "booking_type": "ambulance",
    "booking_id": 1,
    "payment_method": "razorpay",
    "razorpay_order_id": "order_xxx",
    "razorpay_payment_id": "pay_xxx",
    "razorpay_signature": "hmac_sha256_hex"
  }'
```

**Create Order Response (`200 OK`):**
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

**Verify Payment Response (`200 OK`):**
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
