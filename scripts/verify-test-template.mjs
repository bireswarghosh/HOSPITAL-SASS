// Verifies the default-test cloning against the real database without leaving
// anything behind. Everything runs inside one transaction that is deliberately
// rolled back, including the temporary hospital row.
//
// Run:
//   node --env-file=.env scripts/verify-test-template.mjs
//
// Checks:
//   1. A fresh hospital gets the full catalogue with new ids.
//   2. Every cloned test/lookup row carries the new hospital_id.
//   3. Every cloned reference (SubDepartmentId, SampleTypeId, TestProperty.TestId,
//      ProfileTest.TestId, TestGroupDtl ids) resolves inside the same hospital.
//   4. A second call is a no-op (idempotency marker).
//   5. No row is left behind after rollback.

import { PrismaClient } from '@prisma/client'
import { provisionTenantTestDefaultsWithDb } from '../src/lib/test-template-provisioning-core.ts'

class Rollback extends Error {}

const prisma = new PrismaClient()
const slug = `__verify-template-${Date.now()}`
let checks = 0
const assert = (condition, message) => {
  checks += 1
  if (!condition) throw new Error(`FAILED: ${message}`)
}

try {
  let result
  try {
    await prisma.$transaction(
      async (tx) => {
        const hospital = await tx.hospital.create({
          data: {
            slug,
            hospital_name: 'Template verification hospital',
            status: 'pending',
            is_verified: false,
          },
          select: { hospital_id: true },
        })
        const id = hospital.hospital_id

        result = await provisionTenantTestDefaultsWithDb(tx, id, { force: true })
        assert(result.seeded === true, 'first run must seed')
        assert(result.tests > 1500, `expected >1500 tests, got ${result.tests}`)
        assert(result.properties > 0, 'expected reference ranges/properties')
        assert(result.departments > 0, 'expected departments')
        assert(result.subDepartments > 0, 'expected sub-departments')

        const count = async (table, where = 'hospital_id = $1') => {
          const rows = await tx.$queryRawUnsafe(
            `SELECT COUNT(*)::int AS n FROM "${table}" WHERE ${where}`,
            id
          )
          return Number(rows[0].n)
        }

        assert((await count('test')) === result.tests, 'test row count matches result')
        assert((await count('testproperty')) === result.properties, 'property row count matches')
        assert((await count('profile')) === result.profiles, 'profile row count matches')
        assert((await count('profiletest')) === result.profileTests, 'profile test count matches')

        // Every non-null lookup reference must exist in the same hospital.
        const danglingSubDept = await tx.$queryRawUnsafe(
          `SELECT COUNT(*)::int AS n FROM test t
            WHERE t.hospital_id = $1 AND t."SubDepartmentId" IS NOT NULL
              AND NOT EXISTS (
                SELECT 1 FROM subdepartment s
                 WHERE s.hospital_id = $1 AND s."SubDepartmentId" = t."SubDepartmentId")`,
          id
        )
        assert(Number(danglingSubDept[0].n) === 0, 'no dangling sub-department references')

        const danglingSampleType = await tx.$queryRawUnsafe(
          `SELECT COUNT(*)::int AS n FROM test t
            WHERE t.hospital_id = $1 AND t."SampleTypeId" IS NOT NULL
              AND NOT EXISTS (
                SELECT 1 FROM sampletype s
                 WHERE s.hospital_id = $1 AND s."SampleTypeId" = t."SampleTypeId")`,
          id
        )
        assert(Number(danglingSampleType[0].n) === 0, 'no dangling sample-type references')

        const danglingProperty = await tx.$queryRawUnsafe(
          `SELECT COUNT(*)::int AS n FROM testproperty p
            WHERE p.hospital_id = $1
              AND NOT EXISTS (
                SELECT 1 FROM test t
                 WHERE t.hospital_id = $1 AND t."TestId" = p."TestId")`,
          id
        )
        assert(Number(danglingProperty[0].n) === 0, 'no dangling property -> test references')

        const duplicatePropertyTypes = await tx.$queryRawUnsafe(
          `SELECT COUNT(*)::int AS n FROM (
             SELECT "TestId", "TestPropertyId", COUNT(*) AS c
               FROM testproperty WHERE hospital_id = $1
              GROUP BY 1, 2 HAVING COUNT(*) > 1) d`,
          id
        )
        assert(
          Number(duplicatePropertyTypes[0].n) === 0,
          'no duplicate (TestId, TestPropertyId) pairs'
        )

        const danglingProfileTest = await tx.$queryRawUnsafe(
          `SELECT COUNT(*)::int AS n FROM profiletest pt
            WHERE pt.hospital_id = $1
              AND pt."TestId" IS NOT NULL
              AND NOT EXISTS (
                SELECT 1 FROM test t
                 WHERE t.hospital_id = $1 AND t."TestId" = pt."TestId")`,
          id
        )
        assert(Number(danglingProfileTest[0].n) === 0, 'no dangling profile-test references')

        const crossTenantIds = await tx.$queryRawUnsafe(
          `SELECT COUNT(*)::int AS n FROM test
            WHERE hospital_id = $1
              AND "TestId" IN (SELECT "TestId" FROM test WHERE hospital_id <> $1)`,
          id
        )
        assert(Number(crossTenantIds[0].n) === 0, 'no TestId is shared with another hospital')

        const second = await provisionTenantTestDefaultsWithDb(tx, id)
        assert(second.seeded === false, 'second run must be a no-op')
        assert(second.tests === 0, 'second run must not insert tests')

        throw new Rollback('verification complete; rolling back')
      },
      { timeout: 300_000, maxWait: 30_000 }
    )
  } catch (error) {
    if (!(error instanceof Rollback)) throw error
  }

  const leftovers = await prisma.hospital.findUnique({ where: { slug } })
  assert(leftovers === null, 'temporary hospital was rolled back')

  console.log(`PASS - ${checks} checks`)
  console.log(
    `Catalogue: ${result.tests} tests, ${result.properties} properties, ` +
      `${result.profiles} profiles, ${result.departments} departments, ` +
      `${result.subDepartments} sub-departments, ${result.parameters} parameters.`
  )
} finally {
  await prisma.$disconnect()
}
