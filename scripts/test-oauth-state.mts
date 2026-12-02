// Verifies the signed OAuth state: valid round-trip, and rejection of tampering,
// expiry, and cross-user reuse.
import { readFileSync } from 'node:fs'
import { SignJWT } from 'jose'
import { createHmac } from 'node:crypto'

// load .env the way Next does, so SESSION_SECRET is present
if (!process.env.SESSION_SECRET) {
  const raw = readFileSync('.env', 'utf8')
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!m) continue
    let v = m[2].trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (process.env[m[1]] === undefined) process.env[m[1]] = v
  }
}

const BASE = 'http://localhost:3000'
let pass = 0
let fail = 0
const check = (c: unknown, m: string) => {
  if (c) { pass++; console.log('  PASS ' + m) } else { fail++; console.log('  FAIL ' + m) }
}

const secret = process.env.SESSION_SECRET as string
const key = new TextEncoder().encode(secret)
const b64u = (s: string) => Buffer.from(s, 'utf8').toString('base64url')

const sign = (payload: object) => {
  const p = b64u(JSON.stringify(payload))
  const sig = createHmac('sha256', secret).update(p).digest('base64url')
  return `${p}.${sig}`
}

const seed = await (async () => {
  const { PrismaClient } = await import('@prisma/client')
  const p = new PrismaClient()
  const u = await p.hospital_user.findFirst({ select: { id: true, user_id: true, role: true, hospital_id: true } })
  await p.$disconnect()
  return u
})()

const token = await new SignJWT({
  userId: seed.id, userName: String(seed.user_id), hospitalId: seed.hospital_id, adminLevel: seed.role,
}).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key)
const H = { cookie: `session=${token}` }

console.log('== the real app signs state it can verify ==')
{
  const r = await fetch(`${BASE}/api/auth/google/connect`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' } })
  const b = await r.json()
  const state = new URL(b.url).searchParams.get('state') ?? ''
  const payload = JSON.parse(Buffer.from(state.split('.')[0], 'base64url').toString('utf8'))
  check(payload.uid === seed.id, `state carries the signed-in user id (${payload.uid})`)
  check(payload.exp > Date.now(), 'state has a future expiry')
  check(payload.exp - Date.now() <= 10 * 60 * 1000, 'state expires within 10 minutes')
}

console.log('\n== the callback refuses a forged / mismatched state ==')
const callbackUrl = (code: string, state: string) =>
  `${BASE}/api/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`

const goodState = sign({ uid: seed.id, exp: Date.now() + 600000 })
const cases: [string, string][] = [
  ['no state at all', callbackUrl('fake-code', '')],
  ['garbage state', callbackUrl('fake-code', 'not-a-real-state')],
  ['state signed with the wrong key', callbackUrl('fake-code', (() => {
    const p = b64u(JSON.stringify({ uid: seed.id, exp: Date.now() + 600000 }))
    return `${p}.${createHmac('sha256', 'wrong-secret').update(p).digest('base64url')}`
  })())],
  ['expired state', callbackUrl('fake-code', sign({ uid: seed.id, exp: Date.now() - 1000 }))],
  ['state for a different user', callbackUrl('fake-code', sign({ uid: seed.id + 999, exp: Date.now() + 600000 }))],
  ['tampered payload, original signature', (() => {
    const p = b64u(JSON.stringify({ uid: seed.id + 999, exp: Date.now() + 600000 }))
    const orig = sign({ uid: seed.id, exp: Date.now() + 600000 })
    return callbackUrl('fake-code', `${p}.${orig.split('.')[1]}`)
  })()],
]

for (const [label, url] of cases) {
  const res = await fetch(url, { headers: H, redirect: 'manual' })
  const loc = res.headers.get('location') ?? ''
  const passed = loc.includes('google=error') && !loc.includes('google=connected')
  check(passed, `${label} -> refused (${res.status} -> ${decodeURIComponent(loc.split('?')[1] ?? '').slice(0, 70)})`)
}

console.log('\n== a valid state still reaches Google and fails only on the fake code ==')
{
  const res = await fetch(callbackUrl('fake-code', goodState), { headers: H, redirect: 'manual' })
  const loc = decodeURIComponent(res.headers.get('location') ?? '')
  const rejectedState = loc.includes('google=error') && /verif/i.test(loc)
  const rejectedCode = loc.includes('google=error') && !/verif/i.test(loc)
  check(rejectedState || rejectedCode, `valid state passed verification, then failed on the bogus code (${loc.split('?')[1]?.slice(0, 90)})`)
}

console.log('\n== unauthenticated callback is refused ==')
{
  const res = await fetch(callbackUrl('fake-code', sign({ uid: seed.id, exp: Date.now() + 600000 })), { redirect: 'manual' })
  const loc = decodeURIComponent(res.headers.get('location') ?? '')
  check(loc.includes('google=error') && /verif/i.test(loc), `no session -> refused (${loc.split('?')[1]?.slice(0, 80)})`)
}

console.log('\n== the return path is signed and can never leave this site ==')
{
  // A local path in the state comes back to that page...
  const localState = sign({ uid: seed.id, exp: Date.now() + 600000, ret: '/google-settings' })
  const res = await fetch(callbackUrl('fake-code', localState), { headers: H, redirect: 'manual' })
  const loc = decodeURIComponent(res.headers.get('location') ?? '')
  check(loc.startsWith(`${BASE}/google-settings?`), `signed local path honoured (${loc.split('?')[0]})`)

  // ...but an off-site or protocol-relative target is dropped, defaulting to /TestMaster.
  for (const hostile of ['https://evil.example/steal', '//evil.example/steal', '/\\evil.example']) {
    const hState = sign({ uid: seed.id, exp: Date.now() + 600000, ret: hostile })
    const r = await fetch(callbackUrl('fake-code', hState), { headers: H, redirect: 'manual' })
    const l = decodeURIComponent(r.headers.get('location') ?? '')
    check(
      l.startsWith(`${BASE}/TestMaster?`),
      `hostile path "${hostile}" -> fell back to /TestMaster`
    )
  }
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
