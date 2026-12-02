import 'server-only'

import { prisma } from '@/lib/prisma'
import type { Prisma } from '@prisma/client'

type MrdDb = Prisma.TransactionClient | typeof prisma

export type MrdProvisionResult = {
  hospitalId: number
  createdModule: boolean
  categories: number
  tags: number
  stages: number
  folders: number
}

const DEFAULT_CATEGORIES = [
  'Medical Records',
  'Legal',
  'Consent',
  'Insurance',
  'Laboratory',
  'Imaging',
  'Discharge',
  'Administrative',
]

const DEFAULT_TAGS = ['Critical', 'Consent', 'Insurance', 'Discharge', 'Laboratory', 'Imaging', 'Confidential']

const DEFAULT_STAGES: Array<{ title: string; color: string }> = [
  { title: 'Draft', color: '#94a3b8' },
  { title: 'In Review', color: '#f59e0b' },
  { title: 'Approved', color: '#10b981' },
  { title: 'Archived', color: '#6366f1' },
]

const DEFAULT_FOLDERS = ['Patient Records', 'Legal', 'Administrative', 'Consents']

/**
 * Idempotent MRD provisioning. Called when a hospital is created/activated and
 * safe to re-run for repair. The module row is the source of truth for whether
 * the MRD Documents section is enabled for a tenant.
 *
 * Runs OUTSIDE the hospital-create transaction on purpose: ~10 statements over
 * a remote database easily exceed the 5s interactive-transaction budget (each
 * statement holds the transaction open while it round-trips). The hospital row
 * itself is a single atomic create; if seeding fails it is logged and retried
 * on activation, so a slow network can never turn registration into a 500.
 */
export async function provisionMrdModule(
  hospitalId: number,
  db: MrdDb = prisma
): Promise<MrdProvisionResult> {
  if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
    throw new Error(`Invalid hospital id: ${hospitalId}`)
  }

  const existing = await db.hospital_module.findUnique({
    where: { hospital_id_module_key: { hospital_id: hospitalId, module_key: 'mrd_documents' } },
    select: { id: true },
  })

  await db.hospital_module.upsert({
    where: { hospital_id_module_key: { hospital_id: hospitalId, module_key: 'mrd_documents' } },
    create: {
      hospital_id: hospitalId,
      module_key: 'mrd_documents',
      enabled: true,
      settings_json: { documentPrefix: 'MRD-', phase: 2 },
      provisioned_at: new Date(),
    },
    update: {
      enabled: true,
      provisioned_at: new Date(),
      updated_at: new Date(),
    },
  })

  await db.mrd_setting.upsert({
    where: { hospital_id: hospitalId },
    create: { hospital_id: hospitalId, document_prefix: 'MRD-', reminder_prefix: 'RMD-' },
    update: {},
  })

  await db.mrd_category.createMany({
    data: DEFAULT_CATEGORIES.map((title) => ({ hospital_id: hospitalId, title })),
    skipDuplicates: true,
  })
  await db.mrd_tag.createMany({
    data: DEFAULT_TAGS.map((title) => ({ hospital_id: hospitalId, title })),
    skipDuplicates: true,
  })
  await db.mrd_stage.createMany({
    data: DEFAULT_STAGES.map((stage) => ({ hospital_id: hospitalId, ...stage })),
    skipDuplicates: true,
  })

  let folders = 0
  // One round-trip instead of one find (+maybe create) per folder: fetch the
  // existing top-level names, then insert only the missing ones.
  const existingFolders = await db.mrd_folder.findMany({
    where: { hospital_id: hospitalId, parent_folder_id: null, name: { in: DEFAULT_FOLDERS } },
    select: { name: true },
  })
  const have = new Set(existingFolders.map((folder) => folder.name))
  const missing = DEFAULT_FOLDERS.filter((name) => !have.has(name))
  if (missing.length > 0) {
    const created = await db.mrd_folder.createMany({
      data: missing.map((name) => ({ hospital_id: hospitalId, name, created_by: null })),
    })
    folders = created.count;
  }

  const [categories, tags, stages] = await Promise.all([
    db.mrd_category.count({ where: { hospital_id: hospitalId } }),
    db.mrd_tag.count({ where: { hospital_id: hospitalId } }),
    db.mrd_stage.count({ where: { hospital_id: hospitalId } }),
  ])

  return { hospitalId, createdModule: !existing, categories, tags, stages, folders }
}
