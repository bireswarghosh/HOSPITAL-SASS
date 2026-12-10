# Dynamic Video Consultation, FCM & Doctor Prescription API Documentation

Multi-tenant (`hospital_id`-scoped) API specification for the **Admin Panel**, **Flutter Doctor App**, and **Flutter Patient App**.

---

## 1. Architecture & Dynamic Provider Switching

- Supported providers: **`zegocloud`**, **`100ms`**, **`agora`**, **`jitsi`** (`google_meet` also supported).
- Admin selects the active `default_provider` and optional `fallback_provider` in **App Settings -> Video Call Providers** or via `PUT /api/v1/admin/video-settings`.
- All provider secrets (Jitsi private key, 100ms App Secret, ZEGOCLOUD Server Secret) are encrypted with AES-256-GCM at rest in PostgreSQL (`hospital_video_providers` / `platform_video_providers`) and are **never exposed** to Doctor App, Patient App, notification payloads, or appointment listings.
- **Session Pinning Guarantee:** When a consultation starts (`POST /video/start`), its `provider` and `room_id` are locked in `video_sessions`. If an admin changes the hospital's active provider mid-call, existing consultations remain undisturbed on their original room/provider while new consultations automatically use the newly selected provider.

---

## 2. Authentication & Multi-Tenancy

- **Patient App:** `Authorization: Bearer <accessToken>` (from `POST /api/v1/patient-auth/signin`). Scoped strictly by `patient.hospital_id`.
- **Doctor App:** `Authorization: Bearer <doctorToken>` (from `POST /api/v1/doctor-auth/signin`). Scoped strictly by `doctor.hospital_id` & `doctor.doctor_id`.
- **Hospital Admin:** Authenticated dashboard session (`session` cookie). Scoped strictly by `session.hospitalId`.

---

## 3. Common Unified Video Join Response

Every `/video/start`, `/video/join`, `/video/rejoin`, and `/video/token/refresh` call returns the **same envelope** across all providers, placing SDK-specific fields inside `data.connection`:

```json
{
  "success": true,
  "message": "Video session ready",
  "data": {
    "appointment_id": 701,
    "session_id": "VS_701_001",
    "provider": "zegocloud",
    "room_id": "hosp_1_appt_701_a1b2c3d4",
    "user_id": "patient_140",
    "user_name": "Patient Name",
    "role": "patient",
    "video_status": "started",
    "can_join": true,
    "connection": {
      "app_id": 1234567890,
      "room_id": "hosp_1_appt_701_a1b2c3d4",
      "user_id": "patient_140",
      "user_name": "Patient Name",
      "token": "SERVER_GENERATED_TOKEN"
    },
    "token_expires_at": "2026-12-20T12:30:00.000Z"
  }
}
```

### Provider-Specific `connection` Objects
- **Agora (`provider: "agora"`):** `{ app_id, channel_name, room_id, uid, user_id, user_name, token }` (server-signed RTC Token via `agora-token`)
- **ZEGOCLOUD (`provider: "zegocloud"`):** `{ app_id, room_id, user_id, user_name, token }` (server-signed Token04 via `src/lib/zego-token.ts`)
- **100ms (`provider: "100ms"`):** `{ room_id, token, role, room_code }`
- **Jitsi Meet (`provider: "jitsi"`):** `{ server_url, domain, room_name, url, jwt }`

---

## 4. Endpoint Summary

