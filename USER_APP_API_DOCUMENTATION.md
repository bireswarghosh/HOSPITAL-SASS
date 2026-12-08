# AppstroMed User App — Complete Mobile API Documentation

**Base URL (Production):** `https://appstromate.vercel.app`  
**Postman Collection:** Import `USER_APP_POSTMAN_COLLECTION.json` directly into Postman.  
**Authentication:** Bearer Token (`Authorization: Bearer <ACCESS_TOKEN>`) on all protected `/api/v1/patient/...` routes.

---

## Quick Integration Rules for Mobile Developers
1. **Multi-Tenant (`hospital_id` / `hospital_code`):** Every hospital has its own patients, ambulances, nurses, doctors, tests, packages, and Razorpay keys. Always pass `hospital_code` (or `hospital_id`) on login/signup if switching branches.
2. **Unified Payment Flow (All Paid Services):**
   - Step 1: Create Booking (`POST .../bookings/ambulance`, `nursing`, `diagnostic`, `package`, or `appointment`).
   - Step 2: Read payable amount (`fare_amount` for Ambulance after driver/fare assignment, `payable_amount` for Nursing, `due_amount`/`total_rate` for Diagnostic, `purchaseAmount` for Package, `booking_price` for Appointment).
   - Step 3 (Online Razorpay): Call `create-order` -> open Razorpay SDK with returned `key_id`, `order_id`, `amount_paise` -> call `verify` with `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature`.
   - Step 3 (Cash): Call `verify` with `{ "payment_method": "cash" }`.

---

## Module 1: Authentication & Profile

### 1.1 Hospital Lookup by Mobile
`GET /api/v1/patient/hospitals?mobileNo=9876543210` (Public)

**Response (`200 OK`):**
```json
{
  "success": true,
  "hospitals": [
    {
      "id": 1,
      "hospital_code": "LORDS",
      "name": "Lords Health Care",
      "logo": "https://res.cloudinary.com/..."
    }
  ]
}
```

