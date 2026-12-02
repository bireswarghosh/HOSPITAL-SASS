import 'server-only'

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { mkdir, writeFile, unlink } from 'node:fs/promises'
import path from 'node:path'
import type { S3Client } from '@aws-sdk/client-s3'

import { prisma } from '@/lib/prisma'

export type MrdStorageProvider = 'r2' | 's3' | 'local'

export type MrdStorageProviderMeta = {
  key: MrdStorageProvider
  label: string
  tagline: string
  description: string
  isDefault: boolean
  requiresCredentials: boolean
  fields: Array<'bucket' | 'region' | 'endpoint' | 'accessKeyId' | 'secretAccessKey' | 'publicBaseUrl' | 'pathPrefix' | 'forcePathStyle'>
}

/** Provider catalogue rendered by the settings page and validated by the API. */
export const MRD_STORAGE_PROVIDERS: MrdStorageProviderMeta[] = [
  {
    key: 'r2',
    label: 'Cloudflare R2',
    tagline: 'Default · S3-compatible object storage',
    description: 'Zero egress fees on Cloudflare R2. Recommended for medical records.',
    isDefault: true,
    requiresCredentials: true,
    fields: ['bucket', 'endpoint', 'accessKeyId', 'secretAccessKey', 'publicBaseUrl', 'pathPrefix'],
  },
  {
    key: 's3',
    label: 'Amazon S3',
    tagline: 'AWS object storage',
    description: 'Standard AWS S3 bucket with optional custom endpoint (MinIO, Wasabi, Backblaze).',
    isDefault: false,
    requiresCredentials: true,
    fields: ['bucket', 'region', 'endpoint', 'accessKeyId', 'secretAccessKey', 'pathPrefix', 'forcePathStyle'],
  },
  {
    key: 'local',
    label: 'Local Server Disk',
    tagline: 'Private folder on this server',
    description: 'Files stay on the application server under private-uploads/mrd. No credentials needed.',
    isDefault: false,
    requiresCredentials: false,
    fields: ['pathPrefix'],
  },
]

export type ResolvedMrdStorage = {
  provider: MrdStorageProvider
  bucket: string | null
  region: string | null
  endpoint: string | null
  accessKeyId: string | null
  secretAccessKey: string | null
  publicBaseUrl: string | null
  pathPrefix: string | null
  forcePathStyle: boolean
  /** Where the configuration came from, useful for settings diagnostics. */
  source: 'database' | 'environment' | 'default'
}

export type PublicMrdStorageConfig = {
  provider: MrdStorageProvider
  bucket: string | null
  region: string | null
  endpoint: string | null
  accessKeyId: string | null
  publicBaseUrl: string | null
  pathPrefix: string | null
  forcePathStyle: boolean
  isActive: boolean
  hasSecret: boolean
  configured: boolean
  lastTestedAt: string | null
  lastTestOk: boolean | null
  lastTestMessage: string | null
}

export const MRD_LOCAL_ROOT = path.join(process.cwd(), 'private-uploads', 'mrd')

const SECRET_MAGIC = 'v1'

function credentialKey(): Buffer | null {
  const configured = process.env.MRD_FILE_ENCRYPTION_KEY?.trim()
  if (configured) {
    if (/^[0-9a-f]{64}$/i.test(configured)) return Buffer.from(configured, 'hex')
    const asBase64 = Buffer.from(configured, 'base64')
    if (asBase64.length === 32) return asBase64
    return createHash('sha256').update(configured).digest()
  }
  const secret = process.env.SESSION_SECRET?.trim()
  if (!secret) return null
  return createHash('sha256').update(`mrd-storage-credentials-v1:${secret}`).digest()
}

/** AES-256-GCM `v1:iv:tag:ciphertext` (base64url) for stored provider secrets. */
export function encryptStorageSecret(plain: string): string {
  if (!plain) return ''
  const key = credentialKey()
  // Without a deployment secret we still persist, but base64 only. The API
  // surfaces this as a warning instead of pretending the value is encrypted.
  if (!key) return `plain:${Buffer.from(plain, 'utf8').toString('base64')}`
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [SECRET_MAGIC, iv.toString('base64url'), tag.toString('base64url'), encrypted.toString('base64url')].join(':')
}

export function decryptStorageSecret(stored: string | null | undefined): string {
  if (!stored) return ''
  if (stored.startsWith('plain:')) return Buffer.from(stored.slice(6), 'base64').toString('utf8')
  const parts = stored.split(':')
  if (parts.length !== 4 || parts[0] !== SECRET_MAGIC) return ''
  const key = credentialKey()
  if (!key) return ''
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(parts[1], 'base64url'))
    decipher.setAuthTag(Buffer.from(parts[2], 'base64url'))
    return Buffer.concat([decipher.update(Buffer.from(parts[3], 'base64url')), decipher.final()]).toString('utf8')
  } catch {
    return ''
  }
}

