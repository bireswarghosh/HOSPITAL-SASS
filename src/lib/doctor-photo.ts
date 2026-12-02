import 'server-only'

import { promises as fsp } from 'node:fs'
import nodePath from 'node:path'
import { prisma } from '@/lib/prisma'
import { readLegacyMysql } from '@/lib/legacy-mysql'

/**
 * Photo helpers shared by the doctor routes.
 *
 * Legacy stored doctor photos as a `MEDIUMBLOB` written by multer, which was
 * configured with `limits: { fileSize: 1 * 1024 * 1024 }` and a
 * `jpg|jpeg|png|gif` extension filter (`routes/OPD/doctormaster.router.js`).
 * Those two rules — 1 MB ceiling, images only — are the contract this module
 * keeps, so a photo that legacy accepted is still accepted here and one it
 * rejected is still rejected.
 *
 * The routes are JSON rather than multipart (see `POST /api/doctors`), so the
 * client sends `photoBase64`: either a full data URL or bare base64.
 */
export const PHOTO_MAX_BYTES = 1024 * 1024

const BASE64_RE = /^[A-Za-z0-9+/\r\n]+={0,2}$/

/**
 * Returns the decoded `Buffer`, `null` when no photo was supplied, or the
 * string `'invalid'` when the payload is not a usable in-size image.
 */
export function parseDoctorPhoto(value: unknown): Buffer | null | 'invalid' {
  if (value === null || value === undefined || value === '') return null

  const raw = String(value)
  const dataUrl = /^data:([a-z0-9.+/-]+);base64,(.*)$/i.exec(raw)
  const base64 = dataUrl ? dataUrl[2] : raw

  // A data URL that declares a non-image type is rejected outright. A bare
  // payload carries no type, so it is only checked for being decodable.
  if (dataUrl && !/^image\//i.test(dataUrl[1])) return 'invalid'
  if (!BASE64_RE.test(base64)) return 'invalid'

  const buffer = Buffer.from(base64, 'base64')
  if (buffer.length === 0) return 'invalid'
  if (buffer.length > PHOTO_MAX_BYTES) return 'invalid'

  return buffer
}

/** `true` when the bytes start with a known image magic number. */
export function looksLikeImage(buffer: Buffer): boolean {
  if (buffer.length < 4) return false
  // JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return true
  // PNG
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return true
  // GIF
  if (buffer.slice(0, 3).toString('latin1') === 'GIF') return true
  // WEBP (RIFF....WEBP)
  if (buffer.slice(0, 4).toString('latin1') === 'RIFF' && buffer.slice(8, 12).toString('latin1') === 'WEBP') {
    return true
  }
  return false
}

/**
 * Resolves a doctor photo for the two photo endpoints (staff screen and patient
 * app), best source first:
 *
 *  1. `telemedicine_doctors.photo_url` pointing at a file under `public/` —
 *     the `public/uploads/doctors/...` images.
 *  2. `photo_url` that is an absolute http(s) URL — the caller redirects.
 *  3. The legacy MySQL BLOB (rows synced before the uploads folder existed).
 */
export type DoctorPhoto =
  | { kind: 'bytes'; body: Uint8Array; contentType: string }
  | { kind: 'redirect'; url: string }
  | null

const PHOTO_MIME: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
}

export async function resolveDoctorPhoto(id: number): Promise<DoctorPhoto> {
  try {
    const rows = await prisma.$queryRaw<Array<{ photo_url: string | null }>>`
      SELECT photo_url FROM telemedicine_doctors WHERE id = ${id} LIMIT 1
    `
    const url = (rows[0]?.photo_url ?? '').trim()
    if (url) {
      if (/^https?:\/\//i.test(url)) return { kind: 'redirect', url }
      if (url.startsWith('/')) {
        const publicRoot = nodePath.join(process.cwd(), 'public')
        const full = nodePath.join(publicRoot, decodeURIComponent(url.replace(/^\/+/, '')))
        if (full.startsWith(publicRoot)) {
          try {
            const body = await fsp.readFile(full)
            return {
              kind: 'bytes',
              body: new Uint8Array(body),
              contentType: PHOTO_MIME[nodePath.extname(full).toLowerCase()] ?? 'application/octet-stream',
            }
          } catch {
            // Deleted file — fall through to the BLOB.
          }
        }
      }
    }
  } catch {
    // Databases without the column fall through.
  }

  try {
    const rows = await readLegacyMysql<{ photo: Buffer | null }>(
      'SELECT photo FROM telemedicine_doctors WHERE id = ? LIMIT 1',
      [id]
    )
    const photo = rows[0]?.photo
    if (!photo || photo.length === 0) return null
    const bytes = Buffer.isBuffer(photo) ? photo : Buffer.from(photo)
    return { kind: 'bytes', body: new Uint8Array(bytes), contentType: 'image/jpeg' }
  } catch {
    return null
  }
}
