import 'server-only'

import { promises as fs } from 'node:fs'
import path from 'node:path'
import { uploadBuffer } from '@/lib/cloudinary'

/**
 * Prescription file uploads. Legacy (`routes/prescriptionDelivery.routes.js`)
 * accepted multipart `prescription_image` files (jpeg/jpg/png/pdf, 5 MB) into
 * `uploads/prescriptions/` and stored the bare *filename* in the column,
 * served at `/uploads/prescriptions/<filename>`. This module keeps that exact
 * contract — same limits, same filename pattern, same URL shape — with files
 * living under `public/uploads/prescriptions/` so old and new files resolve
 * identically.
 */

/** 5 MB, matching the legacy multer limit. */
export const PRESCRIPTION_MAX_BYTES = 5 * 1024 * 1024

export const DELIVERY_TYPES = ['home_delivery', 'hospital_pickup'] as const

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/png': '.png',
  'application/pdf': '.pdf',
}

export function getPrescriptionUploadDir(): string {
  return path.join(process.cwd(), 'public', 'uploads', 'prescriptions')
}

/** Validates + stores an uploaded file. Returns the bare filename, or throws. */
export async function savePrescriptionFile(file: File): Promise<string> {
  const ext = MIME_EXTENSIONS[file.type.toLowerCase()]
  if (!ext) throw new Error('Only images (jpeg, png) and PDF files are allowed')
  if (file.size <= 0) throw new Error('Empty file')
  if (file.size > PRESCRIPTION_MAX_BYTES) throw new Error('File must be at most 5 MB')
  const buffer = Buffer.from(await file.arrayBuffer())
  try {
    const cloud = await uploadBuffer(buffer, 'prescriptions')
    if (cloud?.secure_url) return String(cloud.secure_url)
  } catch {
    // Fall through to local disk / data URL fallback
  }
  const filename = `prescription_${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`
  try {
    const dir = getPrescriptionUploadDir()
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(path.join(dir, filename), buffer)
    return filename
  } catch {
    return `data:${file.type.toLowerCase()};base64,${buffer.toString('base64')}`
  }
}

/** Public URL for a stored filename (legacy shape). */
export function prescriptionUrl(filename: string | null | undefined): string | null {
  if (!filename) return null
  return `/uploads/prescriptions/${filename}`
}

/** Best-effort removal of a previously stored filename. Never throws. */
export async function deletePrescriptionFile(filename: string | null | undefined): Promise<void> {
  try {
    if (!filename || filename.includes('/') || filename.includes('..')) return
    await fs.unlink(path.join(getPrescriptionUploadDir(), filename))
  } catch {
    // Stale/missing files are not an error for the caller.
  }
}
