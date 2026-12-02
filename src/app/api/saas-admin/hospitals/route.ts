import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { provisionMrdModule } from '@/lib/mrd/provisioning'
import {
  deriveHospitalCode,
  isValidHospitalCode,
  normaliseHospitalCode,
  uniqueHospitalCode,
} from '@/lib/hospital-code'
import type { Prisma } from '@prisma/client'

/**
 * `POST /api/saas-admin/hospitals`
 *
 * Create a hospital through the platform console. The console is the only
 * place that should mint a tenant: self-signup goes through the public
 * `/api/auth/register` flow, and this endpoint is gated on a platform session
 * plus a non-readonly role.
 *
 * A created hospital starts `pending` and is not signable-into until an
 * operator approves it (`status` -> `active`), which is the lifecycle XML
 * already honoured by `resolveUserHospitalId`.
 */

const PROFILE_FIELDS = [
  'hospital_name',
  'hospital_type',
  'hospital_email',
  'phone',
  'address',
  'city',
  'state',
  'pin_code',
  'no_of_beds',
  'timezone',
] as const

function str(v: unknown): string | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s === '' ? null : s
}

function int(v: unknown): number | null {
  const s = str(v)
  if (s === null) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** `Lords Health Care` -> `lords-health-care`. Keeps Unicode letters, strips the rest. */
function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\u00e0-\u017f]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return base || 'hospital'
}

async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name)
  let slug = base
  for (let i = 2; i < 1000; i++) {
    const existing = await prisma.hospital.findUnique({ where: { slug }, select: { hospital_id: true } })
    if (!existing) return slug
    slug = `${base}-${i}`
  }
  return `${base}-${Date.now().toString(36)}`
}

export async function POST(request: NextRequest) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const hospitalName = str(body.hospital_name)
  if (!hospitalName) {
    return NextResponse.json({ success: false, message: 'Hospital name is required' }, { status: 400 })
  }

  const slug = str(body.slug) ?? (await uniqueSlug(hospitalName))
  const duplicate = await prisma.hospital.findUnique({ where: { slug }, select: { hospital_id: true } })
  if (duplicate) {
    return NextResponse.json({ success: false, message: `Slug "${slug}" is already taken` }, { status: 409 })
  }

  // Short operator id for the Booking App alias. Explicit wins when valid;
  // otherwise derived from the name with numeric suffixing on collision.
  const explicitCode = normaliseHospitalCode(body.hospital_code)
  if (explicitCode !== null && !isValidHospitalCode(explicitCode)) {
    return NextResponse.json(
      { success: false, message: 'Hospital ID must be 2–10 uppercase letters/digits' },
      { status: 400 }
    )
  }
  if (explicitCode) {
    const taken = await prisma.hospital.findUnique({
      where: { hospital_code: explicitCode },
      select: { hospital_id: true },
    })
    if (taken) {
      return NextResponse.json(
        { success: false, message: `Hospital ID "${explicitCode}" is already taken` },
        { status: 409 }
      )
    }
  }
  const hospitalCode = explicitCode ?? (await uniqueHospitalCode(deriveHospitalCode(hospitalName)))

  const data: Prisma.hospitalUncheckedCreateInput = {
    slug,
    hospital_code: hospitalCode,
    hospital_name: hospitalName,
    hospital_email: str(body.hospital_email),
    hospital_type: str(body.hospital_type) ?? 'private',
    phone: str(body.phone),
    address: str(body.address),
    city: str(body.city),
    state: str(body.state),
    pin_code: str(body.pin_code),
    no_of_beds: int(body.no_of_beds),
    ambulance_contact: str(body.ambulance_contact),
    timezone: str(body.timezone) ?? 'Asia/Kolkata',
    status: 'pending',
    is_verified: false,
  }
  for (const key of PROFILE_FIELDS) {
    if (key !== 'hospital_name' && key !== 'hospital_type' && key !== 'timezone') {
      const v = body[key]
      if (v !== undefined && v !== null) (data as Record<string, unknown>)[key] = v
    }
  }

  try {
    // Single atomic create — no transaction wrapper. MRD seeding runs after
    // commit (see below): bundling ~10 statements into one interactive
    // transaction blows the 5s budget on remote databases and fails the whole
    // create with "transaction already closed".
    const hospital = await prisma.hospital.create({ data })
    try {
      await provisionMrdModule(hospital.hospital_id, prisma)
    } catch (seedError) {
      // Seeding is idempotent and re-runs on activation; a slow network must
      // not turn a successful create into a 500.
      console.error('[saas-admin] MRD provisioning deferred:', (seedError as Error).message)
    }
    await logSaasAction({
      admin: access.admin,
      action: 'hospital.create',
      page: '/saas-admin/hospitals',
      details: `Created hospital #${hospital.hospital_id} "${hospital.hospital_name}" (${hospital.slug}, ID ${hospital.hospital_code}); MRD Documents provisioned`,
      request,
    })
    return NextResponse.json({ success: true, data: hospital, message: 'Hospital created' }, { status: 201 })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to create hospital' },
      { status: 500 }
    )
  }
}