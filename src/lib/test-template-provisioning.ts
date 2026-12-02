import 'server-only'

import { prisma } from '@/lib/prisma'
import {
  getTestTemplateStatus as getTestTemplateStatusWithDb,
  provisionTenantTestDefaultsWithDb,
  type ProvisioningDb,
  type ProvisionResult,
  type TestTemplateStatus,
} from '@/lib/test-template-provisioning-core'

export type { ProvisionResult, TestTemplateStatus }

/** Reads the last template snapshot metadata. */
export async function getTestTemplateStatus(): Promise<TestTemplateStatus> {
  return getTestTemplateStatusWithDb(prisma as unknown as ProvisioningDb)
}

/**
 * Copies the default test catalogue into one hospital in a single transaction.
 *
 * Kept in a separate core module (`test-template-provisioning-core.ts`) so the
 * clone can be exercised against a real database without importing
 * `server-only`. This wrapper is the only thing application code calls.
 */
export async function provisionTenantTestDefaults(
  hospitalId: number,
  options: { force?: boolean } = {}
): Promise<ProvisionResult> {
  if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
    throw new Error(`Invalid hospital id: ${hospitalId}`)
  }

  return prisma.$transaction(
    (tx) =>
      provisionTenantTestDefaultsWithDb(
        tx as unknown as ProvisioningDb,
        hospitalId,
        options
      ),
    { timeout: 300_000, maxWait: 30_000 }
  )
}
