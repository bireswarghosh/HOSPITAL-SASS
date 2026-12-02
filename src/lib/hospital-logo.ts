import 'server-only'

import { prisma } from '@/lib/prisma'

/**
 * Public logo URL for a Booking App hospital response.
 *
 * The tenant's own `hospital.hospital_logo` wins when it is set. Otherwise the
 * branded print logo applies: uploads overwrite the fixed file
 * `public/assets/lords.png` and stamp `hospital_settings.logoTimestamp`, so the
 * returned path carries that timestamp to defeat client caching.
 *
 * The URL is **relative** to the API origin (`/assets/lords.png?t=…`); the app
 * prefixes it with the base URL it already calls. Returning a relative path
 * avoids guessing the public host behind a proxy or custom domain.
 */
export async function hospitalLogoUrl(
  hospital: { hospital_id: number; hospital_logo?: string | null }
): Promise<string | null> {
  if (hospital.hospital_logo) return hospital.hospital_logo
  const settings = await prisma.hospital_settings
    .findFirst({
      where: { hospital_id: hospital.hospital_id },
      select: { logoTimestamp: true },
    })
    .catch(() => null)
  const ts = settings?.logoTimestamp ? String(settings.logoTimestamp) : String(Date.now())
  return `/assets/lords.png?t=${ts}`
}
