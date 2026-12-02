# Appstromed SaaS Booking App — API Documentation & Developer Handbook
*(স্যাস বুকিং অ্যাপ এপিআই ডকুমেন্টেশন ও ডেভেলপার হ্যান্ডবুক)*

> **লক্ষ্য:** এই ডকুমেন্টেশনটি মোবাইল অ্যাপ ডেভেলপার (Flutter / React Native / iOS / Android) এবং ফ্রন্টএন্ড টিমের কাছে সরাসরি হ্যান্ডওভার করার জন্য প্রস্তুত করা হয়েছে।  
> এতে মাল্টি-টেন্যান্সি হসপিটাল সিলেকশন, ব্র্যান্ডিং (লোগো, অ্যাড্রেস, ফটো), পূর্ণ অথেন্টিকেশন ও অথরাইজেশন লাইফসাইকেল (রেজিস্টার, লগইন, সেশন, টোকেন রিফ্রেশ, ফরগট পাসওয়ার্ড, লগআউট) এবং ১৫টি বুকিং অ্যাপ মডিউলের বিস্তারিত এন্ডপয়েন্ট ও টেস্ট রেজাল্ট দেওয়া হয়েছে।

---

## 🌐 ১. সার্ভার এনভায়রনমেন্ট ও বেস ইউআরএল (Base URLs)

| এনভায়রনমেন্ট | Base URL | ব্যবহারের ক্ষেত্র |
|---|---|---|
| **Localhost (PC Browser)** | `http://127.0.0.1:3000` | লোকাল ডেভেলপমেন্ট ও পিউসি টেস্টিং |
| **Android Emulator** | `http://10.0.2.2:3000` | অ্যান্ড্রয়েড এমুলেটরে লোকাল এপিআই কল |
| **Physical Phone (Wi-Fi)** | `http://<আপনার-পিসির-আইপি>:3000` | একই ওয়াইফাইতে ফিজিক্যাল মোবাইলে টেস্ট |
| **Production (Live Vercel)** | `https://appstromed-saas-three.vercel.app` | লাইভ প্রোডাকশন অ্যাপ ও বিল্ড |

---

## 📑 ২. সোয়্যাগার ও পোস্টম্যান ডাউনলোড লিঙ্ক (Interactive Swagger & Postman)

