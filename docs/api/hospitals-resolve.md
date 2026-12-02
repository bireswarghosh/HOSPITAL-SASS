# GET /api/v1/hospitals/resolve

Identify the hospital a patient is registering with.

---

## Overview

| Property       | Value                                   |
|----------------|-----------------------------------------|
| **Method**     | `GET`                                   |
| **Path**       | `/api/v1/hospitals/resolve`             |
| **Auth**       | None — public route, no session cookie  |
| **Rate limit** | 30 requests / IP / 15 minutes           |
| **Group**      | Booking App Patients                    |

The Booking App never publishes the full hospital directory (the client list stays private).  
The app sends the typed **Hospital ID** (e.g. `LORDS`) and this endpoint confirms it:

- Exact match on `hospital_code` — no partial / fuzzy search.
- Active hospitals only — suspended / inactive codes return **404**.
- Returns just enough data for the signup confirmation screen  
  *"Registering with Lords Health Care, Howrah — correct?"*

---

## Query Parameters

| Name   | Type     | Required | Example | Description                                              |
|--------|----------|----------|---------|----------------------------------------------------------|
| `code` | `string` | ✅ Yes   | `LORDS` | Typed Hospital ID (2–10 alphanumeric chars, case-insensitive) |

---

## Responses

### 200 — Hospital found

```json
{
  "success": true,
  "data": {
    "id": 2,
    "code": "LORDS",
    "name": "LORDS HEALTH CARE (NURSING HOME)",
    "logo": "/assets/lords.png?t=1782839128742",
    "image": "/assets/lords.png?t=1782839128742",
    "logoUrl": "/assets/lords.png?t=1782839128742",
    "city": "Howrah"
  }
}
```

| Field     | Type     | Description                                          |
|-----------|----------|------------------------------------------------------|
| `id`      | `number` | Internal hospital primary key                        |
| `code`    | `string` | Canonical Hospital ID (uppercase)                    |
| `name`    | `string` | Full hospital name                                   |
| `logo`    | `string` | Logo URL with cache-bust timestamp                   |
| `image`   | `string` | Alias for `logo` — app compatibility                 |
| `logoUrl` | `string` | Alias for `logo` — app compatibility                 |
| `city`    | `string` | City where the hospital is located                   |

---

### 400 — Missing or invalid code

```json
{
  "success": false,
  "message": "Hospital ID is required."
}
```

Returned when `code` is absent or contains no valid alphanumeric characters.

---

### 404 — Unknown or suspended hospital

```json
{
  "success": false,
  "message": "Hospital ID not recognised. Check the ID printed on your bill and try again."
}
```

Returned for any code that does not match an **active** hospital.  
The message is intentionally identical for unknown and suspended codes — the directory is never exposed.

---

### 429 — Rate limit exceeded

```json
{
  "success": false,
  "message": "Too many attempts. Please try again later."
}
```

Includes a `Retry-After` header (seconds until the window resets).

---

## Examples

### cURL

```bash
curl -X GET 'http://127.0.0.1:3000/api/v1/hospitals/resolve?code=LORDS'
```

### JavaScript (fetch)

```js
const res = await fetch('/api/v1/hospitals/resolve?code=LORDS')
const { success, data } = await res.json()

if (success) {
  console.log(`Registering with ${data.name}, ${data.city}`)
}
```

---

## Behaviour Notes

- `code` is normalised server-side: lowercase letters are uppercased and non-alphanumeric characters are stripped before the lookup, so `lords`, `LORDS`, and `lords!` all resolve identically.
- The endpoint never lists hospitals — only a single exact match is returned.
- Logo URL includes a cache-bust timestamp (`?t=<unix-ms>`); treat it as an opaque URL.
- Call this endpoint **before** signup to show the confirmation screen, then pass the resolved `code` as `hospital_code` in the signup body.

---

## Related Endpoints

| Endpoint                              | Purpose                                                              |
|---------------------------------------|----------------------------------------------------------------------|
| `POST /api/v1/patient-auth/signup`    | Register a patient, linking them to the resolved hospital via `hospital_code` |
| `POST /api/v1/patient-auth/signin`    | Patient login, optionally scoped to a hospital via `hospital_code`   |
| `GET  /api/v1/patient/hospitals`      | List all hospitals where a phone number has an active account        |
