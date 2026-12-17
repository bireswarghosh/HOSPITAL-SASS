import 'server-only'
import { v2 as cloudinary } from 'cloudinary'
import { prisma } from '@/lib/prisma'

type CloudinaryRow = {
  cloud_name: string | null
  api_key: string | null
  api_secret: string | null
}

/**
 * Resolve Cloudinary credentials:
 * 1. Per-hospital row in `appointment_booking_app_cloudinary_settings` (when set in `/cloudinary-settings`)
 * 2. Platform environment variables (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`)
 * 3. Legacy personal Cloudinary fallback (`n0iwrjiu`)
 */
async function resolveCloudinaryConfig(hospitalId?: number | null) {
  try {
    const rows = await prisma.$queryRawUnsafe<CloudinaryRow[]>(
      hospitalId
        ? `SELECT cloud_name, api_key, api_secret
             FROM appointment_booking_app_cloudinary_settings
            WHERE hospital_id = $1 OR hospital_id IS NULL
            ORDER BY (hospital_id IS NULL) ASC, id DESC
            LIMIT 1`
        : `SELECT cloud_name, api_key, api_secret
             FROM appointment_booking_app_cloudinary_settings
            ORDER BY id DESC
            LIMIT 1`,
      ...(hospitalId ? [hospitalId] : [])
    )
    const row = rows[0]
    if (row?.cloud_name && row?.api_key && row?.api_secret) {
      return {
        cloud_name: row.cloud_name.trim(),
        api_key: row.api_key.trim(),
        api_secret: row.api_secret.trim(),
      }
    }
  } catch {
    // Fall through to env / personal fallback
  }

  return {
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'n0iwrjiu',
    api_key: process.env.CLOUDINARY_API_KEY || '975315868546977',
    api_secret: process.env.CLOUDINARY_API_SECRET || 'x4b4ISvGJnuTabA4IdUlSf1X-NI',
  }
}

export const uploadBuffer = async (
  buffer: Buffer,
  folder = 'hospital_uploads',
  publicId?: string,
  hospitalId?: number | null,
  transformation?: Array<Record<string, unknown>>
) => {
  const cfg = await resolveCloudinaryConfig(hospitalId)
  if (!cfg.cloud_name || !cfg.api_key || !cfg.api_secret) return null
  cloudinary.config({ ...cfg, secure: true })

  return new Promise<any>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        public_id: publicId,
        resource_type: 'auto',
        overwrite: Boolean(publicId),
        ...(transformation ? { transformation } : {}),
      },
      (err, result) => {
        if (err) return reject(err)
        resolve(result)
      },
    )
    stream.end(buffer)
  })
}

export const deleteCloudinaryImageByUrl = async (
  url: string | null | undefined,
  hospitalId?: number | null
) => {
  if (!url || !url.includes('cloudinary.com')) return false
  try {
    const cfg = await resolveCloudinaryConfig(hospitalId)
    if (!cfg.cloud_name || !cfg.api_key || !cfg.api_secret) return false
    cloudinary.config({ ...cfg, secure: true })
    const match = url.match(/\/upload\/(?:v\d+\/)?(.+?)\.[a-z0-9]+$/i)
    if (!match?.[1]) return false
    await cloudinary.uploader.destroy(match[1], { resource_type: 'image' })
    return true
  } catch {
    return false
  }
}

export default { uploadBuffer, deleteCloudinaryImageByUrl }
