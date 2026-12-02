import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { MODULE_CATALOG, moduleStorageKey } from '@/lib/module-catalog'

export const dynamic = 'force-dynamic'

const MODULE_KEYS = new Set(MODULE_CATALOG.map((module) => module.key))

/**
 * PATCH /api/saas-admin/hospitals/[id]/modules
 *
 * Assign or deactivate one module for a hospital. The override is stored in
 * `hospital_module`, so the hospital keeps it even if its plan changes later.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const hospitalId = Number(id)
  if (!Number.isInteger(hospitalId)) {
    return NextResponse.json({ success: false, message: 'Invalid hospital id' }, { status: 400 })
  }

  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: hospitalId },
    select: { hospital_id: true, hospital_name: true },
  })
  if (!hospital) {
    return NextResponse.json({ success: false, message: 'Hospital not found' }, { status: 404 })
  }

  const body = (await request.json().catch(() => ({}))) as { moduleKey?: unknown; enabled?: unknown }
  const moduleKey = typeof body.moduleKey === 'string' ? body.moduleKey : ''
  if (!MODULE_KEYS.has(moduleKey)) {
    return NextResponse.json({ success: false, message: 'Unknown module' }, { status: 400 })
  }
  if (typeof body.enabled !== 'boolean') {
    return NextResponse.json({ success: false, message: 'enabled must be true or false' }, { status: 400 })
  }

  const storedKey = moduleStorageKey(moduleKey)
  await prisma.hospital_module.upsert({
    where: { hospital_id_module_key: { hospital_id: hospitalId, module_key: storedKey } },
    create: {
      hospital_id: hospitalId,
      module_key: storedKey,
      enabled: body.enabled,
      updated_at: new Date(),
    },
    update: { enabled: body.enabled, updated_at: new Date() },
  })

  await logSaasAction({
    admin: access.admin,
    action: 'hospital.module',
    page: `/saas-admin/hospitals/${hospitalId}`,
    details: `${body.enabled ? 'Enabled' : 'Disabled'} ${moduleKey} for ${hospital.hospital_name}`,
    request,
  })

  return NextResponse.json({
    success: true,
    data: { moduleKey, enabled: body.enabled },
    message: `${moduleKey} ${body.enabled ? 'assigned' : 'deactivated'}`,
  })
}
