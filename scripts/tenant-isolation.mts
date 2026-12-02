// Proves tenant isolation with a real second tenant: creates a temporary
// hospital + test, verifies cross-tenant access is refused, then removes both.
import { PrismaClient } from '@prisma/client'
import { SignJWT } from 'jose'

const BASE = 'http://localhost:3000'
const prisma = new PrismaClient()
let pass = 0
let fail = 0
const check = (c, m) => { c ? (pass++, console.log('  PASS ' + m)) : (fail++, console.log('  FAIL ' + m)) }

const key = new TextEncoder().encode(process.env.SESSION_SECRET)
const mint = (p) =>
  new SignJWT(p).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key)

const SLUG = 'tm-iso-probe-tmp'
let createdHospital = null
let createdTest = null

try {
  await prisma.hospital.deleteMany({ where: { slug: SLUG } })
  createdHospital = await prisma.hospital.create({
    data: {
      hospital_name: 'TM Isolation Probe',
      slug: SLUG,
      status: 'active',
      is_verified: true,
    },
    select: { hospital_id: true },
  })
  createdTest = await prisma.test.create({
    data: { Test: 'TM ISOLATION PROBE ROW', hospital_id: createdHospital.hospital_id },
    select: { TestId: true, hospital_id: true },
  })
  console.log(`  temp tenant hospital_id=${createdHospital.hospital_id}, test TestId=${createdTest.TestId}`)

  // a user belonging to the REAL tenant
  const real = await prisma.hospital.findFirst({ where: { slug: { not: SLUG } }, select: { hospital_id: true } })
  const u = await prisma.hospital_user.findFirst({
    where: { hospital_id: real.hospital_id },
    select: { id: true, user_id: true, role: true },
  })
  const token = await mint({
    userId: u.id, userName: String(u.user_id), hospitalId: real.hospital_id, adminLevel: u.role,
  })
  const H = { 'Content-Type': 'application/json', cookie: `session=${token}` }

  console.log('\n== session is authoritative (header cannot widen access) ==')
  for (const spoof of [createdHospital.hospital_id, 9999, 0, -1, 'abc']) {
    const res = await fetch(`${BASE}/api/tests/${createdTest.TestId}/template`, {
      headers: { ...H, 'x-hospital-id': String(spoof) },
    })
    check(res.status === 404, `spoofed x-hospital-id=${spoof} on foreign test -> 404 (got ${res.status})`)
  }

  console.log('\n== the foreign test was not modified by any attempt ==')
  const row = await prisma.test.findUnique({ where: { TestId: createdTest.TestId }, select: { html_content: true } })
  check(row.html_content === null, 'foreign html_content still null')

  console.log('\n== spoofed header still grants access to OWN tenant ==')
  const own = await prisma.test.findFirst({
    where: { hospital_id: real.hospital_id, html_content: { not: null } },
    select: { TestId: true }, orderBy: { TestId: 'asc' },
  })
  const res = await fetch(`${BASE}/api/tests/${own.TestId}/template`, {
    headers: { ...H, 'x-hospital-id': String(createdHospital.hospital_id) },
  })
  check(res.status === 200, `own test readable despite hostile header (got ${res.status}) - session wins`)

  console.log('\n== no header at all still works ==')
  const res2 = await fetch(`${BASE}/api/tests/${own.TestId}/template`, { headers: H })
  check(res2.status === 200, `own test readable with no header (got ${res2.status})`)
} finally {
  if (createdTest) {
    await prisma.test.deleteMany({ where: { TestId: createdTest.TestId } })
    console.log(`\n  cleanup: deleted temp test TestId=${createdTest.TestId}`)
  }
  if (createdHospital) {
    await prisma.hospital.deleteMany({ where: { slug: SLUG } })
    console.log(`  cleanup: deleted temp hospital ${SLUG}`)
  }
  await prisma.$disconnect()
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
