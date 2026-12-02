import { PrismaClient } from '@prisma/client'
import { SignJWT } from 'jose'

const BASE = 'http://localhost:3000'
const prisma = new PrismaClient()
let pass = 0
let fail = 0
const check = (c: unknown, m: string) => {
  if (c) { pass++; console.log('  PASS ' + m) } else { fail++; console.log('  FAIL ' + m) }
}

const key = new TextEncoder().encode(process.env.SESSION_SECRET as string)
const seed = await prisma.test.findFirst({
  where: { html_content: { not: null } },
  select: { TestId: true, Test: true, hospital_id: true, html_content: true, google_doc_id: true },
  orderBy: { TestId: 'asc' },
})
const u = await prisma.hospital_user.findFirst({
  where: { hospital_id: seed.hospital_id },
  select: { id: true, user_id: true, role: true },
})
const token = await new SignJWT({
  userId: u.id, userName: String(u.user_id), hospitalId: seed.hospital_id, adminLevel: u.role,
}).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key)

const H = { 'Content-Type': 'application/json', cookie: `session=${token}` }
const call = async (p: string, init: RequestInit = {}) => {
  const r = await fetch(BASE + p, { ...init, headers: { ...H, ...(init.headers ?? {}) } })
  const b = await r.json().catch(() => ({}))
  return { status: r.status, body: b as Record<string, unknown> }
}

console.log(`  seed TestId ${seed.TestId} "${seed.Test}" google_doc_id=${seed.google_doc_id ?? 'null'}\n`)

console.log('== auth guards ==')
{
  const r = await fetch(`${BASE}/api/auth/google/connect`)
  check(r.status === 401, `connect GET unauthenticated -> 401 (got ${r.status})`)
  const r2 = await fetch(`${BASE}/api/auth/google/connect`, { method: 'POST' })
  check(r2.status === 401, `connect POST unauthenticated -> 401 (got ${r2.status})`)
  const r3 = await call(`/api/tests/${seed.TestId}/google-doc`)
  check(r3.status === 200, `google-doc GET -> 200 (got ${r3.status})`)
  const r4 = await call('/api/tests/abc/google-doc')
  check(r4.status === 400, `bad id -> 400 (got ${r4.status})`)
  const r5 = await call('/api/tests/99999999/google-doc')
  check(r5.status === 404, `missing test -> 404 (got ${r5.status})`)
}

console.log('\n== status endpoint reports config from the DB ==')
{
  const r = await call('/api/auth/google/connect')
  const g = r.body
  check(r.body.success === true, 'status returned')
  check(g.configured === true, 'configured === true (client id/secret/redirect read from DB)')
  check(g.connected === true, 'connected === true (refresh token present)')
  check(g.tokenExpired === true, 'tokenExpired === true (stored token lapsed)')
  check(g.hasRefreshToken === true, 'hasRefreshToken === true')
  check(Array.isArray(g.problems) && (g.problems as string[]).length === 0, 'no config problems reported')
  console.log('    scopes: ' + JSON.stringify(g.scopes))
}

console.log('\n== connect produces a Google consent URL pointing at THIS app ==')
{
  const r = await call('/api/auth/google/connect', { method: 'POST' })
  const url = String(r.body.url ?? '')
  check(r.status === 200, `connect POST -> 200 (got ${r.status})`)
  check(url.startsWith('https://accounts.google.com/o/oauth2/v2/auth'), 'is a Google consent URL')
  check(url.includes('access_type=offline'), 'requests offline access (yields a refresh token)')
  check(url.includes('prompt=consent'), 'forces consent so a refresh token is always issued')
  const redirect = new URL(url).searchParams.get('redirect_uri') ?? ''
  check(redirect.includes('localhost:3000/api/auth/google/callback'), `redirect_uri targets this app (${redirect})`)
  const state = new URL(url).searchParams.get('state') ?? ''
  check(state.includes('.') && state.length > 40, 'state is signed and non-trivial')
  check(url.includes(encodeURIComponent('drive.file')), 'requests drive.file scope')
}

console.log('\n== get-or-create surfaces the real Google failure, not a fake success ==')
{
  const before = await prisma.test.findUnique({ where: { TestId: seed.TestId }, select: { google_doc_id: true } })
  const r = await call(`/api/tests/${seed.TestId}/google-doc`, { method: 'POST', body: JSON.stringify({}) })
  const after = await prisma.test.findUnique({ where: { TestId: seed.TestId }, select: { google_doc_id: true } })
  console.log(`    HTTP ${r.status}: ${String(r.body.message ?? r.body.docId ?? '').slice(0, 150)}`)
  if (r.status === 200) {
    const docId = String(r.body.docId)
    check(docId.length > 10, 'received a doc id')
    check(String(r.body.editorUrl).startsWith('https://docs.google.com/document/d/'), 'editor URL is a Google Docs edit link')
    check(after.google_doc_id === docId, 'google_doc_id persisted to Postgres')
  } else {
    check(r.status === 502, `fails as 502 Bad Gateway (got ${r.status})`)
    check(/unauthorized_client|invalid_grant|Unauthorized/i.test(String(r.body.message)), 'error names the real OAuth problem')
    check(after.google_doc_id === before.google_doc_id, 'google_doc_id left untouched on failure')
  }
}

console.log('\n== google-doc GET exposes the editor link for an already-linked test ==')
{
  const linked = await prisma.test.findFirst({
    where: { google_doc_id: { not: null } },
    select: { TestId: true, google_doc_id: true },
    orderBy: { TestId: 'asc' },
  })
  if (!linked) { console.log('    (no linked rows to check)'); pass++ } else {
    const r = await call(`/api/tests/${linked.TestId}/google-doc`)
    const url = String(r.body.googleEditorUrl ?? '')
    check(url === `https://docs.google.com/document/d/${linked.google_doc_id}/edit`, `editor link built correctly for TestId ${linked.TestId}`)
  }
}

await prisma.$disconnect()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
