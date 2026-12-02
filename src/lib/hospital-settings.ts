import { promises as fs } from 'node:fs'
import path from 'node:path'

/**
 * Shared contract for the Hospital Settings screen and its two endpoints.
 *
 * The legacy backend kept the print header in a single `hospital_settings` row
 * and the branding files as fixed names under the frontend's `public/assets`.
 * Both halves of that contract are load-bearing here:
 *
 *  - the row has no `hospital_id`, so the values are global to the install and
 *    are read by print headers, PDFs and receipts, not just this screen;
 *  - the seven logo paths are hard-coded in the sidebar, the login screen and
 *    the print templates, so an upload must overwrite a file in place instead
 *    of being stored under a generated name. The database's `logoTimestamp`
 *    is what makes the browser refetch a replaced file.
 *
 * Uploads are written to the filesystem because this project has no S3 client
 * and no `sharp` (same trade-off as `ivf-photo-storage`), and `output` is not
 * `standalone`, so `next start` serves `public/` from disk and a file written
 * after the build is still reachable. That holds for a single node with a
 * writable filesystem; a multi-node or serverless deploy needs this module
 * swapped for object storage, and the fixed-path contract above would have to
 * be replaced by a URL column at the same time.
 */

/** 5 MB, matching the legacy multer `limits.fileSize`. */
export const LOGO_MAX_BYTES = 5 * 1024 * 1024

/**
 * Every column except `logoTimestamp` is `varchar(255)` in Postgres, so the
 * bound is the column width rather than an arbitrary cap. `address` has no
 * declared width, but it is printed on letterhead and stored in a TEXT column;
 * the same bound keeps a paste of a novel from reaching the print templates.
 */
const MAX_FIELD_LENGTH = 255

/** Accepted MIME types. `.ico` is a legacy extra, so it is kept. */
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/pjpeg',
  'image/png',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
])

export type LogoType =
  | 'lords'
  | 'nabh'
  | 'favicon'
  | 'logo-small'
  | 'logo-big'
  | 'logo-black'
  | 'logo-icon'

export type HospitalSettings = {
  id: number
  hospitalName: string
  address: string
  phone: string
  email: string
  website: string
  /** Millisecond epoch, as a number so the JSON stays printable. */
  logoTimestamp: number
  updatedAt: string | null
}

export type HospitalSettingsTextFields = Pick<
  HospitalSettings,
  'hospitalName' | 'address' | 'phone' | 'email' | 'website'
>

type LogoAsset = {
  type: LogoType
  label: string
  description: string
  /** Public URL, matching the legacy page exactly. */
  path: string
  /** Path under `public/`, relative and with forward slashes. */
  relativePath: string
}

/**
 * The legacy `logo-main` key was an alias for `lords`; it is accepted on upload
 * so a stale client still works, but the canonical key is `lords`.
 */
const LOGO_ASSETS: readonly LogoAsset[] = [
  {
    type: 'lords',
    label: 'Main Print Logo (lords.png)',
    description:
      'Printed at the top left of admission forms, patient records, receipts, and invoices.',
    path: '/assets/lords.png',
    relativePath: 'lords.png',
  },
  {
    type: 'nabh',
    label: 'Accreditation Logo (nabh.png)',
    description:
      'NABH / Quality accreditation logo printed on official reports and receipts.',
    path: '/assets/nabh.png',
    relativePath: 'nabh.png',
  },
  {
    type: 'favicon',
    label: 'Browser Tab Favicon (favicon.png)',
    description: 'The small browser tab favicon icon for the entire application.',
    path: '/assets/favicon.png',
    relativePath: 'favicon.png',
  },
  {
    type: 'logo-small',
    label: 'Sidebar Collapsed Logo (logo-small.png)',
    description: 'Smaller logo shown when the sidebar is collapsed.',
    path: '/assets/images/logo-small.png',
    relativePath: 'images/logo-small.png',
  },
  {
    type: 'logo-big',
    label: 'Sidebar Expanded Logo (logo-big.png)',
    description:
      'Main sidebar logo shown when the sidebar is expanded (light theme).',
    path: '/assets/images/logo-big.png',
    relativePath: 'images/logo-big.png',
  },
  {
    type: 'logo-black',
    label: 'Sidebar Dark Logo (logo-black.png)',
    description: 'Main sidebar logo variant used for dark theme dashboards.',
    path: '/assets/images/logo-black.png',
    relativePath: 'images/logo-black.png',
  },
  {
    type: 'logo-icon',
    label: 'Sidebar Icon Logo (logo-icon.png)',
    description: 'Clean icon-only version of the logo used in minimized menus.',
    path: '/assets/images/logo-icon.png',
    relativePath: 'images/logo-icon.png',
  },
]

/** The catalogue sent to the client so labels and paths cannot drift. */
export function listLogoAssets(): Array<Omit<LogoAsset, 'relativePath'>> {
  return LOGO_ASSETS.map(({ type, label, description, path: url }) => ({
    type,
    label,
    description,
    path: url,
  }))
}

export const LOGO_TYPE_KEYS: readonly LogoType[] = LOGO_ASSETS.map((a) => a.type)

/**
 * Resolves an uploaded `logoType` to its target file, or null when the key is
 * not one of the seven. Callers must treat null as a 400 - the legacy switch
 * statement also fell through to a 400 for unknown keys.
 */
function findAsset(type: string): LogoAsset | null {
  const wanted = type === 'logo-main' ? 'lords' : type
  return LOGO_ASSETS.find((a) => a.type === wanted) ?? null
}