export function storageSecretsEncrypted(): boolean {
  return Boolean(credentialKey())
}

function envS3Config(): ResolvedMrdStorage | null {
  const driver = process.env.MRD_STORAGE_DRIVER?.trim().toLowerCase()
  const bucket = process.env.S3_BUCKET?.trim()
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim()
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim()
  if (!bucket || !accessKeyId || !secretAccessKey) return null
  if (driver !== 's3' && driver !== 'r2') return null
  return {
    provider: driver === 'r2' ? 'r2' : 's3',
    bucket,
    region: process.env.S3_REGION?.trim() || 'auto',
    endpoint: process.env.S3_ENDPOINT?.trim() || null,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl: null,
    pathPrefix: null,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    source: 'environment',
  }
}

function rowToResolved(row: {
  provider: string
  bucket: string | null
  region: string | null
  endpoint: string | null
  access_key_id: string | null
  secret_access_key: string | null
  public_base_url: string | null
  path_prefix: string | null
  force_path_style: boolean
}): ResolvedMrdStorage {
  return {
    provider: normalizeProvider(row.provider),
    bucket: row.bucket?.trim() || null,
    region: row.region?.trim() || null,
    endpoint: row.endpoint?.trim() || null,
    accessKeyId: row.access_key_id?.trim() || null,
    secretAccessKey: decryptStorageSecret(row.secret_access_key),
    publicBaseUrl: row.public_base_url?.trim() || null,
    pathPrefix: row.path_prefix?.trim().replace(/^\/+|\/+$/g, '') || null,
    forcePathStyle: row.force_path_style,
    source: 'database',
  }
}

export function normalizeProvider(value: string | null | undefined): MrdStorageProvider {
  const provider = String(value ?? '').trim().toLowerCase()
  if (provider === 's3' || provider === 'amazon-s3' || provider === 'aws') return 's3'
  if (provider === 'r2' || provider === 'cloudflare' || provider === 'cloudflare-r2') return 'r2'
  return 'local'
}

export function storageConfigComplete(config: ResolvedMrdStorage): boolean {
  if (config.provider === 'local') return true
  return Boolean(config.bucket && config.accessKeyId && config.secretAccessKey)
}

type CacheEntry = { expires: number; config: ResolvedMrdStorage }
const activeCache = new Map<number, CacheEntry>()
const CACHE_TTL_MS = 15_000

export function invalidateStorageCache(hospitalId: number) {
  activeCache.delete(hospitalId)
}

/**
 * Active storage for a hospital. Precedence:
 *   1. the row flagged active in `mrd_storage_config`, when it has credentials;
 *   2. a legacy environment-level S3/R2 configuration;
 *   3. the local disk (Cloudflare R2 stays the UI default until it is connected).
 */
export async function getActiveStorageConfig(hospitalId: number): Promise<ResolvedMrdStorage> {
  const cached = activeCache.get(hospitalId)
  if (cached && cached.expires > Date.now()) return cached.config

  const rows = await prisma.mrd_storage_config.findMany({ where: { hospital_id: hospitalId } })
  const activeRow = rows.find((row) => row.is_active)
  let config: ResolvedMrdStorage | null = activeRow ? rowToResolved(activeRow) : null
  if (config && !storageConfigComplete(config)) config = null
  if (!config) config = envS3Config()
  if (!config) {
    config = {
      provider: 'local',
      bucket: null,
      region: null,
      endpoint: null,
      accessKeyId: null,
      secretAccessKey: null,
      publicBaseUrl: null,
      pathPrefix: null,
      forcePathStyle: false,
      source: 'default',
    }
  }

  activeCache.set(hospitalId, { expires: Date.now() + CACHE_TTL_MS, config })
  return config
}

/** Configuration for one provider, whether or not it is the active one. */
export async function getStorageConfig(hospitalId: number, provider: MrdStorageProvider): Promise<ResolvedMrdStorage | null> {
  if (provider === 'local') {
    const row = await prisma.mrd_storage_config.findUnique({
      where: { hospital_id_provider: { hospital_id: hospitalId, provider: 'local' } },
    })
    return row
      ? rowToResolved(row)
      : {
          provider: 'local',
          bucket: null,
          region: null,
          endpoint: null,
          accessKeyId: null,
          secretAccessKey: null,
          publicBaseUrl: null,
          pathPrefix: null,
          forcePathStyle: false,
          source: 'default',
        }
  }
  const row = await prisma.mrd_storage_config.findUnique({
    where: { hospital_id_provider: { hospital_id: hospitalId, provider } },
  })
  if (row) {
    const config = rowToResolved(row)
    return storageConfigComplete(config) ? config : null
  }
  const env = envS3Config()
  return env && env.provider === provider ? env : null
}