- **ইন্টারেক্টিভ সোয়্যাগার টেস্ট রানার পেজ (Live Test Runner):**  
  👉 [http://127.0.0.1:3000/saas-booking-api](http://127.0.0.1:3000/saas-booking-api)  
  *(ডানদিকের লাইভ কনসোলে যেকোনো এপিআই রান/এক্সিকিউট করে ইনস্ট্যান্ট রেসপন্স দেখা যায়)*
- **OpenAPI 3.1 Swagger JSON স্পেসিফিকেশন:**  
  👉 `GET /api/docs/booking-swagger` ([http://127.0.0.1:3000/api/docs/booking-swagger](http://127.0.0.1:3000/api/docs/booking-swagger))
- **রেডি-টু-ইমপোর্ট পোস্টম্যান কালেকশন (Postman Collection v2.1):**  
  👉 `GET /api/docs/booking-postman` ([http://127.0.0.1:3000/api/docs/booking-postman](http://127.0.0.1:3000/api/docs/booking-postman))

---

## 🏥 ৩. হসপিটাল সিলেকশন ও ব্র্যান্ডিং আর্কিটেকচার (Multi-Tenant Branding)

মোবাইল অ্যাপে প্রথমে ইউজার যখন মোবাইল নম্বর টাইপ করে, তখন অ্যাপটি সংশ্লিষ্ট হসপিটালের বিস্তারিত ব্র্যান্ডিং তথ্য লোড করে:

### 🔹 ৩.১ হসপিটাল ও ব্র্যান্ডিং ফেচ (Hospital Lookup)
- **Method:** `GET`
- **Endpoint:** `/api/v1/patient/hospitals?mobileNo=9876543210`
- **Headers:** None (Public)
- **Response Sample:**
```json
{
  "success": true,
  "data": {
    "hospitals": [
      {
        "id": 2,
        "code": "LORDS",
        "name": "LORDS HEALTH CARE (NURSING HOME)",
        "logo": "/assets/lords.png?t=1782839128742",
        "image": "/assets/lords.png?t=1782839128742",
        "logoUrl": "/assets/lords.png?t=1782839128742",
        "city": "Howrah"
      }
    ]
  }
}
```
> **অ্যাপের জন্য নোট:**  
> রেসপন্সে পাওয়া `logo` / `logoUrl` টিকে বেস ইউআরএলের সঙ্গে যুক্ত করে (`http://127.0.0.1:3000/assets/lords.png` বা প্রোডাকশন ইউআরএল) অ্যাপের হেডারে লোগো হিসেবে দেখাতে হবে।  
> `code: "LORDS"` ভ্যালুটি সাইনইন ও সাইনআপ বডিতে `hospital_code` হিসেবে পাঠাতে হবে।

---

## 🔐 ৪. অথেন্টিকেশন ও অথরাইজেশন লাইফসাইকেল (Authentication & Token Lifecycle)

### 🔹 ৪.১ পেশেন্ট সাইনআপ / রেজিস্ট্রেশন (Patient Register)
- **Method:** `POST`
- **Endpoint:** `/api/v1/patient-auth/signup`
- **Headers:** `Content-Type: application/json`
- **Request Body:**
```json
{
  "fullName": "Akash Kumar",
  "email": "akash@example.com",
  "countryCode": "+91",
  "mobileNo": "9876543210",
  "gender": "Male",
  "password": "Password@123",
  "confirmPassword": "Password@123",
  "hospital_code": "LORDS"
}
```
- **Response (201 Created):**
```json
{
  "message": "Signup successful. You are signed in.",
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "access_token": "eyJhbGciOiJIUzI1NiJ9...",
  "patient": {
    "id": 170,
    "fullName": "Akash Kumar",
    "mobileNo": "9876543210",
    "hospitalCode": "LORDS"
  }
}
```

---

### 🔹 ৪.২ পেশেন্ট লগইন (Patient Signin)
- **Method:** `POST`
- **Endpoint:** `/api/v1/patient-auth/signin`
- **Headers:** `Content-Type: application/json`
- **Request Body:**
```json
{
  "mobileNo": "9876543210",
  "password": "Password@123",
  "hospital_code": "LORDS"
}
```
- **Response (200 OK):**
```json
{
  "message": "Signin successful",
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "access_token": "eyJhbGciOiJIUzI1NiJ9...",
  "refresh_token": "wctbTRlu6bVpsAqUPLMys9hjnkQme4U3J3feLkqsmvcdV2Jm4T8MIZUk40o8oNZm",
  "token_type": "Bearer",
  "expires_in": 3600,
  "refresh_expires_in": 2592000,
  "patient": {
    "id": 97,
    "fullName": "Akash Kumar",
    "email": "appstrice@gmail.com",
    "countryCode": "+91",
    "mobileNo": "9876543210",
    "hospitalId": 2,
    "hospitalCode": "LORDS",
    "hospital": {
      "id": 2,
      "code": "LORDS",
      "name": "LORDS HEALTH CARE (NURSING HOME)",
      "logo": "/assets/lords.png?t=1782839128742",
      "city": "Howrah"
    }
  }
}
```
> **টোকেন সংরক্ষণের নিয়ম:**  
> মোবাইল অ্যাপে `token` (JWT Access Token) এবং `refresh_token` কে এনক্রিপ্টেড সিকিউর স্টোরেজে (Flutter Secure Storage / iOS Keychain / Android EncryptedSharedPreferences) সংরক্ষণ করতে হবে।

---

### 🔹 ৪.৩ পেশেন্ট সেশন ভেরিফিকেশন (Current Patient Profile & Session)
- **Method:** `GET`
- **Endpoint:** `/api/v1/patient/session`
- **Headers:**  
  `Authorization: Bearer <access_token>`
- **Response (200 OK):**
```json
{
  "success": true,
  "patient": {
    "id": 97,
    "fullName": "Akash Kumar",
    "email": "appstrice@gmail.com",
    "mobileNo": "9876543210",
    "hospital_id": 2,
    "hospitalCode": "LORDS",
    "hospital": {
      "id": 2,
      "code": "LORDS",
      "name": "LORDS HEALTH CARE (NURSING HOME)",
      "logo": "/assets/lords.png?t=1782839128742",
      "city": "Howrah"
    }
  }
}
```

---

### 🔹 ৪.৪ টোকেন রিনিউয়াল / রিফ্রেশ (Token Refresh)
- **Method:** `POST`
- **Endpoint:** `/api/v1/patient-auth/refresh`
- **Headers:** `Content-Type: application/json`
- **Request Body:**
```json
{
  "refresh_token": "wctbTRlu6bVpsAqUPLMys9hjnkQme4U3J3feLkqsmvcdV2Jm4T8MIZUk40o8oNZm"
}
```
- **Response (200 OK):**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiJ9.eyJw...",
  "token": "eyJhbGciOiJIUzI1NiJ9.eyJw...",
  "refresh_token": "mIue28hG1s1UteVWYTKxgT_STpCfaLI1MpwvvLn0Ap46-zkepeUdU4HXcL0ab_8x",
  "token_type": "Bearer",
  "expires_in": 3600,
  "refresh_expires_in": 2592000,
  "patientId": 97,
  "hospitalId": 2
}
```

---

### 🔹 ৪.৫ ফরগট পাসওয়ার্ড / ওটিপি রিকভারি (Forgot Password)
- **Method:** `POST`
- **Endpoint:** `/api/v1/patient-auth/forgot-password`
- **Headers:** `Content-Type: application/json`
- **Request Body:**
```json
{
  "identifier": "appstrice@gmail.com"
}
```
*(অথবা ফোন নম্বর `{ "identifier": "9876543210" }`)*
- **Response (200 OK):**
```json
{
  "success": true,
  "message": "Verification code sent. Enter the 6-digit code from your email to continue. It expires in 10 minutes.",
  "channel": "email",
  "destination": "ap*******@gmail.com",
  "expires_in": 600
}
```

---

### 🔹 ৪.৬ পাসওয়ার্ড রিসেট (Reset Password with Token/OTP)
- **Method:** `POST`
- **Endpoint:** `/api/v1/patient-auth/reset-password`
- **Headers:** `Content-Type: application/json`
- **Request Body:**
```json
{
  "token": "<EMAIL_RESET_TOKEN_OR_OTP>",
  "password": "NewSecurePassword@123"
}
```
- **Response (200 OK):**
```json
{
  "success": true,
  "message": "Password updated successfully. You can now sign in with your new password."
}
```

---

### 🔹 ৪.৭ পেশেন্ট লগআউট / সাইনআউট (Signout)
- **Method:** `POST`
- **Endpoint:** `/api/v1/patient-auth/signout`
- **Headers:** `Content-Type: application/json`
- **Request Body:**
```json
{
  "refresh_token": "wctbTRlu6bVpsAqUPLMys9..."
}
```
- **Response (200 OK):**
```json
{
  "success": true,
  "message": "Signed out.",
  "scope": "token"
}
```

---

### 🔹 ৪.৮ স্টাফ / সুপার এডমিন লগইন (Staff Admin Login)
- **Method:** `POST`
- **Endpoint:** `/api/auth/login`
- **Headers:** `Content-Type: application/json`
- **Request Body:**
```json
{
  "username": "bireswar",
  "password": "bireswar"
}
```
- **Response (200 OK):**
```json
{
  "message": "Login successful",
  "userId": 48,
  "userName": "bireswar",
  "adminLevel": 1,
  "hospital": {
    "id": 2,
    "slug": "lords-health-care",
    "name": "LORDS HEALTH CARE (NURSING HOME)"
  }
}
```
*HTTP-only Cookie সেট হয়: `session=...; Path=/; HttpOnly; SameSite=lax`*

---

### 🔹 ৪.৯ স্টাফ সেশন ভেরিফিকেশন (Staff Admin Me)
- **Method:** `GET`
- **Endpoint:** `/api/auth/me`
- **Headers:** `Cookie: session=...`
- **Response (200 OK):**
```json
{
  "user": {
    "userId": 48,
    "userName": "bireswar",
    "adminLevel": 1,
    "userRoleId": 0,
    "active": "Y"
  },
  "hospital": {
    "id": 2,
    "slug": "lords-health-care",
    "code": "LORDS",
    "name": "LORDS HEALTH CARE (NURSING HOME)",
    "status": "active"
  }
}
```

---

### 🔹 ৪.১০ স্টাফ লগআউট (Staff Admin Logout)
- **Method:** `POST`
- **Endpoint:** `/api/auth/logout`
- **Headers:** `Cookie: session=...`
- **Response (200 OK):**
```json
{
  "message": "Logout successful"
}
```

---

## 📦 ৫. ১৫টি বুকিং অ্যাপ মডিউলের সম্পূর্ণ Full-CRUD এপিআই চার্ট (GET, POST, PUT, PATCH, DELETE)

প্রতিটি কল করার সময় মোবাইল অ্যাপ থেকে `Authorization: Bearer <token>` হেডার পাঠাতে হবে:

### 🔹 মডিউল ১: All Patient List (`/Patient-list`)
- `GET /api/booking-patients?page=1&limit=25&search=` — পেজিনেটেড পেশেন্ট তালিকা (GET)
- `GET /api/booking-patients/{id}` — নির্দিষ্ট পেশেন্টের বিস্তারিত তথ্য (GET)
- `PUT /api/booking-patients/{id}` — পেশেন্টের নাম, ইমেইল, ফোন আপডেট (PUT)
- `PATCH /api/booking-patients/{id}/status` — পেশেন্ট একটিভ/ডিএকটিভ স্ট্যাটাস টগল (PATCH)
- `POST /api/booking-patients/{id}/credentials` — পেশেন্টকে ফোনে SMS/Email ক্রেডেনশিয়াল পাঠানো (POST)

### 🔹 মডিউল ২: Ambulance Category (`/ambulance-list`)
- `GET /api/ambulances` — সমস্ত অ্যাম্বুলেন্স ক্যাটাগরি তালিকা (GET)
- `GET /api/ambulances/{id}` — নির্দিষ্ট অ্যাম্বুলেন্সের বিবরণ (GET)
- `POST /api/ambulances` — নতুন অ্যাম্বুলেন্স ক্যাটাগরি ও ফটো যোগ করা (POST)
- `PUT /api/ambulances/{id}` — অ্যাম্বুলেন্সের নাম ও ফটো আপডেট (PUT)
- `DELETE /api/ambulances/{id}` — অ্যাম্বুলেন্স ক্যাটাগরি মুছে ফেলা (DELETE)
- `GET /api/v1/ambulance/drivers` — অ্যাক্টিভ অ্যাম্বুলেন্স ড্রাইভারদের লাইভ স্ট্যাটাস (GET)

### 🔹 মডিউল ৩: Ambulance Booking Requests (`/pickup-requests`)
- `GET /api/pickup-requests?page=1&limit=25` — সমস্ত পিকআপ রিকোয়েস্ট তালিকা (GET)
- `GET /api/pickup-requests/{id}` — নির্দিষ্ট পিকআপ রিকোয়েস্ট ডিটেইলস (GET)
- `POST /api/pickup-requests` — নতুন ইমার্জেন্সি পিকআপ রিকোয়েস্ট সাবমিট (POST)
- `PUT /api/pickup-requests/{id}` — পিকআপ ঠিকানা, অ্যাম্বুলেন্স বা স্ট্যাটাস আপডেট (PUT)
- `DELETE /api/pickup-requests/{id}` — পিকআপ রিকোয়েস্ট বাতিল/মুছে ফেলা (DELETE)

### 🔹 মডিউল ৪: Blood Availability (`/blood-availability`)
- `GET /api/blood-availability?stateCode=WB&districtCode=338&bloodGroup=O+` — রক্তের স্টক ও ব্যাংক সার্চ (GET)
- `GET /api/blood-availability/districts?stateCode=WB` — ফিল্টারের জন্য জেলার তালিকা (GET)

### 🔹 মডিউল ৫: Nursing Care Category (`/nurshing_care`)
- `GET /api/nursing` — সমস্ত হোম নার্সিং সার্ভিস তালিকা (GET)
- `GET /api/nursing/{id}` — নির্দিষ্ট নার্সিং কেয়ার সার্ভিস ডিটেইলস (GET)
- `POST /api/nursing` — নতুন নার্সিং সার্ভিস ক্যাটাগরি তৈরি (POST)
- `PUT /api/nursing/{id}` — নার্সিং কেয়ার সার্ভিস এডিট (PUT)
- `DELETE /api/nursing/{id}` — নার্সিং সার্ভিস ডিলিট (DELETE)
- `GET /api/nursing/packages` — নার্সিং সাবস্ক্রিপশন প্যাকেজ তালিকা (GET)
- `POST /api/nursing/packages` — নতুন নার্সিং প্যাকেজ তৈরি (POST)
- `PUT /api/nursing/packages/{id}` — নার্সিং প্যাকেজ এডিট (PUT)
- `DELETE /api/nursing/packages/{id}` — নার্সিং প্যাকেজ ডিলিট (DELETE)

### 🔹 মডিউল ৬: Nursing Booking (`/nursing-bookings`)
- `GET /api/nursing-bookings?page=1&limit=25` — সমস্ত নার্সিং বুকিং তালিকা (GET)
- `GET /api/nursing-bookings/{id}` — নির্দিষ্ট বুকিং ডিটেইলস (GET)
- `POST /api/nursing-bookings` — নতুন হোম নার্সিং বুকিং সাবমিট (POST)
- `PUT /api/nursing-bookings/{id}` — বুকিং সময়, ঠিকানা বা স্ট্যাটাস এডিট (PUT)
- `POST /api/nursing-bookings/{id}/assign` — বুকিংয়ে সিস্টার/নার্স অ্যাসাইন করা (POST)
- `DELETE /api/nursing-bookings/{id}` — নার্সিং বুকিং বাতিল/মুছে ফেলা (DELETE)

### 🔹 মডিউল ৭: Diagnostic Bookings (`/DiagnosticBookingList`)
- `GET /api/v1/diagnostic-bookings?page=1&limit=25` — সমস্ত ল্যাব টেস্ট বুকিং তালিকা (GET)
- `POST /api/v1/diagnostic-bookings` — হোম স্যাম্পল কালেকশন সহ নতুন টেস্ট বুকিং (POST)
- `PUT /api/v1/diagnostic-bookings/{id}` — টেস্ট বুকিং স্ট্যাটাস আপডেট (sample collected, completed) (PUT)
- `DELETE /api/v1/diagnostic-bookings/{id}` — ডায়াগনস্টিক টেস্ট বুকিং বাতিল (DELETE)

### 🔹 মডিউল ৮: Medicine Reminders (`/medicine-reminders`)
- `GET /api/medicine-reminders` — পেশেন্টের মেডিসিন রিমাইন্ডার তালিকা (GET)
- `POST /api/medicine-reminders` — নতুন ওষুধের রিমাইন্ডার তৈরি (POST)
- `PATCH /api/medicine-reminders/{id}` — রিমাইন্ডার অন বা অফ টগল করা (PATCH)
- `DELETE /api/medicine-reminders/{id}` — রিমাইন্ডার মুছে ফেলা (DELETE)
- `POST /api/v1/patient/medicine-reminders/{id}/log` — ওষুধ খাওয়া বা বাদ দেওয়ার লগ রেকর্ড (POST)

### 🔹 মডিউল ৯: Package Booking List (`/PackageManagement`)
- `GET /api/health-packages` — সমস্ত প্রিভেন্টিভ হেলথ প্যাকেজ তালিকা (GET)
- `GET /api/health-packages/{id}` — নির্দিষ্ট প্যাকেজের টেস্ট তালিকা (GET)
- `POST /api/health-packages` — নতুন হেলথ চেকআপ প্যাকেজ তৈরি (POST)
- `PUT /api/health-packages/{id}` — প্যাকেজের মূল্য ও বিবরণ এডিট (PUT)
- `PATCH /api/health-packages/{id}/toggle-status` — প্যাকেজ একটিভ বা ইনঅ্যাক্টিভ টগল (PATCH)
- `DELETE /api/health-packages/{id}` — প্যাকেজ ডিলিট (DELETE)

### 🔹 মডিউল ১০: Prescription Delivery (`/prescription-delivery`)
- `GET /api/prescription-deliveries?page=1&limit=25` — সমস্ত প্রেসক্রিপশন অর্ডার তালিকা (GET)
- `GET /api/prescription-deliveries/{id}` — নির্দিষ্ট অর্ডারের প্রেসক্রিপশন ছবি ও তথ্য (GET)
- `POST /api/prescription-deliveries` — প্রেসক্রিপশন ছবি আপলোড করে অর্ডার প্লেস (POST)
- `PUT /api/prescription-deliveries/{id}` — প্রেসক্রিপশন ডেলিভারি এডিট (PUT)
- `PUT /api/prescription-deliveries/{id}/status` — ডেলিভারি স্ট্যাটাস চেঞ্জ (pending, confirmed, delivered, cancelled) (PUT)
- `DELETE /api/prescription-deliveries/{id}` — প্রেসক্রিপশন অর্ডার মুছে ফেলা (DELETE)

### 🔹 মডিউল ১১: Doctor Wise Appointments (`/doctor-wise-appointments`)
- `GET /api/appointments?page=1&limit=25` — সমস্ত ডাক্তার অ্যাপয়েন্টমেন্ট তালিকা (GET)
- `GET /api/telemedicine/doctors/active` — অ্যাক্টিভ বিশেষজ্ঞ ডাক্তার ও ফি তালিকা (GET)
- `POST /api/v1/patient/bookings/appointment` — মোবাইল অ্যাপ থেকে ডাক্তার দেখানো বুক করা (POST)
- `PUT /api/appointments/{id}/status` — অ্যাপয়েন্টমেন্ট গ্রহণ বা সম্পন্ন করা (accepted, completed, cancelled) (PUT)
- `PUT /api/appointments/{id}/reschedule` — অ্যাপয়েন্টমেন্টের তারিখ ও স্লট রিশিডিউল (PUT)
- `PUT /api/appointments/{id}/cancel` — কারণ উল্লেখ করে অ্যাপয়েন্টমেন্ট বাতিল (PUT)

### 🔹 মডিউল ১২: Generic Medicine Management (`/GenericMedicineManagement`)
- `GET /api/generic-medicines?search=...` — জেনেরিক ওষুধ ও ব্র্যান্ডের অল্টারনেটিভ সার্চ (GET)
- `GET /api/generic-medicines/stats` — মোট জেনেরিক ও ব্র্যান্ড ডাটাবেজ মেট্রিক্স (GET)
- `POST /api/generic-medicines` — নতুন জেনেরিক ওষুধ তৈরি (POST)
- `PUT /api/generic-medicines/{id}` — জেনেরিক ড্রাগের দাম ও ব্র্যান্ড আপডেট (PUT)
- `PATCH /api/generic-medicines/{id}/status` — ড্রাগ চালু বা বন্ধ টগল করা (PATCH)
- `DELETE /api/generic-medicines/{id}` — জেনেরিক ড্রাগ ডিলিট (DELETE)
- `POST /api/generic-medicines/bulk-delete` — একাধিক ওষুধ একসাথে বাল্ক ডিলিট (POST)

### 🔹 মডিউল ১৩: App Settings (`/app-settings`)
- `GET /api/video-providers` — টেলিমেডিসিন ভিডিও ইঞ্জিন কনফিগারেশন (GET)
- `PUT /api/video-providers` — ভিডিও কনফারেন্সিং প্রোভাইডার আপডেট (Jitsi/Agora/Zoom) (PUT)
- `GET /api/whatsapp-settings` — হোয়াটসঅ্যাপ নোটিফিকেশন কনফিগারেশন (GET)
- `PUT /api/whatsapp-settings` — হোয়াটসঅ্যাপ অ্যালার্ট সেটিংস আপডেট (PUT)
- `POST /api/whatsapp-settings/send` — টেস্ট হোয়াটসঅ্যাপ নোটিফিকেশন পাঠানো (POST)

---

## 🧪 ৬. লাইভ অটোমেটেড অথেন্টিকেশন টেস্ট রেজাল্ট (১০/১০ পাস)

লোকালহোস্টে চালানো অটোমেটেড এন্ড-টু-এন্ড টেস্ট স্যুটের ফলাফল (`scripts/saas-auth-results.json`):

| ধাপ # | টেস্টের বিষয় | টেস্ট করা এন্ডপয়েন্ট | টেস্ট ফলাফল | HTTP স্ট্যাটাস |
|:---:|---|---|---|:---:|
| **1** | হসপিটাল ও কোম্পানি ব্র্যান্ডিং লুকআপ | `GET /api/v1/patient/hospitals?mobileNo=9876543210` | ✅ LORDS (ID: 2), লোগো, সিটি, নাম সফলভাবে প্রাপ্ত | **200 OK** |
| **2** | বুকিং অ্যাপ পেশেন্ট রেজিস্ট্রেশন (Signup) | `POST /api/v1/patient-auth/signup` | ✅ পাসওয়ার্ড হ্যাশ ও LORDS টেন্যান্টে পেশেন্ট তৈরি | **201 Created** |
| **3** | পেশেন্ট সাইনইন (Login) ও টোকেন ইস্যু | `POST /api/v1/patient-auth/signin` | ✅ Bearer JWT Token + Refresh Token গৃহীত | **200 OK** |
| **4** | Bearer Token দিয়ে সেশন ভেরিফিকেশন | `GET /api/v1/patient/session` | ✅ Bearer Token যাচাই করে পেশেন্ট প্রোফাইল রিটার্ন | **200 OK** |
| **5** | রিফ্রেশ টোকেন দিয়ে অ্যাক্সেস টোকেন রিনিউ | `POST /api/v1/patient-auth/refresh` | ✅ ফ্রেশ ১-ঘণ্টার JWT অ্যাক্সেস টোকেন জেনারেট | **200 OK** |
| **6** | ফরগট পাসওয়ার্ড ও ৬-ডিজিট ওটিপি রিকোয়েস্ট | `POST /api/v1/patient-auth/forgot-password` | ✅ ইমেইলে মাস্কড ওটিপি সফলভাবে সেন্ড | **200 OK** |
| **7** | পেশেন্ট সাইনআউট (টোকেন রিভোকেশন) | `POST /api/v1/patient-auth/signout` | ✅ রিফ্রেশ টোকেন রিভোক ও সেশন সমাপ্ত | **200 OK** |
| **8** | হসপিটাল স্টাফ / সুপার এডমিন লগইন | `POST /api/auth/login` | ✅ bireswar লগইন সফল, Session Cookie ইস্যু | **200 OK** |
| **9** | স্টাফ সেশন ও টেন্যান্ট চেক | `GET /api/auth/me` | ✅ Session Cookie দিয়ে `hospital_id: 2`, `LORDS` যাচাই | **200 OK** |
| **10** | স্টাফ সেশন লগআউট | `POST /api/auth/logout` | ✅ Session Cookie ক্লিয়ার ও লগআউট সম্পন্ন | **200 OK** |

---

## 📱 ৭. মোবাইল অ্যাপ কোড স্নিপেট (Dart / Flutter Implementation)

### 🔹 ৭.১ হসপিটাল ব্র্যান্ডিং ও সাইনইন (Flutter Code):
```dart
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

const storage = FlutterSecureStorage();
const String baseUrl = 'http://10.0.2.2:3000'; // For production: https://appstromed-saas-three.vercel.app

// ১. হসপিটাল ব্র্যান্ডিং লোড করা
Future<Map<String, dynamic>?> fetchHospitalBranding(String mobileNo) async {
  final res = await http.get(Uri.parse('$baseUrl/api/v1/patient/hospitals?mobileNo=$mobileNo'));
  if (res.statusCode == 200) {
    final json = jsonDecode(res.body);
    final hospitals = json['data']?['hospitals'] as List?;
    if (hospitals != null && hospitals.isNotEmpty) {
      return hospitals.first; // { id: 2, code: 'LORDS', name: '...', logo: '...' }
    }
  }
  return null;
}

// ২. পেশেন্ট লগইন
Future<bool> patientLogin(String mobile, String password, String hospitalCode) async {
  final res = await http.post(
    Uri.parse('$baseUrl/api/v1/patient-auth/signin'),
    headers: {'Content-Type': 'application/json'},
    body: jsonEncode({
      'mobileNo': mobile,
      'password': password,
      'hospital_code': hospitalCode,
    }),
  );

  if (res.statusCode == 200) {
    final data = jsonDecode(res.body);
    await storage.write(key: 'jwt_token', value: data['token']);
    await storage.write(key: 'refresh_token', value: data['refresh_token']);
    return true;
  }
  return false;
}

// ৩. অথোরাইজড বুকিং এপিআই কল
Future<dynamic> getBookingDashboard() async {
  final token = await storage.read(key: 'jwt_token');
  final res = await http.get(
    Uri.parse('$baseUrl/api/v1/booking-dashboard/summary'),
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer $token',
    },
  );
  return jsonDecode(res.body);
}
```

---

## 💡 ৮. ডেভেলপার সামারি ও চেকপয়েন্ট
1. **লাইভ রানার:** [http://127.0.0.1:3000/saas-booking-api](http://127.0.0.1:3000/saas-booking-api) পেজে সরাসরি যেকেউ ব্রাউজার থেকে টেস্ট করতে পারবে।
2. **পোস্টম্যান ফাইল:** [http://127.0.0.1:3000/api/docs/booking-postman](http://127.0.0.1:3000/api/docs/booking-postman) থেকে ডাইরেক্ট ডাউনলোড করে পোস্টম্যানে Import করা যাবে।
3. **মাল্টি-টেন্যান্ট আইসোলেশন:** সমস্ত পেশেন্ট ডাটা `hospital_id: 2` এবং `LORDS` দ্বারা সম্পূর্ণ সুরক্ষিত।
