import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { provisionTenantTestDefaults } from '@/lib/test-template-provisioning'

/**
 * `POST /api/saas-admin/hospitals/[id]/seed-defaults`
 *
 * Backfill / repair path for the default test catalogue.
 *
 * Normal activation (`/status` with `active`) already seeds automatically.
 * This endpoint exists for:
 * - a hospital that was activated before migration 0026,
 * - a hospital whose template was empty at activation time,
 * - an operator re-running the seed after taking a new template snapshot.
 *
 * `force: true` bypasses the `defaults_seeded_at` marker. It is still
 * duplicate-safe: tests whose name or code already exists in that hospital
 * are skipped, so it does not double the master.
 */

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const hospitalId = Number(id)
  if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid hospital id' }, { status: 400 })
  }

  let body: { force?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    // An empty body is valid: it means "seed if not seeded yet".
  }
  const force = body?.force === true

  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: hospitalId },
    select: { hospital_id: true, hospital_name: true, slug: true, status: true },
  })
  if (!hospital) {
    return NextResponse.json({ success: false, message: 'Hospital not found' }, { status: 404 })
  }

  try {
    const result = await provisionTenantTestDefaults(hospitalId, { force })
    await logSaasAction({
      admin: access.admin,
      action: 'hospital.seed_test_defaults',
      page: `/saas-admin/hospitals/${hospitalId}`,
      details:
        `Default test catalogue v${result.templateVersion} for "${hospital.hospital_name}"` +
        (result.seeded
          ? `: seeded ${result.tests} tests, ${result.properties} properties, ` +
            `${result.profiles} profiles (${result.skippedTests} duplicates skipped)`
          : `: skipped - ${result.skippedReason}`),
      request,
    })
    return NextResponse.json({
      success: true,
      data: result,
      message: result.seeded
        ? `Seeded ${result.tests} tests into ${hospital.hospital_name}`
        : result.skippedReason ?? 'Nothing to do',
    })
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : 'Seeding failed',
      },
      { status: 500 }
    )
  }
}
