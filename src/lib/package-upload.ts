import 'server-only'

import { promises as fs } from 'node:fs'
import path from 'node:path'
import { uploadBuffer } from '@/lib/cloudinary'

/**
 * Health-package image uploads. The legacy admin packages endpoints stored a
 * multipart `packageImage` under `uploads/packages/` and kept the public
 * `/uploads/packages/<file>` path in the column. This module keeps that
 * exact contract from `public/uploads/packages/` so old and new images
 * resolve identically.
 */

/** 5 MB, matching the other booking-master image uploads. */
export const PACKAGE_IMAGE_MAX_BYTES = 5 * 1024 * 1024

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
}

export function getPackageUploadDir(): string {
  return path.join(process.cwd(), 'public', 'uploads', 'packages')
}

/** Validates + stores an uploaded image File. Returns the public path or throws. */
export async function savePackageImage(file: File): Promise<string> {
  const ext = MIME_EXTENSIONS[file.type.toLowerCase()]
  if (!ext) throw new Error('Only image files are allowed (jpeg, png, gif, webp)')
  if (file.size <= 0) throw new Error('Empty file')
  if (file.size > PACKAGE_IMAGE_MAX_BYTES) throw new Error('Image must be at most 5 MB')
  const buffer = Buffer.from(await file.arrayBuffer())
  try {
    const cloud = await uploadBuffer(buffer, 'package_images')
    if (cloud?.secure_url) return String(cloud.secure_url)
  } catch {
    // Fall through to local disk / data URL fallback
  }
  const filename = `package-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`
  try {
    const dir = getPackageUploadDir()
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(path.join(dir, filename), buffer)
    return `/uploads/packages/${filename}`
  } catch {
    return `data:${file.type.toLowerCase()};base64,${buffer.toString('base64')}`
  }
}

/** Best-effort removal of a previously stored image path. Never throws. */
export async function deletePackageImage(imagePath: string | null | undefined): Promise<void> {
  try {
    if (!imagePath || !imagePath.startsWith('/uploads/packages/')) return
    const name = path.basename(imagePath)
    if (!name || name.includes('..')) return
    await fs.unlink(path.join(getPackageUploadDir(), name))
  } catch {
    // Stale/missing files are not an error for the caller.
  }
}
