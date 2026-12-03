import 'server-only'

import { promises as fs } from 'node:fs'
import path from 'node:path'
import { uploadBuffer } from '@/lib/cloudinary'

/**
 * Nursing category logo uploads. Same contract as the ambulance logos
 * (`lib/ambulance-upload.ts`): the legacy nursing endpoints accepted a
 * multipart `logo` image and stored a public `/uploads/...` path in the
 * column, so new uploads live in `public/uploads/nursing/` and resolve the
 * same way for old and new rows.
 */

/** 5 MB, matching the other booking-master logo uploads. */
export const NURSING_LOGO_MAX_BYTES = 5 * 1024 * 1024

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
}

export function getNursingUploadDir(): string {
  return path.join(process.cwd(), 'public', 'uploads', 'nursing')
}

/** Validates + stores an uploaded logo File. Returns the public path or throws. */
export async function saveNursingLogo(file: File): Promise<string> {
  const ext = MIME_EXTENSIONS[file.type.toLowerCase()]
  if (!ext) throw new Error('Only image files are allowed (jpeg, png, gif, webp)')
  if (file.size <= 0) throw new Error('Empty file')
  if (file.size > NURSING_LOGO_MAX_BYTES) throw new Error('Logo must be at most 5 MB')
  const buffer = Buffer.from(await file.arrayBuffer())
  try {
    const cloud = await uploadBuffer(buffer, 'nursing_logos')
    if (cloud?.secure_url) return String(cloud.secure_url)
  } catch {
    // Fall through to local disk / data URL fallback
  }
  const filename = `nursing-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`
  try {
    const dir = getNursingUploadDir()
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(path.join(dir, filename), buffer)
    return `/uploads/nursing/${filename}`
  } catch {
    return `data:${file.type.toLowerCase()};base64,${buffer.toString('base64')}`
  }
}

/** Best-effort removal of a previously stored logo path. Never throws. */
export async function deleteNursingLogo(logoPath: string | null | undefined): Promise<void> {
  try {
    if (!logoPath || !logoPath.startsWith('/uploads/nursing/')) return
    const name = path.basename(logoPath)
    if (!name || name.includes('..')) return
    await fs.unlink(path.join(getNursingUploadDir(), name))
  } catch {
    // Stale/missing files are not an error for the caller.
  }
}
