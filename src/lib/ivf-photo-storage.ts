import { promises as fs } from 'node:fs'
import path from 'node:path'

/**
 * Photo storage for the IVF Biodata Master.
 *
 * The legacy page collects a husband and a wife photo, but `ivfbiodata` had no
 * column for them, so both uploads were discarded. Migration 0006 added the two
 * TEXT columns; they hold the *filename* only, and the bytes live here, outside
 * `public/`, so they are never served as a static asset.
 *
 * There is no S3 client and no `sharp` in this project, so images are stored
 * as-is on the local filesystem. That is fine for a single-node deployment but
 * means the files are pinned to whichever machine ran the write - a multi-node
 * or serverless deploy needs this module swapped for object storage. The
 * filename-in-column contract would not change.
 */

/** 2 MB per photo. Large enough for a phone photo, small enough to bound the table. */
export const IVF_PHOTO_MAX_BYTES = 2 * 1024 * 1024

/**
 * Extension is derived from the declared MIME type, never from the uploaded
 * filename, so a crafted `name` cannot choose the extension we write.
 */
const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
}

const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
}

export type PhotoKind = 'husband' | 'wife'

/**
 * Private, non-public location. `private-uploads/` is git-ignored: these are
 * identity documents and must not end up in the repository.
 */
export function getPhotoDir(): string {
  return path.join(process.cwd(), 'private-uploads', 'ivf')
}

/** Strips anything that could escape the directory or confuse a filesystem. */
function safeSegment(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)
}

/**
 * True when `name` is a plain filename inside the photo dir. Used before every
 * read and delete so a stored value like `../../.env` cannot walk out.
 */
export function isSafePhotoName(name: string): boolean {
  if (!name || name.length > 120) return false
  if (name.includes('/') || name.includes('\\') || name.includes('\0')) return false
  if (name === '.' || name === '..') return false
  return /^[A-Za-z0-9._-]+$/.test(name)
}

export function contentTypeFor(name: string): string {
  return CONTENT_TYPES[path.extname(name).toLowerCase()] ?? 'application/octet-stream'
}

/**
 * Writes `file` and returns the stored filename, or null when the upload is
 * absent. Throws on a rejected type or an oversized file so the caller can
 * surface a real message instead of saving a broken row.
 */
export async function savePhoto(
  file: File | null | undefined,
  ivfId: string,
  kind: PhotoKind
): Promise<string | null> {
  if (!file || typeof file === 'string') return null
  if (file.size === 0) return null

  const mime = (file.type || '').toLowerCase()
  const ext = MIME_EXTENSIONS[mime]
  if (!ext) {
    throw new Error('Photo must be a JPEG, PNG, WebP or GIF image')
  }
  if (file.size > IVF_PHOTO_MAX_BYTES) {
    throw new Error(`Photo must be under ${Math.round(IVF_PHOTO_MAX_BYTES / (1024 * 1024))} MB`)
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const name = `${safeSegment(ivfId) || 'ivf'}-${kind}-${Date.now()}${ext}`

  await fs.mkdir(getPhotoDir(), { recursive: true })
  await fs.writeFile(path.join(getPhotoDir(), name), buffer)
  return name
}

export async function readPhoto(name: string): Promise<Buffer | null> {
  if (!isSafePhotoName(name)) return null
  try {
    return await fs.readFile(path.join(getPhotoDir(), name))
  } catch {
    return null
  }
}

/** Best-effort: a photo left on disk is untidy but must never fail the request. */
export async function deletePhoto(name: string | null | undefined): Promise<void> {
  if (!name || !isSafePhotoName(name)) return
  try {
    await fs.unlink(path.join(getPhotoDir(), name))
  } catch {
    /* already gone */
  }
}
