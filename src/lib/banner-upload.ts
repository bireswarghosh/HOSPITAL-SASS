import 'server-only'

/**
 * App banner image handling. Legacy (`routes/app-banner.router.js`) used
 * multer memory storage and kept the image as a base64 data URL in
 * `image_url` — no files on disk. This module keeps that exact contract:
 * `image/*` MIME, 5 MB ceiling, `data:<mime>;base64,…` output.
 */

/** 5 MB, matching the legacy multer limit. */
export const BANNER_MAX_BYTES = 5 * 1024 * 1024

/** Validates an uploaded banner File and returns its data URL, or throws. */
export async function bannerToDataUrl(file: File): Promise<string> {
  if (!file.type.toLowerCase().startsWith('image/')) {
    throw new Error('Only image files are allowed')
  }
  if (file.size <= 0) throw new Error('Empty file')
  if (file.size > BANNER_MAX_BYTES) throw new Error('Banner image must be at most 5 MB')
  const buffer = Buffer.from(await file.arrayBuffer())
  return `data:${file.type.toLowerCase()};base64,${buffer.toString('base64')}`
}