/**
 * Absolute destination for a logo upload.
 *
 * `relativePath` comes from the hard-coded table above and never from the
 * request, so the target cannot be steered outside `public/assets`.
 */
export function resolveLogoTarget(type: string): { absolutePath: string; asset: LogoAsset } | null {
  const asset = findAsset(type)
  if (!asset) return null
  return {
    asset,
    absolutePath: path.join(process.cwd(), 'public', 'assets', ...asset.relativePath.split('/')),
  }
}

/** Thrown for a rejected upload or field value; the message is safe to show. */
export class HospitalSettingsError extends Error {}

function isUploadableFile(value: unknown): value is File {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as File).arrayBuffer === 'function' &&
    typeof (value as File).size === 'number'
  )
}

/**
 * Validates and writes a logo, then returns the new `logoTimestamp`.
 *
 * Only the declared MIME type is trusted, never the uploaded filename: the
 * legacy router regex-matched `path.extname(originalname)` and the mimetype
 * separately, so a file called `logo.png` with a script content type passed.
 * The target name is fixed by the table above regardless of what was uploaded,
 * which is what keeps the print templates working.
 */
export async function writeLogo(type: string, file: unknown): Promise<number> {
  const target = resolveLogoTarget(type)
  if (!target) {
    throw new HospitalSettingsError(
      `Invalid logo type. Allowed: ${LOGO_TYPE_KEYS.join(', ')}`
    )
  }

  if (!isUploadableFile(file)) {
    throw new HospitalSettingsError('No file uploaded')
  }
  if (file.size === 0) {
    throw new HospitalSettingsError('The selected file is empty')
  }

  const mime = (file.type || '').toLowerCase()
  if (!ALLOWED_MIME_TYPES.has(mime)) {
    throw new HospitalSettingsError('Only PNG, JPEG, GIF or ICO images are allowed')
  }
  if (file.size > LOGO_MAX_BYTES) {
    throw new HospitalSettingsError(
      `Image must be under ${Math.round(LOGO_MAX_BYTES / (1024 * 1024))} MB`
    )
  }

  const buffer = Buffer.from(await file.arrayBuffer())

  await fs.mkdir(path.dirname(target.absolutePath), { recursive: true })
  await fs.writeFile(target.absolutePath, buffer)

  return Date.now()
}

export type SettingsValidationResult =
  | { ok: true; data: HospitalSettingsTextFields }
  | { ok: false; message: string }

/**
 * Validates the print-header form.
 *
 * The legacy controller used `value || existing` for every field, which made a
 * field impossible to clear and silently ignored a blank submit. Here an
 * omitted field keeps its stored value, an explicit empty string is honoured,
 * and the four fields the legacy form marked `required` are enforced. Only
 * `website` is optional, so it is the one field that can be emptied.
 */
export function validateSettingsFields(
  body: unknown,
  current: HospitalSettingsTextFields
): SettingsValidationResult {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, message: 'Request body must be a JSON object' }
  }

  const input = body as Record<string, unknown>

  function read(field: keyof HospitalSettingsTextFields, required: boolean): string | null {
    const raw = input[field]
    // Absent or null means "leave as is"; only a string is an explicit value.
    if (raw === undefined || raw === null) return null
    if (typeof raw !== 'string') {
      throw new HospitalSettingsError(`${field} must be text`)
    }
    const trimmed = raw.trim()
    if (required && trimmed.length === 0) {
      throw new HospitalSettingsError(`${field} is required`)
    }
    if (trimmed.length > MAX_FIELD_LENGTH) {
      throw new HospitalSettingsError(
        `${field} must be ${MAX_FIELD_LENGTH} characters or fewer`
      )
    }
    return trimmed
  }

  const data: HospitalSettingsTextFields = { ...current }

  try {
    const hospitalName = read('hospitalName', true)
    if (hospitalName !== null) data.hospitalName = hospitalName

    const address = read('address', true)
    if (address !== null) data.address = address

    const phone = read('phone', true)
    if (phone !== null) data.phone = phone

    const email = read('email', true)
    if (email !== null) {
      // Deliberately loose: the legacy form used `type="email"` only, and this
      // address is printed on letterhead, not used for delivery.
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { ok: false, message: 'Enter a valid email address' }
      }
      data.email = email
    }

    // Optional, and trimmed so a stray space cannot survive in the letterhead.
    const website = read('website', false)
    if (website !== null) data.website = website
  } catch (error) {
    if (error instanceof HospitalSettingsError) {
      return { ok: false, message: error.message }
    }
    throw error
  }

  return { ok: true, data }
}

/**
 * Normalises a Prisma row for JSON.
 *
 * `logoTimestamp` is a BigInt and `JSON.stringify` throws on it, so it is
 * narrowed to a number. Millisecond epochs are below `Number.MAX_SAFE_INTEGER`,
 * and the value is only ever a cache-buster.
 */
export function toHospitalSettings(row: {
  id: number
  hospitalName: string
  address: string
  phone: string
  email: string
  website: string
  logoTimestamp: bigint
  updatedAt: Date | null
}): HospitalSettings {
  return {
    id: row.id,
    hospitalName: row.hospitalName,
    address: row.address,
    phone: row.phone,
    email: row.email,
    website: row.website,
    logoTimestamp: Number(row.logoTimestamp),
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  }
}

/** The single global row, lowest id first, exactly as the legacy `LIMIT 1`. */
export const FIRST_SETTINGS_ORDER = { id: 'asc' } as const
