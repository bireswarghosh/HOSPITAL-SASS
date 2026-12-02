import { NextResponse } from 'next/server'

import { getMrdAccess } from '@/lib/mrd/access'
import { recordMrdAudit } from '@/lib/mrd/audit'
import { getActiveStorageConfig } from '@/lib/mrd/storage-config'
import { mrdStorageFileStats } from '@/lib/mrd/storage-sync'
import {
  MRD_STORAGE_PROVIDERS,
  MrdStorageSettingsError,
  activateStorageProvider,
  getStorageConfig,
  listPublicStorageConfigs,
  normalizeProvider,
  recordStorageTest,
  saveStorageConfig,
  storageSecretsEncrypted,
  testStorageConnection,
  type StorageConfigInput,
} from '@/lib/mrd/storage-config'

export const dynamic = 'force-dynamic'

function forbidden() {
  return NextResponse.json({ success: false, message: 'You do not have permission to manage MRD settings.' }, { status: 403 })
}

async function payload(request: Request) {
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return null
  return body as Record<string, unknown>
}

/**
 * GET /api/mrd/settings/storage
 * Lists the hospital's Cloudflare R2 / Amazon S3 / local storage configuration,
 * the active provider and how many files still live on a previous provider.
 */
export async function GET() {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!access.canSettings) return forbidden()

  const active = await getActiveStorageConfig(access.hospitalId)
  const [configs, stats] = await Promise.all([
    listPublicStorageConfigs(access.hospitalId),
    mrdStorageFileStats(access.hospitalId, active.provider),
  ])

  return NextResponse.json({
    success: true,
    data: {
      providers: MRD_STORAGE_PROVIDERS,
      configs,
      active: {
        provider: active.provider,
        bucket: active.bucket,
        endpoint: active.endpoint,
        source: active.source,
        label: MRD_STORAGE_PROVIDERS.find((item) => item.key === active.provider)?.label ?? active.provider,
      },
      stats,
      encryption: { secretsEncrypted: storageSecretsEncrypted() },
      scope: { hospitalId: access.hospitalId },
    },
  })
}

/**
 * PUT /api/mrd/settings/storage
 * Saves (or updates) one provider's credentials for the signed-in hospital and
 * optionally makes it the active storage. Secrets are encrypted at rest.
 */
export async function PUT(request: Request) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!access.canSettings) return forbidden()

  const body = await payload(request)
  if (!body) return NextResponse.json({ success: false, message: 'Invalid request body' }, { status: 400 })

  const provider = normalizeProvider(typeof body.provider === 'string' ? body.provider : '')
  if (!MRD_STORAGE_PROVIDERS.some((item) => item.key === provider)) {
    return NextResponse.json({ success: false, message: 'Unknown storage provider.' }, { status: 400 })
  }

  const input: StorageConfigInput = {
    bucket: typeof body.bucket === 'string' ? body.bucket : null,
    region: typeof body.region === 'string' ? body.region : null,
    endpoint: typeof body.endpoint === 'string' ? body.endpoint : null,
    accessKeyId: typeof body.accessKeyId === 'string' ? body.accessKeyId : null,
    secretAccessKey: typeof body.secretAccessKey === 'string' ? body.secretAccessKey : null,
    publicBaseUrl: typeof body.publicBaseUrl === 'string' ? body.publicBaseUrl : null,
    pathPrefix: typeof body.pathPrefix === 'string' ? body.pathPrefix : null,
    forcePathStyle: Boolean(body.forcePathStyle),
    active: Boolean(body.active),
  }

  try {
    await saveStorageConfig(access.hospitalId, provider, input)
    await recordMrdAudit({
      hospitalId: access.hospitalId,
      action: 'settings.storage',
      description: `Updated ${provider.toUpperCase()} storage settings${input.active ? ' and activated it' : ''}`,
      actorId: access.userId,
      actorName: access.userName,
    })
    const configs = await listPublicStorageConfigs(access.hospitalId)
    return NextResponse.json({ success: true, data: { configs }, message: 'Storage settings saved.' })
  } catch (error) {
    if (error instanceof MrdStorageSettingsError) {
      return NextResponse.json({ success: false, message: error.message }, { status: 400 })
    }
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Could not save storage settings.' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/mrd/settings/storage
 * Actions: `test` (write a probe object), `activate` (switch active provider).
 */
export async function POST(request: Request) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  if (!access.canSettings) return forbidden()

  const body = await payload(request)
  const action = typeof body?.action === 'string' ? body.action : ''
  const provider = normalizeProvider(typeof body?.provider === 'string' ? body.provider : '')

  try {
    if (action === 'activate') {
      await activateStorageProvider(access.hospitalId, provider)
      await recordMrdAudit({
        hospitalId: access.hospitalId,
        action: 'settings.storage.activate',
        description: `Activated ${provider.toUpperCase()} as the MRD document storage`,
        actorId: access.userId,
        actorName: access.userName,
      })
      return NextResponse.json({
        success: true,
        message: `${provider === 'local' ? 'Local disk' : provider.toUpperCase()} is now the active storage.`,
        data: { configs: await listPublicStorageConfigs(access.hospitalId) },
      })
    }

    if (action === 'test') {
      const config = await getStorageConfig(access.hospitalId, provider)
      if (!config) {
        return NextResponse.json(
          { success: false, message: 'Save the credentials for this provider before testing.' },
          { status: 400 }
        )
      }
      const result = await testStorageConnection(config)
      await recordStorageTest(access.hospitalId, provider, result)
      return NextResponse.json({
        success: result.ok,
        message: result.ok ? `${result.message} (${result.latencyMs} ms)` : result.message,
        data: { ...result, configs: await listPublicStorageConfigs(access.hospitalId) },
      })
    }

    return NextResponse.json({ success: false, message: 'Unknown action.' }, { status: 400 })
  } catch (error) {
    if (error instanceof MrdStorageSettingsError) {
      return NextResponse.json({ success: false, message: error.message }, { status: 400 })
    }
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Storage action failed.' },
      { status: 500 }
    )
  }
}
