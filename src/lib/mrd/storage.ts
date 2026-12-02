import 'server-only'

import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'

import {
  MRD_LOCAL_ROOT,
  getActiveStorageConfig,
  getStorageConfig,
  listConfiguredStorage,
  normalizeProvider,
  type MrdStorageProvider,
  type ResolvedMrdStorage,
} from '@/lib/mrd/storage-config'

const ROOT = MRD_LOCAL_ROOT
const MAX_FILE_BYTES = 50 * 1024 * 1024

const BLOCKED_EXTENSIONS = new Set([
  'php', 'php3', 'php4', 'php5', 'php7', 'php8', 'phtml', 'pht', 'phps', 'phar',
  'cgi', 'pl', 'py', 'sh', 'bash', 'exe', 'bat', 'cmd', 'js', 'mjs', 'cjs',
  'html', 'htm', 'svg', 'htaccess', 'jsp', 'asp', 'aspx',
])

const ALLOWED_EXTENSIONS = new Set([
  'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'tif', 'tiff',
  'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'txt', 'rtf',
  'zip', '7z', 'rar', 'json', 'xml', 'mp3', 'wav', 'mp4', 'mov', 'avi',
])

export type StoredMrdFile = {
  storageKey: string
  storageProvider: MrdStorageProvider
  originalName: string
  mimeType: string
  sizeBytes: number
  sha256: string
}

export class MrdStorageError extends Error {}

function safeExtension(name: string): string {
  const raw = path.extname(name).replace('.', '').toLowerCase()
  if (!raw) return 'dat'
  if (BLOCKED_EXTENSIONS.has(raw)) throw new MrdStorageError('This file type is not allowed.')
  if (!ALLOWED_EXTENSIONS.has(raw)) throw new MrdStorageError(`Unsupported file type .${raw}`)
  return raw
}

function safeOriginalName(name: string): string {
  return path.basename(name).replace(/[\u0000-\u001f]/g, '').slice(0, 255) || 'document'
}

function localPath(storageKey: string) {
  const target = path.resolve(ROOT, storageKey)
  if (!target.startsWith(path.resolve(ROOT) + path.sep)) throw new MrdStorageError('Invalid storage key.')
  return target
}

/** Magic prefix distinguishes AES-GCM payloads from legacy plaintext files. */
const ENCRYPTION_MAGIC = Buffer.from('MRD1')
const IV_BYTES = 12
const TAG_BYTES = 16

/**
 * 32-byte AES-256-GCM key. Prefer an explicit MRD_FILE_ENCRYPTION_KEY
 * (64-char hex or base64); otherwise derive a stable deployment key from
 * SESSION_SECRET so existing installations become encrypted without a new
 * mandatory environment variable.
 */
function fileEncryptionKey(): Buffer | null {
  const configured = process.env.MRD_FILE_ENCRYPTION_KEY?.trim()
  if (configured) {
    const hex = /^[0-9a-f]{64}$/i.test(configured)
      ? Buffer.from(configured, 'hex')
      : Buffer.from(configured, 'base64')
    if (hex.length === 32) return hex
    return createHash('sha256').update(configured).digest()
  }
  const secret = process.env.SESSION_SECRET?.trim()
  if (!secret) return null
  return createHash('sha256').update(`mrd-file-v1:${secret}`).digest()
}

/** Encrypt bytes at rest. Returns null when no key is configured (legacy mode). */
function encryptBuffer(buffer: Buffer): Buffer | null {
  const key = fileEncryptionKey()
  if (!key) return null
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(ENCRYPTION_MAGIC)
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([ENCRYPTION_MAGIC, iv, tag, encrypted])
}