### A. Admin APIs
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/v1/admin/video-settings` | Get policy (`enabled`, `default_provider`, `fallback_provider`, durations, timeouts) + providers |
| `PUT` | `/api/v1/admin/video-settings` | Update policy & switch active provider dynamically |
| `GET` | `/api/v1/admin/video-providers` | List configured providers & masked config status |
| `PUT` | `/api/v1/admin/video-providers/:provider` | Save encrypted credentials for `agora`, `zegocloud`, `100ms`, or `jitsi` |
| `POST` | `/api/v1/admin/video-providers/:provider/test` | Verify provider credentials / token signing / API connectivity |
| `GET` | `/api/v1/admin/video-sessions` | List active, completed, missed, rejected & failed sessions |
| `GET` | `/api/v1/admin/video-sessions/:sessionId` | Get session details, participant presence & logs |
| `GET` | `/api/v1/admin/video-logs` | Hospital-scoped audit & call event timeline |
| `GET` | `/api/v1/admin/video-analytics` | Total calls, completion rate, average duration, provider breakdown |

### B. Doctor App APIs
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/v1/doctor/video-settings` | Effective hospital video policy |
| `GET` | `/api/v1/doctor/appointments` | Appointments list enriched with `video_session_id`, `video_status`, `room_id`, `canJoinVideo`, `prescription_available` |
| `GET` | `/api/v1/doctor/appointments/:id/video/status` | Live call status & participant join flags |
| `POST` | `/api/v1/doctor/appointments/:id/video/start` | Create/resume active room & push `incoming_video_call` FCM alert to patient |
| `POST` | `/api/v1/doctor/appointments/:id/video/join` | Join session with doctor-scoped token |
| `POST` | `/api/v1/doctor/appointments/:id/video/rejoin` | Reconnect after disconnect |
| `POST` | `/api/v1/doctor/appointments/:id/video/token/refresh` | Issue refreshed short-lived SDK token |
| `POST` | `/api/v1/doctor/appointments/:id/video/leave` | Leave temporarily without ending consultation |
| `POST` | `/api/v1/doctor/appointments/:id/video/end` | End call, compute `duration_seconds`, mark appointment `completed` |
| `GET` | `/api/v1/doctor/appointments/:id/video/events` | Authenticated SSE real-time stream (`text/event-stream`) |
| `GET` | `/api/v1/doctor/video-history` | Doctor call history |
| `POST` / `GET` | `/api/v1/doctor/appointments/:id/prescription` | Create/update/read structured prescription + clinical notes & notify patient |
| `GET` / `PUT` | `/api/v1/doctor/prescriptions/:prescriptionId` | Read/update structured prescription by ID |
| `POST` | `/api/v1/doctor/devices/register` | Register doctor multi-device FCM token |
| `DELETE` | `/api/v1/doctor/devices/:deviceId` | Deactivate FCM token on logout |

### C. Patient App APIs
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/v1/patient/video-settings` | Effective hospital video policy & timeouts |
| `GET` | `/api/v1/patient/records?tab=appointments` | Enriched appointments list (zero tokens exposed) |
| `GET` | `/api/v1/patient/bookings/appointment/:id` | Single appointment summary + `canJoinVideo` + `prescription_available` |
| `GET` | `/api/v1/patient/appointments/:id/video/status` | Poll call status, `doctor_joined`, `patient_joined` |
| `POST` | `/api/v1/patient/appointments/:id/video/accept` | Accept incoming call & notify doctor |
| `POST` | `/api/v1/patient/appointments/:id/video/reject` | Decline incoming call & notify doctor |
| `POST` | `/api/v1/patient/appointments/:id/video/join` | Join room with patient-scoped SDK token |
| `POST` | `/api/v1/patient/appointments/:id/video/rejoin` | Rejoin active call after internet drop |
| `POST` | `/api/v1/patient/appointments/:id/video/token/refresh` | Refresh short-lived SDK token |
| `POST` | `/api/v1/patient/appointments/:id/video/leave` | Leave temporarily (call stays active for rejoin) |
| `GET` | `/api/v1/patient/appointments/:id/video/events` | Authenticated SSE real-time stream (`text/event-stream`) |
| `GET` | `/api/v1/patient/video-history` | Patient past video consultations |
| `GET` | `/api/v1/patient/appointments/:id/prescription` | Appointment prescription JSON + `pdf_url` |
| `GET` | `/api/v1/patient/prescriptions/:prescriptionId` | Structured prescription details (`medicines[]`, `diagnosis`, `advice`) |
| `GET` | `/api/v1/patient/prescriptions/:prescriptionId/download` | Official downloadable A4 **PDF** (`application/pdf`) |
| `POST` | `/api/v1/patient/devices/register` | Register patient multi-device FCM token |
| `DELETE` | `/api/v1/patient/devices/:deviceId` | Deactivate patient FCM token on logout |

### D. Provider Webhooks & Real-Time Events
- **Webhooks:** `POST /api/v1/webhooks/video/agora`, `POST /api/v1/webhooks/video/jitsi`, `POST /api/v1/webhooks/video/100ms`, `POST /api/v1/webhooks/video/zegocloud` (idempotent event logging + out-of-order protection via `video_call_logs`).
- **SSE Event Types:** `video.snapshot`, `video.call.started`, `video.call.accepted`, `video.call.rejected`, `video.user.joined`, `video.user.left`, `video.call.ongoing`, `video.call.disconnected`, `video.call.reconnected`, `video.call.completed`.

---

## 5. FCM Push Payload Structure

Example `incoming_video_call` notification delivered to registered active `device_tokens` (no secrets or clinical data included):

```json
{
  "type": "incoming_video_call",
  "appointment_id": "701",
  "session_id": "VS_701_001",
  "provider": "zegocloud",
  "doctor_id": "10155",
  "doctor_name": "Dr. Rahul Sharma",
  "call_type": "video"
}
```
