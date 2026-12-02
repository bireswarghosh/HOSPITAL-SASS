# Appstromed SaaS Booking App — Mobile App Developer API Documentation

> **Target Audience:** Mobile App Developers (Flutter, React Native, iOS, Android)  
> **Postman Collection:** `Appstromed_Mobile_App_Developer.postman_collection.json`  
> **Production Base URL:** `https://appstromed-saas-three.vercel.app`  
> **Local Base URL:** `http://127.0.0.1:3000` (or `http://10.0.2.2:3000` for Android Emulator)

---

## 1. Authentication & Security Model

All `/api/v1/patient/...` endpoints require a **Patient Bearer JWT Token** in the request header:
```http
Authorization: Bearer <access_token>
Content-Type: application/json
```

---

## 2. Multi-Tenant & Hospital Branding

### 2.1 Lookup Hospital & Branding by Mobile
- **Method:** `GET`
- **Endpoint:** `/api/v1/patient/hospitals?mobileNo=9876543210`
- **Auth:** Public
- **Purpose:** Fetches the hospital's ID, `hospital_code` (e.g. `LORDS`), name, `logoUrl`, and city to brand the mobile app dynamically.

---

## 3. Patient Authentication & Profile

### 3.1 Patient Registration (Signup)
- **Method:** `POST`
- **Endpoint:** `/api/v1/patient-auth/signup`
- **Request Body:**
```json
{
  "fullName": "John Doe",
  "email": "john.doe@example.com",
  "countryCode": "+91",
  "mobileNo": "9830112233",
  "gender": "Male",
  "password": "Password@123",
  "confirmPassword": "Password@123",
  "hospital_code": "LORDS"
}
```
- **Response (`201 Created`):** Returns `token`, `access_token`, and `patient` object.

### 3.2 Patient Login (Signin)
- **Method:** `POST`
- **Endpoint:** `/api/v1/patient-auth/signin`
- **Request Body:**
```json
{
  "mobileNo": "9876543210",
  "password": "Password@123",
  "hospital_code": "LORDS"
}
```
- **Response (`200 OK`):** Returns `token` (1-hour TTL), `refresh_token` (30-day TTL), and `patient` + `hospital` branding object.

### 3.3 Current Patient Session
- **Method:** `GET`
- **Endpoint:** `/api/v1/patient/session`
- **Auth:** `Bearer <token>`

### 3.4 Update Patient Profile
- **Method:** `PUT`
- **Endpoint:** `/api/v1/patient-auth/profile/{patientId}`
- **Auth:** `Bearer <token>`

### 3.5 Refresh Access Token
- **Method:** `POST`
- **Endpoint:** `/api/v1/patient-auth/refresh`
- **Request Body:** `{ "refresh_token": "<refresh_token>" }`

### 3.6 Forgot Password & Reset Password
- `POST /api/v1/patient-auth/forgot-password` — `{ "identifier": "email_or_phone" }`
- `POST /api/v1/patient-auth/reset-password` — `{ "token": "<otp>", "password": "NewPassword@123" }`

### 3.7 Signout
- **Method:** `POST`
- **Endpoint:** `/api/v1/patient-auth/signout`
- **Auth:** `Bearer <token>`

---

## 4. Mobile App Modules & Endpoints

| Module | Method | Endpoint | Purpose |
|---|---|---|---|
| **Doctors** | `GET` | `/api/v1/patient/doctors` | List active doctors with consultation fees |
| **Appointments** | `POST` | `/api/v1/patient/bookings/appointment` | Book a doctor appointment |
| **Ambulances** | `GET` | `/api/v1/patient/ambulances` | List available ambulance categories |
| **Ambulance Booking** | `POST` | `/api/v1/patient/bookings/ambulance` | Request an emergency ambulance pickup |
| **Nursing Packages** | `GET` | `/api/v1/patient/nursing-packages` | List home nursing care packages |
| **Nursing Booking** | `POST` | `/api/v1/patient/bookings/nursing` | Book a home nursing care package |
| **Diagnostic Tests** | `GET` | `/api/v1/patient/diagnostic-tests` | List available lab/pathology tests |
| **Diagnostic Booking** | `POST` | `/api/v1/patient/bookings/diagnostic` | Book lab tests (home collection or lab visit) |
| **Health Packages** | `GET` | `/api/v1/patient/health-packages` | List preventive health checkup packages |
| **Package Booking** | `POST` | `/api/v1/patient/bookings/package` | Book a health checkup package |
| **Medicine Reminders** | `GET` | `/api/v1/patient/medicine-reminders` | List patient's medicine reminders |
| **Medicine Reminders** | `POST` | `/api/v1/patient/medicine-reminders` | Create a new medicine reminder |
| **Medicine Reminders** | `POST` | `/api/v1/patient/medicine-reminders/{id}/log` | Log dose as `taken` or `skipped` |
| **Prescription Delivery** | `GET` | `/api/v1/patient/prescription-deliveries` | List patient's prescription orders |
| **Prescription Delivery** | `POST` | `/api/v1/patient/prescription-deliveries` | Upload prescription (`multipart/form-data`) for home delivery |
| **Notifications** | `GET` | `/api/v1/patient/notifications` | List patient notifications |
| **Push Token** | `POST` | `/api/v1/patient/fcm-token` | Register Firebase Cloud Messaging (FCM) token |
