import 'server-only'

import { promises as fs } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { getPublicProfileBySlug } from '@/lib/review-social'

/**
 * Builds a square home-screen icon for a hospital's public profile.
 *
 * Source is the uploaded card logo when present, otherwise the install's
 * own branding assets. The logo is letterboxed (`contain`) on the profile's
 * PWA background color so wide logos are never cropped.
 */
export async function buildProfileIcon(
  slug: string,
  size: 192 | 512,
): Promise<{ png: Buffer; background: string }> {
  const found = await getPublicProfileBySlug(slug)
  const background = found?.profile.pwaBgColor || '#F0FDFA'

  const candidates: string[] = []
  const logo = (found?.profile.logoUrl || '').split('?')[0]
  if (logo.startsWith('/uploads/review-social/')) {
    candidates.push(path.join(process.cwd(), 'public', ...logo.replace(/^\//, '').split('/')))
  }
  candidates.push(
    path.join(process.cwd(), 'public', 'assets', 'lords.png'),
    path.join(process.cwd(), 'public', 'assets', 'favicon.png'),
  )

  let src: Buffer | null = null
  for (const p of candidates) {
    try {
      src = await fs.readFile(p)
      break
    } catch {
      /* try next source */
    }
  }
  if (!src) throw new Error('No icon source available')

  const png = await sharp(src)
    .resize(size, size, { fit: 'contain', background })
    .png()
    .toBuffer()
  return { png, background }
}
