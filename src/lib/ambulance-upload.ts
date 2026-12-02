import 'server-only'

import { promises as fs } from 'node:fs'
import path from 'node:path'

/**
 * Ambulance logo uploads. Legacy (`routes/.../ForAmbulance/ambulanceRoutes.js`)
 * accepted multipart `logo` files (jpeg/jpg/png/gif, 5 MB) into
 * `uploads/ambulance/` and stored the public path `/uploads/ambulance/<file>`
 * in the column. This module keeps that exact contract: same limits, same
 * URL shape, served from `public/uploads/ambulance/` so old and new logos
 * resolve identically.
 */

/** 5 MB, matching the legacy multer limit. */
export const AMBULANCE_LOGO_MAX_BYTES = 5 * 1024 * 1024

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/x-png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
}

export function getAmbulanceUploadDir(): string {
  return path.join(process.cwd(), 'public', 'uploads', 'ambulance')
}

/** Validates + stores an uploaded logo File. Returns the public path or throws. */
export async function saveAmbulanceLogo(file: File): Promise<string> {
  const ext = MIME_EXTENSIONS[file.type.toLowerCase()]
  if (!ext) throw new Error('Only image files are allowed (jpeg, png, gif, webp)')
  if (file.size <= 0) throw new Error('Empty file')
  if (file.size > AMBULANCE_LOGO_MAX_BYTES) throw new Error('Logo must be at most 5 MB')
  const filename = `ambulance-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`
  const dir = getAmbulanceUploadDir()
  await fs.mkdir(dir, { recursive: true })
  const buffer = Buffer.from(await file.arrayBuffer())
  await fs.writeFile(path.join(dir, filename), buffer)
  return `/uploads/ambulance/${filename}`
}

/** Best-effort removal of a previously stored logo path. Never throws. */
export async function deleteAmbulanceLogo(logoPath: string | null | undefined): Promise<void> {
  try {
    if (!logoPath || !logoPath.startsWith('/uploads/ambulance/')) return
    const name = path.basename(logoPath)
    if (!name || name.includes('..')) return
    await fs.unlink(path.join(getAmbulanceUploadDir(), name))
  } catch {
    // Stale/missing files are not an error for the caller.
  }
}
