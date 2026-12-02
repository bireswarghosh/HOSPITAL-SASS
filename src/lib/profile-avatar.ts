import { promises as fs } from 'node:fs'
import path from 'node:path'

/**
 * Avatar storage for the hospital admin /profile screen.
 *
 * `authentication` had no photo column (migration 0015 added `avatar_path`
 * holding the *filename* only); the bytes live here, outside `public/`, so
 * an avatar is never served as a static asset and never ends up in the repo.
 * Same contract as the IVF photos in `ivf-photo-storage.ts`.
 *
 * No `sharp` in this project, so images are stored as-is on the local
 * filesystem. Fine for a single-node deploy; a multi-node or serverless
 * deploy needs this module swapped for object storage.
 */

/** 2 MB per avatar - large enough for a phone photo, small enough to bound disk. */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024

/**
 * Extension is derived from the declared MIME type, never from the uploaded
 * filename, so a crafted `name` cannot choose the extension we write.
 */
const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
}

const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
}

/**
 * Private, non-public location. `private-uploads/` is git-ignored: these are
 * user identity photos and must not end up in the repository.
 */
export function getAvatarDir(): string {
  return path.join(process.cwd(), 'private-uploads', 'avatars')
}

/**
 * True when `name` is a plain filename inside the avatar dir. Used before
 * every read and delete so a stored value like `../../.env` cannot walk out.
 */
export function isSafeAvatarName(name: string): boolean {
  if (!name || name.length > 120) return false
  if (name.includes('/') || name.includes('\\') || name.includes('\0')) return false
  if (name === '.' || name === '..') return false
  return /^[A-Za-z0-9._-]+$/.test(name)
}

export function avatarContentTypeFor(name: string): string {
  return CONTENT_TYPES[path.extname(name).toLowerCase()] ?? 'application/octet-stream'
}

/**
 * Writes `file` for `userId` and returns the stored filename, or null when
 * the upload is absent. Throws on a rejected type or an oversized file so the
 * caller can surface a real message instead of saving a broken row.
 *
 * The filename is derived server-side from the user id, never from the
 * upload, so one user can only ever own (and overwrite) their own avatar.
 */
export async function saveAvatar(
  file: File | null | undefined,
  userId: number
): Promise<string | null> {
  if (!file || typeof file === 'string') return null
  if (file.size === 0) return null

  const mime = (file.type || '').toLowerCase()
  const ext = MIME_EXTENSIONS[mime]
  if (!ext) {
    throw new Error('Profile picture must be a JPEG, PNG or WebP image')
  }
  if (file.size > AVATAR_MAX_BYTES) {
    throw new Error(`Profile picture must be under ${Math.round(AVATAR_MAX_BYTES / (1024 * 1024))} MB`)
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const name = `user-${userId}-${Date.now()}${ext}`

  await fs.mkdir(getAvatarDir(), { recursive: true })
  await fs.writeFile(path.join(getAvatarDir(), name), buffer)
  return name
}

export async function readAvatar(name: string): Promise<Buffer | null> {
  if (!isSafeAvatarName(name)) return null
  try {
    return await fs.readFile(path.join(getAvatarDir(), name))
  } catch {
    return null
  }
}

/** Best-effort: a file left on disk is untidy but must never fail the request. */
export async function deleteAvatar(name: string | null | undefined): Promise<void> {
  if (!name || !isSafeAvatarName(name)) return
  try {
    await fs.unlink(path.join(getAvatarDir(), name))
  } catch {
    /* already gone */
  }
}