### 1.2 Signup
`POST /api/v1/patient-auth/signup` (Public)
```json
{
  "fullName": "Rahul Das",
  "email": "rahul.das@example.com",
  "countryCode": "+91",
  "mobileNo": "9876543210",
  "gender": "Male",
  "password": "Password@123",
  "confirmPassword": "Password@123",
  "hospital_code": "LORDS",
  "device_id": "android-device-001"
}
```
**Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Signup successful. You are signed in.",
  "token": "<ACCESS_TOKEN>",
  "refresh_token": "<REFRESH_TOKEN>",
  "expires_in": 900,
  "patient": {
    "id": 140,
    "fullName": "Rahul Das",
    "email": "rahul.das@example.com",
    "mobileNo": "9876543210",
    "hospital_id": 1
  }
}
```

### 1.3 Signin
`POST /api/v1/patient-auth/signin` (Public)
```json
{
  "mobileNo": "9876543210",
  "password": "Password@123",
  "hospital_code": "LORDS",
  "device_id": "android-device-001"
}
```
**Response (`200 OK`):** Same structure as Signup (`token`, `refresh_token`, `patient`).

### 1.4 Refresh Token / Profile / Forgot Password / Signout
- `POST /api/v1/patient-auth/refresh` -> `{ "refresh_token": "<REFRESH_TOKEN>" }` -> returns new `token` & `refresh_token`.
- `GET /api/v1/patient-auth/me` -> returns `{ "success": true, "patient": { ... } }`.
- `PUT /api/v1/patient/records` -> `{ "fullName": "...", "gender": "...", "age": 30, "bloodGroup": "O+" }`.
- `POST /api/v1/patient-auth/forgot-password` -> `{ "identifier": "rahul.das@example.com" }`.
- `POST /api/v1/patient-auth/verify-otp` -> `{ "identifier": "...", "otp": "123456" }` -> `{ "reset_token": "..." }`.
- `POST /api/v1/patient-auth/reset-password` -> `{ "reset_token": "...", "password": "NewPassword@123" }`.
- `POST /api/v1/patient-auth/signout` -> `{ "refresh_token": "..." }` or `{ "all_devices": true }`.

---

## Module 2: Ambulance (Categories, Book, Active/Previous History, Driver & Fare, Payment)

### 2.1 List Ambulance Categories
`GET /api/v1/patient/ambulances`
```json
{
  "success": true,
  "ambulances": [
    {
      "id": 45,
      "name": "Ambulance ICU",
      "logo": "https://res.cloudinary.com/...",
      "description": "ICU ventilator ambulance"
    }
  ]
}
```

### 2.2 Book Ambulance
`POST /api/v1/patient/bookings/ambulance`
```json
{
  "ambulance_id": 45,
  "pickup_area": "Park Street, Kolkata",
  "pickup_address": "12 Park Street, Kolkata, West Bengal - 700016",
  "destination_area": "Alipore, Kolkata",
  "destination_address": "CMRI Hospital, 7/2 Diamond Harbour Road, Alipore - 700027",
  "phone_number": "+919570325649",
  "notes": "Patient requires oxygen support"
}
```
**Response (`201 Created` — Full Booking Object):**
```json
{
  "success": true,
  "message": "Ambulance ICU booked successfully",
  "booking": {
    "id": 87,
    "ambulance_id": 45,
    "ambulance_name": "Ambulance ICU",
    "pickup_area": "Park Street, Kolkata",
    "pickup_address": "12 Park Street, Kolkata, West Bengal - 700016",
    "destination_area": "Alipore, Kolkata",
    "destination_address": "CMRI Hospital, 7/2 Diamond Harbour Road, Alipore - 700027",
    "name": "Akash",
    "patient_name": "Akash",
    "phone_number": "+919570325649",
    "phone": "+919570325649",
    "status": "pending",
    "patient_id": 140,
    "hospital_id": 1,
    "driver_id": null,
    "driver_name": null,
    "driver_phone": null,
    "vehicle_number": null,
    "fare_amount": 0,
    "payment_status": "unpaid",
    "payment_method": "Cash",
    "transaction_id": null,
    "notes": "Patient requires oxygen support",
    "createdAt": "2026-12-08T14:30:00.000Z",
    "updatedAt": "2026-12-08T14:30:00.000Z"
  }
}
```

### 2.3 My Ambulance Bookings (Split into `activeRequests` & `previousRequests`)
`GET /api/v1/patient/records?tab=ambulance`
```json
{
  "success": true,
  "tab": "ambulance",
  "pickupRequests": [ ... ],
  "activeRequests": [
    {
      "id": 87,
      "ambulance_id": 45,
      "ambulance_name": "Ambulance ICU",
      "pickup_area": "Park Street, Kolkata",
      "pickup_address": "12 Park Street, Kolkata - 700016",
      "destination_area": "Alipore, Kolkata",
      "destination_address": "CMRI Hospital, Alipore - 700027",
      "name": "Akash",
      "phone_number": "+919570325649",
      "status": "accepted",
      "driverAssigned": true,
      "driver_id": 3,
      "driver_name": "Dipak Kumar",
      "driver_phone": "9832778899",
      "vehicle_number": "WB 12 CD 9012",
      "fare_amount": 1400,
      "payment_status": "unpaid",
      "payment_method": "Cash",
      "transaction_id": null,
      "canPayOnline": true,
      "notes": "Patient requires oxygen support",
      "createdAt": "2026-12-08T14:30:00.000Z"
    }
  ],
  "previousRequests": [ ... ]
}
```

### 2.4 Track Assigned Driver & Fare
`GET /api/v1/patient/bookings/ambulance/{bookingId}/driver`
```json
{
  "success": true,
  "bookingId": 87,
  "status": "accepted",
  "assigned": true,
  "fare_amount": 1400,
  "payment_status": "unpaid",
  "payment_method": "Cash",
  "transaction_id": null,
  "driver": {
    "id": 3,
    "name": "Dipak Kumar",
    "phone": "9832778899",
    "vehicleNumber": "WB 12 CD 9012",
    "assignedAt": "2026-12-08T14:35:00.000Z"
  },
  "booking": { ... }
}
```

### 2.5 Pay for Ambulance (Razorpay Online OR Cash)
- **Create Order:** `POST /api/v1/patient/bookings/ambulance/{bookingId}/payment/create-order` -> `{ "amount": 1400 }` (optional; defaults to admin `fare_amount`)
  ```json
  {
    "success": true,
    "order_id": "order_P123456789",
    "amount": 1400,
    "amount_paise": 140000,
    "currency": "INR",
    "key_id": "rzp_live_xxx",
    "booking_type": "ambulance",
    "booking_id": 87
  }
  ```
- **Verify Payment / Cash:** `POST /api/v1/patient/bookings/ambulance/{bookingId}/payment/verify`
  ```json
  {
    "payment_method": "razorpay",
    "razorpay_order_id": "order_P123456789",
    "razorpay_payment_id": "pay_P987654321",
    "razorpay_signature": "hmac_sha256_hex"
  }
  ```
  *(For Cash, send `{ "payment_method": "cash" }`)*

---

## Module 3: Nursing Care (Packages, Nurses, Book, Active/Previous History, Payment)

- `GET /api/v1/patient/nursing-packages` -> `{ "success": true, "packages": [...] }`
- `GET /api/v1/patient/nurses` -> `{ "success": true, "nurses": [...] }`
- `POST /api/v1/patient/bookings/nursing`
  ```json
  {
    "nursing_package_id": 1,
    "start_date": "2026-12-10",
    "end_date": "2026-12-15",
    "address": "14B Park Street, Kolkata 700016",
    "preferred_nurse_id": 1
  }
  ```
  **Response (`201 Created`):** Full `booking` object with `package_name`, `duration`, `price`, `advance_booking_price`, `payment_status`, `payment_method`, `assigned_nurse_*`.
- `GET /api/v1/patient/records?tab=nursing` -> returns `bookings`, `activeBookings`, `previousBookings` (each with `nurseAssigned`, `payable_amount`, `canPayOnline`, `payment_status`, `assigned_nurse_name`, `assigned_nurse_phone`).
- `POST /api/v1/patient/bookings/nursing/{bookingId}/payment/create-order` -> `{ "amount": 1500 }` (optional)
- `POST /api/v1/patient/bookings/nursing/{bookingId}/payment/verify` -> `{ "payment_method": "razorpay" | "cash", "razorpay_order_id", "razorpay_payment_id", "razorpay_signature" }`

---

## Module 4: Diagnostic Bookings & 5km Radius Check

- `GET /api/v1/patient/diagnostic-tests` -> returns `{ "success": true, "tests": [{ "id": 12, "name": "CBC", "code": "CBC", "rate": 450, "delivery": "Same Day" }] }`
- `POST /api/v1/patient/check-distance` -> `{ "lat": 22.5726, "lng": 88.3639 }` -> returns `{ "success": true, "data": { "distance_km": 4.72, "max_radius_km": 5, "is_allowed": true, "message": "..." } }`
- `POST /api/v1/patient/bookings/diagnostic`
  ```json
  {
    "test_id": 12,
    "appointment_date": "2026-12-10",
    "appointment_time": "09:30",
    "collection_type": "center_visit",
    "address": "Optional if home_collection"
  }
  ```
- `GET /api/v1/patient/records?tab=diagnostic` -> full diagnostic bookings (`total_rate`, `advance_amount`, `due_amount`, `razorpay_payment_id`, `case_entry_id`, `case_entry_status`).
- **Payment:** `POST /api/v1/patient/payments/create-order` & `verify` with `"booking_type": "diagnostic"`.

---

## Module 5: Health Packages (Normal & Diagnostic)

- `GET /api/v1/patient/health-packages?type=normal` (or `?type=diagnostic`)
- `POST /api/v1/patient/bookings/package` -> `{ "package_id": 1, "payment_method": "UPI", "notes": "Morning fasting slot" }`
- `GET /api/v1/patient/records?tab=packages` -> full package purchases (`packageId`, `packageName`, `packageType`, `purchaseAmount`, `paymentMethod`, `paymentStatus`, `purchaseDate`).
- **Payment:** `POST /api/v1/patient/payments/create-order` & `verify` with `"booking_type": "package"`.

---

## Module 6: Prescription Delivery (Multipart Image Upload)

- `GET /api/v1/patient/prescription-deliveries` -> returns `deliveries` with full Cloudinary `prescription_image` URLs.
- `POST /api/v1/patient/prescription-deliveries` (`multipart/form-data`: `delivery_type` = `home_delivery` | `hospital_pickup`, `home_delivery_location`, `home_delivery_address`, `prescription_image` file).

---

## Module 7: Medicine Reminders

- `GET /api/v1/patient/medicine-reminders`
- `POST /api/v1/patient/medicine-reminders` -> `{ "medicine_name": "Metformin", "dosage": "500 mg", "frequency": "daily", "times": ["08:00", "20:00"], "start_date": "2026-12-03", "notes": "After food", "active": true }`

---

## Module 8: Blood Availability & App Banners

- `GET /api/v1/patient/blood-availability?stateCode=19&districtCode=342&bloodGroup=all`
- `GET /api/v1/patient/app-banners`

---

## Module 9: Doctors, Appointments, Unified Razorpay Payments & All History

- `GET /api/v1/patient/doctors` -> returns `doctors` with `id`, `doctor_name`, `speciality`, `qualification`, `online_rate`, `offline_rate`, `canBookOnline`, `canBookOffline`, `schedule`, `photo`.
- `POST /api/v1/patient/bookings/appointment` -> `{ "doctor_id": 1, "appointment_type": "video" | "clinic", "date": "2026-12-20", "time": "10:30", "problem": "Checkup" }`.
- `POST /api/v1/patient/payments/create-order` -> `{ "booking_type": "ambulance" | "nursing" | "diagnostic" | "package" | "appointment", "booking_id": 1, "amount": 500 }`
- `POST /api/v1/patient/payments/verify` -> `{ "booking_type": "...", "booking_id": 1, "payment_method": "razorpay" | "cash", "razorpay_order_id": "...", "razorpay_payment_id": "...", "razorpay_signature": "..." }`
- `GET /api/v1/patient/records?tab=all` -> returns unified `history` containing `appointments`, `diagnostic`, `packages`, `nursing`, `ambulance`, and `prescriptions` together.
