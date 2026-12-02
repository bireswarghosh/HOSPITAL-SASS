// Seeds the default test catalogue into one existing hospital.
//
// Run:
//   node --env-file=.env scripts/provision-test-defaults.mjs <hospital-id> [--force]
//
// This is the script equivalent of POST /api/saas-admin/hospitals/[id]/seed-defaults.
// --force ignores the "already seeded" marker; it is still duplicate-safe
// (tests/profiles/groups whose name already exists in that hospital are skipped).
//
// New hospitals are seeded automatically when a super-admin approves them, so
// this is only for hospitals activated before migration 0026, or for a repair.

import { PrismaClient } from '@prisma/client'
import { provisionTenantTestDefaultsWithDb } from '../src/lib/test-template-provisioning-core.ts'

const hospitalId = Number(process.argv[2])
const force = process.argv.includes('--force')

if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
  console.error('usage: node --env-file=.env scripts/provision-test-defaults.mjs <hospital-id> [--force]')
  process.exit(1)
}

const prisma = new PrismaClient()

try {
  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: hospitalId },
    select: { hospital_id: true, hospital_name: true, status: true, defaults_seeded_at: true },
  })
  if (!hospital) {
    console.error(`Hospital ${hospitalId} not found`)
    process.exit(1)
  }

  console.log(
    `Provisioning #${hospital.hospital_id} "${hospital.hospital_name}" (${hospital.status})` +
      (force ? ' with --force' : '')
  )

  const result = await prisma.$transaction(
    (tx) => provisionTenantTestDefaultsWithDb(tx, hospitalId, { force }),
    { timeout: 300_000, maxWait: 30_000 }
  )

  if (!result.seeded) {
    console.log(`Skipped: ${result.skippedReason}`)
  } else {
    console.log(
      `Done: template v${result.templateVersion}, ${result.tests} tests ` +
        `(${result.skippedTests} duplicates skipped), ${result.properties} properties, ` +
        `${result.profiles} profiles, ${result.groups} groups, ` +
        `${result.departments} departments, ${result.subDepartments} sub-departments.`
    )
  }
} finally {
  await prisma.$disconnect()
}
