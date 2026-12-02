import { PrismaClient } from '@prisma/client'
import { SignJWT } from 'jose'
import { sanitizeTemplateHtml } from '../src/lib/test-template'

const BASE = 'http://localhost:3000'
const prisma = new PrismaClient()
let pass = 0
let fail = 0

// mint the session cookie directly: src/lib/session.ts imports 'server-only',
// which cannot be loaded outside the Next runtime
const sessionSecret = process.env.SESSION_SECRET
if (!sessionSecret) { console.log('  SESSION_SECRET missing'); process.exit(1) }
const key = new TextEncoder().encode(sessionSecret)
const mintSession = (p) =>
  new SignJWT(p).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key)

const ok = (m) => { pass++; console.log('  PASS ' + m) }
const bad = (m) => { fail++; console.log('  FAIL ' + m) }
const check = (c, m) => (c ? ok(m) : bad(m))

// pick a real tenant-scoped test that has a template
const seed = await prisma.test.findFirst({
  where: { html_content: { not: null } },
  select: { TestId: true, Test: true, html_content: true, hospital_id: true },
  orderBy: { TestId: 'asc' },
})
if (!seed?.html_content) { console.log('  no seeded template row found'); process.exit(1) }

const user = await prisma.hospital_user.findFirst({
  where: { hospital_id: seed.hospital_id },
  select: { id: true, user_id: true, role: true, hospital_id: true },
})
if (!user) { console.log('  no user in that hospital'); process.exit(1) }

const token = await mintSession({
  userId: user.id,
  userName: String(user.user_id),
  hospitalId: seed.hospital_id,
  adminLevel: user.role,
})

const call = async (path, init = {}) => {
  const res = await fetch(BASE + path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      cookie: `session=${token}`,
      'x-hospital-id': String(seed.hospital_id),
      ...(init.headers || {}),
    },
  })
  const text = await res.text()
  let body
  try { body = JSON.parse(text) } catch { body = text }
  return { status: res.status, body }
}

const original = seed.html_content
console.log(`  seed TestId ${seed.TestId} "${seed.Test}" (${original.length} chars)\n`)

console.log('== auth + validation ==')
{
  const r = await fetch(`${BASE}/api/tests/${seed.TestId}/template`)
  check(r.status === 401, `unauthenticated -> 401 (got ${r.status})`)
}
{
  const r = await call('/api/tests/abc/template')
  check(r.status === 400, `non-numeric id -> 400 (got ${r.status})`)
}
{
  const r = await call('/api/tests/99999999/template')
  check(r.status === 404, `missing test -> 404 (got ${r.status})`)
}

console.log('\n== GET ==')
{
  const r = await call(`/api/tests/${seed.TestId}/template`)
  check(r.status === 200, `GET -> 200 (got ${r.status})`)
  check(r.body?.hasTemplate === true, 'hasTemplate true')
  check(r.body?.html === original, 'html matches DB exactly')
  check(r.body?.test === seed.Test, 'test name returned')
}

console.log('\n== PUT round-trip (restores original) ==')
{
  const marker = '<p>ROUNDTRIP-OK</p>'
  const r = await call(`/api/tests/${seed.TestId}/template`, {
    method: 'PUT',
    body: JSON.stringify({ html: marker }),
  })
  check(r.status === 200, `PUT simple -> 200 (got ${r.status})`)

  const back = await prisma.test.findUnique({ where: { TestId: seed.TestId }, select: { html_content: true } })
  check(back.html_content === marker, 'DB now holds sanitized marker')

  const g = await call(`/api/tests/${seed.TestId}/template`)
  check(g.body?.html === marker, 'GET returns the new template')
}

console.log('\n== PUT sanitizes hostile input ==')
{
  const hostile = '<p>keep</p><script>window.__pwned=1</script><img src=x onerror="window.__pwned=2">'
  await call(`/api/tests/${seed.TestId}/template`, { method: 'PUT', body: JSON.stringify({ html: hostile }) })
  const back = await prisma.test.findUnique({ where: { TestId: seed.TestId }, select: { html_content: true } })
  const h = back.html_content
  check(!/<script/i.test(h), 'script tag not stored')
  check(!/onerror/i.test(h), 'onerror not stored')
  check(h.includes('<p>keep</p>'), 'safe content preserved')
}

console.log('\n== PUT rejects bad input ==')
{
  const r = await call(`/api/tests/${seed.TestId}/template`, { method: 'PUT', body: JSON.stringify({ html: 123 }) })
  check(r.status === 400, `non-string html -> 400 (got ${r.status})`)
}
{
  const r = await call(`/api/tests/${seed.TestId}/template`, { method: 'PUT', body: '{not json' })
  check(r.status === 400, `invalid JSON -> 400 (got ${r.status})`)
}
{
  const r = await call(`/api/tests/${seed.TestId}/template`, {
    method: 'PUT',
    body: JSON.stringify({ html: '<p>' + 'a'.repeat(600 * 1024) + '</p>' }),
  })
  check(r.status === 400, `oversize -> 400 (got ${r.status})`)
}

console.log('\n== clearing a template ==')
{
  await call(`/api/tests/${seed.TestId}/template`, { method: 'PUT', body: JSON.stringify({ html: '   ' }) })
  const back = await prisma.test.findUnique({ where: { TestId: seed.TestId }, select: { html_content: true, file_name: true } })
  check(back.html_content === null, 'whitespace-only -> html_content null')
  check(back.file_name === null, 'file_name cleared with it')
  const g = await call(`/api/tests/${seed.TestId}/template`)
  check(g.body?.hasTemplate === false, 'hasTemplate false after clear')
}

console.log('\n== tenant isolation ==')
{
  const other = await prisma.hospital.findFirst({
    where: { hospital_id: { not: seed.hospital_id } },
    select: { hospital_id: true },
  })
  if (!other) { ok('no second tenant to test against (skipped)') } else {
    const res = await fetch(`${BASE}/api/tests/${seed.TestId}/template`, {
      headers: { 'Content-Type': 'application/json', cookie: `session=${token}`, 'x-hospital-id': String(other.hospital_id) },
    })
    check(res.status === 404, `cross-tenant read -> 404 (got ${res.status})`)
    const res2 = await fetch(`${BASE}/api/tests/${seed.TestId}/template`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', cookie: `session=${token}`, 'x-hospital-id': String(other.hospital_id) },
      body: JSON.stringify({ html: '<p>evil</p>' }),
    })
    check(res2.status === 404, `cross-tenant write -> 404 (got ${res2.status})`)
  }
}

console.log('\n== restore original ==')
{
  const r = await call(`/api/tests/${seed.TestId}/template`, { method: 'PUT', body: JSON.stringify({ html: original }) })
  const back = await prisma.test.findUnique({ where: { TestId: seed.TestId }, select: { html_content: true } })
  const expected = sanitizeTemplateHtml(original)
  check(back.html_content === (expected.ok ? expected.html.trim() : null), 'DB restored to sanitized original')
  console.log(`  note: original was ${original.length} chars, stored as ${back.html_content?.length ?? 'null'} (sanitizer normalises)`)
}

await prisma.$disconnect()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