/** Decrypt an MRD1 payload; legacy plaintext files are returned unchanged. */
function decryptBuffer(buffer: Buffer): Buffer {
  if (buffer.length < ENCRYPTION_MAGIC.length || !buffer.subarray(0, 4).equals(ENCRYPTION_MAGIC)) {
    return buffer
  }
  const key = fileEncryptionKey()
  if (!key) throw new MrdStorageError('MRD encryption key is not configured.')
  const ivStart = ENCRYPTION_MAGIC.length
  const tagStart = ivStart + IV_BYTES
  const dataStart = tagStart + TAG_BYTES
  if (buffer.length <= dataStart) throw new MrdStorageError('Encrypted MRD file is malformed.')
  const iv = buffer.subarray(ivStart, tagStart)
  const tag = buffer.subarray(tagStart, dataStart)
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAAD(ENCRYPTION_MAGIC)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(buffer.subarray(dataStart)), decipher.final()])
}

function objectKey(config: ResolvedMrdStorage, storageKey: string) {
  return config.pathPrefix ? `${config.pathPrefix}/${storageKey}` : storageKey
}

async function putObject(
  config: ResolvedMrdStorage,
  storageKey: string,
  payload: Buffer,
  contentType: string,
  metadata: Record<string, string>
) {
  if (config.provider === 'local') {
    const target = localPath(objectKey(config, storageKey))
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, payload)
    return
  }
  const { s3ClientFor } = await import('@/lib/mrd/storage-config')
  const { client } = await s3ClientFor(config)
  const { PutObjectCommand } = await import('@aws-sdk/client-s3')
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket!,
      Key: objectKey(config, storageKey),
      Body: payload,
      ContentType: contentType,
      Metadata: metadata,
    })
  )
}

async function getObject(config: ResolvedMrdStorage, storageKey: string): Promise<Buffer> {
  if (config.provider === 'local') {
    return readFile(localPath(objectKey(config, storageKey)))
  }
  const { s3ClientFor } = await import('@/lib/mrd/storage-config')
  const { client } = await s3ClientFor(config)
  const { GetObjectCommand } = await import('@aws-sdk/client-s3')
  const response = await client.send(new GetObjectCommand({ Bucket: config.bucket!, Key: objectKey(config, storageKey) }))
  const body = response.Body as { transformToByteArray?: () => Promise<Uint8Array> } | undefined
  if (!body?.transformToByteArray) throw new MrdStorageError('S3 object body is missing.')
  return Buffer.from(await body.transformToByteArray())
}

async function removeObject(config: ResolvedMrdStorage, storageKey: string): Promise<void> {
  if (config.provider === 'local') {
    await unlink(localPath(objectKey(config, storageKey))).catch(() => undefined)
    return
  }
  const { s3ClientFor } = await import('@/lib/mrd/storage-config')
  const { client } = await s3ClientFor(config)
  const { DeleteObjectCommand } = await import('@aws-sdk/client-s3')
  await client.send(new DeleteObjectCommand({ Bucket: config.bucket!, Key: objectKey(config, storageKey) }))
}

async function writeBuffer(
  hospitalId: number,
  originalName: string,
  mimeType: string,
  buffer: Buffer,
  provider?: MrdStorageProvider
): Promise<StoredMrdFile> {
  if (buffer.length > MAX_FILE_BYTES) throw new MrdStorageError('Files must be 50 MB or smaller.')
  const original = safeOriginalName(originalName)
  const extension = safeExtension(original)
  const storedName = `${Date.now()}-${randomUUID()}.${extension}`
  const storageKey = `${hospitalId}/${storedName}`
  const sha256 = createHash('sha256').update(buffer).digest('hex')
  const encrypted = encryptBuffer(buffer)
  const payload = encrypted ?? buffer

  const config = provider
    ? (await getStorageConfig(hospitalId, provider)) ?? (await getActiveStorageConfig(hospitalId))
    : await getActiveStorageConfig(hospitalId)

  await putObject(config, storageKey, payload, encrypted ? 'application/octet-stream' : mimeType || 'application/octet-stream', {
    originalName: encodeURIComponent(original),
    sha256,
    encrypted: encrypted ? 'aes-256-gcm' : 'none',
  })

  return {
    storageKey,
    storageProvider: config.provider,
    originalName: original,
    mimeType,
    sizeBytes: buffer.length,
    sha256,
  }
}