/** Every configured provider for a hospital, for read/delete fallback. */
export async function listConfiguredStorage(hospitalId: number): Promise<ResolvedMrdStorage[]> {
  const rows = await prisma.mrd_storage_config.findMany({ where: { hospital_id: hospitalId } })
  const configs = rows.map(rowToResolved).filter(storageConfigComplete)
  const env = envS3Config()
  if (env && !configs.some((config) => config.provider === env.provider)) configs.push(env)
  return configs
}

export type StorageConfigInput = {
  bucket?: string | null
  region?: string | null
  endpoint?: string | null
  accessKeyId?: string | null
  secretAccessKey?: string | null
  publicBaseUrl?: string | null
  pathPrefix?: string | null
  forcePathStyle?: boolean | null
  active?: boolean
}

function clean(value: string | null | undefined, max: number): string | null {
  const trimmed = String(value ?? '').trim()
  if (!trimmed) return null
  return trimmed.slice(0, max)
}

export class MrdStorageSettingsError extends Error {}

/** Persist/update a provider configuration and optionally make it active. */
export async function saveStorageConfig(
  hospitalId: number,
  provider: MrdStorageProvider,
  input: StorageConfigInput
) {
  const existing = await prisma.mrd_storage_config.findUnique({
    where: { hospital_id_provider: { hospital_id: hospitalId, provider } },
  })

  const bucket = clean(input.bucket, 255)
  const region = clean(input.region, 64) ?? (provider === 'r2' ? 'auto' : null)
  const endpoint = clean(input.endpoint, 500)
  const accessKeyId = clean(input.accessKeyId, 255)
  const publicBaseUrl = clean(input.publicBaseUrl, 500)
  const pathPrefix = clean(input.pathPrefix, 160)?.replace(/^\/+|\/+$/g, '') ?? null
  const forcePathStyle = Boolean(input.forcePathStyle)
  const submittedSecret = String(input.secretAccessKey ?? '').trim()

  if (provider !== 'local') {
    if (!bucket) throw new MrdStorageSettingsError('Bucket name is required.')
    if (!accessKeyId) throw new MrdStorageSettingsError('Access key ID is required.')
    if (!submittedSecret && !existing?.secret_access_key) {
      throw new MrdStorageSettingsError('Secret access key is required.')
    }
    if (provider === 'r2' && !endpoint) {
      throw new MrdStorageSettingsError('R2 endpoint is required (https://<account-id>.r2.cloudflarestorage.com).')
    }
    if (endpoint && !/^https?:\/\//i.test(endpoint)) {
      throw new MrdStorageSettingsError('Endpoint must start with http:// or https://')
    }
  }

  const secretAccessKey = submittedSecret
    ? encryptStorageSecret(submittedSecret)
    : existing?.secret_access_key ?? null

  const row = await prisma.mrd_storage_config.upsert({
    where: { hospital_id_provider: { hospital_id: hospitalId, provider } },
    create: {
      hospital_id: hospitalId,
      provider,
      bucket,
      region,
      endpoint,
      access_key_id: accessKeyId,
      secret_access_key: secretAccessKey,
      public_base_url: publicBaseUrl,
      path_prefix: pathPrefix,
      force_path_style: forcePathStyle,
      is_active: Boolean(input.active),
    },
    update: {
      bucket,
      region,
      endpoint,
      access_key_id: accessKeyId,
      secret_access_key: secretAccessKey,
      public_base_url: publicBaseUrl,
      path_prefix: pathPrefix,
      force_path_style: forcePathStyle,
      ...(input.active ? { is_active: true } : {}),
      updated_at: new Date(),
    },
  })

  if (row.is_active) {
    await prisma.mrd_storage_config.updateMany({
      where: { hospital_id: hospitalId, provider: { not: provider } },
      data: { is_active: false },
    })
  }
  invalidateStorageCache(hospitalId)
  return row
}

export async function activateStorageProvider(hospitalId: number, provider: MrdStorageProvider) {
  if (provider !== 'local') {
    const config = await getStorageConfig(hospitalId, provider)
    if (!config || !storageConfigComplete(config)) {
      throw new MrdStorageSettingsError('Save this provider’s credentials before activating it.')
    }
  }
  await prisma.mrd_storage_config.updateMany({ where: { hospital_id: hospitalId }, data: { is_active: false } })
  await prisma.mrd_storage_config.upsert({
    where: { hospital_id_provider: { hospital_id: hospitalId, provider } },
    create: { hospital_id: hospitalId, provider, is_active: true },
    update: { is_active: true, updated_at: new Date() },
  })
  invalidateStorageCache(hospitalId)
}

