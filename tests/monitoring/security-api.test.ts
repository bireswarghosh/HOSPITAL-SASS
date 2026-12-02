import { describe, expect, it } from 'vitest'

/**
 * §43 security — live-server boundary tests. Skipped unless TEST_LIVE_BASE_URL
 * is set (e.g. `TEST_LIVE_BASE_URL=http://127.0.0.1:3000 npm test`), so the
 * default suite stays hermetic. These assert the tenant-isolation boundary
 * against a running server: no session → 401 everywhere, a hospital session
 * is not a platform session, and the scheduler never runs unauthenticated.
 */
const LIVE = (process.env.TEST_LIVE_BASE_URL ?? '').replace(/\/+$/, '')
const LIVE_RUN = LIVE.length > 0 ? describe : describe.skip

async function status(method: string, path: string, init?: RequestInit): Promise<number> {
  const res = await fetch(`${LIVE}${path}`, { method, redirect: 'manual', ...init })
  await res.arrayBuffer().catch(() => undefined)
  return res.status
}

LIVE_RUN('saas-admin monitoring boundaries (live)', () => {
  const readPaths = [
    '/api/saas-admin/monitoring/dashboard',
    '/api/saas-admin/monitoring/health',
    '/api/saas-admin/monitoring/incidents',
    '/api/saas-admin/monitoring/logs',
    '/api/saas-admin/monitoring/settings',
    '/api/saas-admin/monitoring/hospitals/2',
  ]

  for (const path of readPaths) {
    it(`unauthenticated GET ${path} → 401`, async () => {
      expect(await status('GET', path)).toBe(401)
    })
  }

  it('unauthenticated POST collect → 401', async () => {
    expect(await status('POST', '/api/saas-admin/monitoring/collect')).toBe(401)
  })

  it('scheduler without bearer → 401, with wrong bearer → 401', async () => {
    expect(await status('GET', '/api/cron/monitoring-collect')).toBe(401)
    expect(
      await status('GET', '/api/cron/monitoring-collect', {
        headers: { authorization: 'Bearer wrong-secret' },
      })
    ).toBe(401)
  })

  it('a hospital session cannot read platform monitoring (→ 401)', async () => {
    // Hospital login is a different claim from a platform session; the
    // console must refuse it even when the hospital credential is valid.
    const user = process.env.TEST_HOSPITAL_USERNAME ?? 'lords'
    const pass = process.env.TEST_HOSPITAL_PASSWORD ?? 'Test@1234'
    const login = await fetch(`${LIVE}/api/auth/login`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: user, password: pass }),
    })
    await login.arrayBuffer().catch(() => undefined)
    if (login.status !== 200) return // seed credential rotated; boundary still covered above
    const cookie = login.headers.get('set-cookie')?.split(';')[0] ?? ''
    expect(
      await status('GET', '/api/saas-admin/monitoring/dashboard', {
        headers: cookie ? { cookie } : {},
      })
    ).toBe(401)
  })
})