/** Store a private MRD upload in the hospital's active storage. */
export async function storeMrdFile(hospitalId: number, file: File, provider?: MrdStorageProvider): Promise<StoredMrdFile> {
  if (!file || file.size <= 0) throw new MrdStorageError('No file uploaded.')
  if (file.size > MAX_FILE_BYTES) throw new MrdStorageError('Files must be 50 MB or smaller.')
  return writeBuffer(hospitalId, file.name, file.type || 'application/octet-stream', Buffer.from(await file.arrayBuffer()), provider)
}

/**
 * Read a stored object. When the provider is known it is tried first; otherwise
 * the active provider, local disk and any other connected provider are tried in
 * turn so files written before a storage switch still open.
 */
export async function readMrdFile(storageKey: string, provider?: string | null): Promise<Buffer> {
  const explicit = provider ? normalizeProvider(provider) : null
  const attempted: string[] = []
  const errors: string[] = []

  const hospitalId = Number(storageKey.split('/')[0])
  const ordered: Array<ResolvedMrdStorage | null> = []
  if (explicit && Number.isFinite(hospitalId)) ordered.push(await getStorageConfig(hospitalId, explicit))
  if (Number.isFinite(hospitalId)) {
    ordered.push(await getActiveStorageConfig(hospitalId))
    const configured = await listConfiguredStorage(hospitalId)
    for (const config of configured) ordered.push(config)
  }
  ordered.push({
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
  })

  for (const config of ordered) {
    if (!config) continue
    if (attempted.includes(config.provider)) continue
    attempted.push(config.provider)
    try {
      return decryptBuffer(await getObject(config, storageKey))
    } catch (error) {
      errors.push(`${config.provider}: ${error instanceof Error ? error.message : 'read failed'}`)
    }
  }

  throw new MrdStorageError(`Stored file could not be read (${errors.join('; ') || 'no storage configured'}).`)
}

/** Store a generated private file (for example a stamped signing PDF). */
export async function storeMrdGeneratedFile(
  hospitalId: number,
  originalName: string,
  mimeType: string,
  buffer: Buffer,
  provider?: MrdStorageProvider
): Promise<StoredMrdFile> {
  return writeBuffer(hospitalId, originalName, mimeType, buffer, provider)
}

/** Best-effort delete from the provider that holds it (and any fallback). */
export async function deleteMrdFile(storageKey: string, provider?: string | null): Promise<void> {
  const explicit = provider ? normalizeProvider(provider) : null
  const hospitalId = Number(storageKey.split('/')[0])
  const attempted: string[] = []
  const targets: Array<ResolvedMrdStorage | null> = []
  if (explicit && Number.isFinite(hospitalId)) targets.push(await getStorageConfig(hospitalId, explicit))
  if (Number.isFinite(hospitalId)) {
    targets.push(await getActiveStorageConfig(hospitalId))
    targets.push(...(await listConfiguredStorage(hospitalId)))
  }
  targets.push({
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
  })

  for (const config of targets) {
    if (!config) continue
    if (attempted.includes(config.provider)) continue
    attempted.push(config.provider)
    await removeObject(config, storageKey).catch(() => undefined)
  }
}

/** Health details for the reports page without exposing credentials. */
export function mrdStorageInfo() {
  const bucket = process.env.S3_BUCKET?.trim() || null
  const endpoint = process.env.S3_ENDPOINT?.trim() || null
  return {
    driver: process.env.MRD_STORAGE_DRIVER?.trim() === 'r2' ? 'r2' : process.env.MRD_STORAGE_DRIVER?.trim() === 's3' ? 's3' : 'local',
    bucket,
    endpoint,
    encryption: fileEncryptionKey() ? 'AES-256-GCM' : 'none',
  }
}

export const MRD_MAX_FILE_BYTES = MAX_FILE_BYTES