/** Public (secret-free) view for the settings page. */
export async function listPublicStorageConfigs(hospitalId: number): Promise<PublicMrdStorageConfig[]> {
  const rows = await prisma.mrd_storage_config.findMany({ where: { hospital_id: hospitalId } })
  const env = envS3Config()
  const active = await getActiveStorageConfig(hospitalId)

  return MRD_STORAGE_PROVIDERS.map((meta) => {
    const row = rows.find((item) => item.provider === meta.key)
    const resolved = row ? rowToResolved(row) : null
    const envMatch = env && env.provider === meta.key ? env : null
    const config = resolved ?? envMatch
    return {
      provider: meta.key,
      bucket: config?.bucket ?? null,
      region: config?.region ?? null,
      endpoint: config?.endpoint ?? null,
      accessKeyId: config?.accessKeyId ?? null,
      publicBaseUrl: config?.publicBaseUrl ?? null,
      pathPrefix: config?.pathPrefix ?? null,
      forcePathStyle: config?.forcePathStyle ?? false,
      isActive: active.provider === meta.key,
      hasSecret: Boolean(config?.secretAccessKey || row?.secret_access_key),
      configured: meta.key === 'local' ? Boolean(row || active.provider === 'local') : Boolean(config && storageConfigComplete(config)),
      lastTestedAt: row?.last_tested_at ? row.last_tested_at.toISOString() : null,
      lastTestOk: row?.last_test_ok ?? null,
      lastTestMessage: row?.last_test_message ?? null,
    }
  })
}

export type StorageTestResult = { ok: boolean; message: string; latencyMs: number }

/** Probe a configuration: write a tiny object (or file) and remove it again. */
export async function testStorageConnection(config: ResolvedMrdStorage): Promise<StorageTestResult> {
  const started = Date.now()
  try {
    if (config.provider === 'local') {
      const folder = path.join(MRD_LOCAL_ROOT, `.healthcheck`)
      await mkdir(folder, { recursive: true })
      const probe = path.join(folder, `${Date.now()}-${randomBytes(4).toString('hex')}.txt`)
      await writeFile(probe, 'ok')
      await unlink(probe).catch(() => undefined)
      return { ok: true, message: 'Local folder is writable.', latencyMs: Date.now() - started }
    }

    const { client } = await s3ClientFor(config)
    const { HeadBucketCommand, PutObjectCommand, DeleteObjectCommand } = await import('@aws-sdk/client-s3')
    const key = `${config.pathPrefix ? `${config.pathPrefix}/` : ''}.healthcheck/${Date.now()}-${randomBytes(4).toString('hex')}.txt`
    await client.send(new HeadBucketCommand({ Bucket: config.bucket! }))
    await client.send(
      new PutObjectCommand({
        Bucket: config.bucket!,
        Key: key,
        Body: Buffer.from('mrd-storage-healthcheck'),
        ContentType: 'text/plain',
      })
    )
    await client.send(new DeleteObjectCommand({ Bucket: config.bucket!, Key: key })).catch(() => undefined)
    return {
      ok: true,
      message: `Connected to ${config.provider === 'r2' ? 'Cloudflare R2' : 'Amazon S3'} bucket "${config.bucket}".`,
      latencyMs: Date.now() - started,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Connection failed.'
    return { ok: false, message: message.slice(0, 500), latencyMs: Date.now() - started }
  }
}

export async function recordStorageTest(
  hospitalId: number,
  provider: MrdStorageProvider,
  result: StorageTestResult
) {
  const existing = await prisma.mrd_storage_config.findUnique({
    where: { hospital_id_provider: { hospital_id: hospitalId, provider } },
  })
  if (!existing) return
  await prisma.mrd_storage_config.update({
    where: { hospital_id_provider: { hospital_id: hospitalId, provider } },
    data: {
      last_tested_at: new Date(),
      last_test_ok: result.ok,
      last_test_message: result.ok ? `${result.message} (${result.latencyMs} ms)` : result.message,
    },
  })
}

const clientCache = new Map<string, S3Client>()

export async function s3ClientFor(config: ResolvedMrdStorage): Promise<{ client: S3Client }> {
  if (!config.bucket || !config.accessKeyId || !config.secretAccessKey) {
    throw new Error('S3 storage is not configured.')
  }
  const key = [config.endpoint ?? '', config.region ?? 'auto', config.bucket, config.accessKeyId].join('|')
  const cached = clientCache.get(key)
  if (cached) return { client: cached }
  const { S3Client } = await import('@aws-sdk/client-s3')
  const client = new S3Client({
    region: config.region || 'auto',
    endpoint: config.endpoint || undefined,
    forcePathStyle: config.forcePathStyle,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  })
  clientCache.set(key, client)
  return { client }
}
