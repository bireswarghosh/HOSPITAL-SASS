# Cron / scheduled jobs

Vercel Hobby only allows **one cron run per day**, so `vercel.json` no longer
registers any crons. The project deploys on Hobby, and scheduled work is driven
by an **external 5-minute scheduler** that calls the existing authenticated
routes.

## Routes

| Route | Recommended cadence | Purpose |
|---|---|---|
| `GET|POST /api/cron/whatsapp-campaigns` | every 5 minutes | Sends scheduled WhatsApp broadcasts whose `scheduled_at` has passed. |
| `GET|POST /api/cron/monitoring-collect` | **not scheduled** | Manual-only monitoring collection. Kept for optional external scheduling. |

Both routes:

- require `Authorization: Bearer <CRON_SECRET>`
- compare the secret in constant time
- return `503` when `CRON_SECRET` is unset (never run open)
- are idempotent enough to retry safely (WhatsApp sets `sending` before dispatch;
  monitoring is keyed by `cycle_id`)

## Required environment variables (Vercel → Project → Settings → Environment Variables)

| Variable | Value | Notes |
|---|---|---|
| `CRON_SECRET` | long random string | Same value the scheduler sends. Generate with `openssl rand -hex 32`. |
| `WHATSAPP_SEND_ENABLED` | `true` | Without it the campaign route returns `skipped` and leaves campaigns scheduled. |
| `APP_URL` | `https://your-domain` | Used by auth/links. |

Set them for the environments that need them (Production/Preview) and redeploy.
`CRON_SECRET` is ignored by git (`.env*`).

## Option A — cron-job.org (no code)

1. Create an account at <https://cron-job.org>.
2. Create a job:
   - URL: `https://your-domain/api/cron/whatsapp-campaigns`
   - Schedule: every 5 minutes
   - Request method: `GET`
   - Header: `Authorization: Bearer <CRON_SECRET>`
3. Save and run it once. Expected response:
   `{"success":true,"due":0,"sent":0,...}` (or a real send count).

Optional second job for monitoring collection every 30–60 minutes, only if you
want it automated; otherwise use the **Run collection** button in
`/saas-admin/monitoring/system`.

## Option B — Cloudflare Worker cron trigger (free, more reliable)

Create a Worker with a cron trigger `*/5 * * * *`:

```js
export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      fetch(`${env.APP_URL}/api/cron/whatsapp-campaigns`, {
        headers: { authorization: `Bearer ${env.CRON_SECRET}` },
      })
    )
  },
}
```

Set `APP_URL` and `CRON_SECRET` as Worker secrets/variables. The free plan
supports 1-minute granularity.

> GitHub Actions `schedule` also works, but it is frequently delayed 5–15
> minutes and consumes private-repo minutes; not recommended for WhatsApp
> timing.

## Local test

```powershell
curl.exe -i "http://localhost:3000/api/cron/whatsapp-campaigns" `
  -H "Authorization: Bearer $env:CRON_SECRET"
```

Expected: `200` with a JSON body (or `503` if the secret is not loaded,
`401` for a wrong/missing header).

## If you upgrade to Vercel Pro

Restore the schedule in `vercel.json` (Pro supports sub-daily crons):

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "crons": [
    { "path": "/api/cron/whatsapp-campaigns", "schedule": "*/5 * * * *" }
  ]
}
```

Monitoring can be added the same way, but it is intentionally manual.

## Security notes

- Never put `CRON_SECRET` in a URL or query string; always use the
  `Authorization` header.
- The cron secret cannot reach settings, AI-provider or other super-admin
  endpoints; those still require a session via `requireSaasAccess`.
- If you stop using a job, remove it from the scheduler. The route stays closed
  without the secret, but an unused secret is still worth rotating.
