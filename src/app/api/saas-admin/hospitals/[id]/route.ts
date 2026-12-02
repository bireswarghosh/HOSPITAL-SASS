import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { clearTenantCache } from '@/lib/tenant'
import { isValidHospitalCode, normaliseHospitalCode } from '@/lib/hospital-code'

/**
 * `PUT /api/saas-admin/hospitals/[id]`
 *
 * Update a hospital's profile fields from the console. Only the editable
 * contact/location fields are writable here, plus `hospital_code` (unique
 * Booking App alias, 2–10 uppercase alphanumerics, 409 on collision) and the
 * `is_demo` flag (marking one hospital unmarks the rest). `slug`, `status`,
 * `is_verified` and the lifecycle transitions each have their own guarded
 * path so a profile edit cannot accidentally approve, suspend or rename a
 * tenant.
 */

type Ctx = { params: Promise<{ id: string }> }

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

const FIELDS = [
  'hospital_name',
  'hospital_email',
  'hospital_type',
  'phone',
  'address',
  'city',
  'state',
  'pin_code',
  'no_of_beds',
  'emergency_available',
  'ambulance_contact',
  'timezone',
] as const

export async function PUT(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const hospitalId = Number(id)
  if (!Number.isInteger(hospitalId)) {
    return NextResponse.json({ success: false, message: 'Invalid hospital id' }, { status: 400 })
  }

  const existing = await prisma.hospital.findUnique({ where: { hospital_id: hospitalId }, select: { hospital_id: true, hospital_name: true } })
  if (!existing) return NextResponse.json({ success: false, message: 'Hospital not found' }, { status: 404 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const data: Record<string, unknown> = {}
  for (const key of FIELDS) {
    if (!(key in body)) continue
    const v = body[key]
    if (key === 'no_of_beds') {
      data[key] = int(v)
    } else if (key === 'emergency_available') {
      data[key] = Boolean(v)
    } else {
      data[key] = str(v)
    }
  }
  if ('is_demo' in body) {
    // Only one demo hospital at a time: marking this one unmarks the rest.
    const demo = body.is_demo === true
    if (demo) {
      await prisma.hospital.updateMany({ where: { is_demo: true }, data: { is_demo: false } })
    }
    data.is_demo = demo
  }
  if ('hospital_code' in body) {
    const code = normaliseHospitalCode(body.hospital_code)
    if (code !== null && !isValidHospitalCode(code)) {
      return NextResponse.json(
        { success: false, message: 'Hospital ID must be 2–10 uppercase letters/digits' },
        { status: 400 }
      )
    }
    if (code) {
      const taken = await prisma.hospital.findUnique({
        where: { hospital_code: code },
        select: { hospital_id: true },
      })
      if (taken && taken.hospital_id !== hospitalId) {
        return NextResponse.json(
          { success: false, message: `Hospital ID "${code}" is already taken` },
          { status: 409 }
        )
      }
    }
    // Explicit null/empty clears the code; a value sets it.
    data.hospital_code = code
  }
  if (data.hospital_name === '' && str(body.hospital_name) === null) {
    return NextResponse.json({ success: false, message: 'Hospital name cannot be empty' }, { status: 400 })
  }

  try {
    const hospital = await prisma.hospital.update({
      where: { hospital_id: hospitalId },
      data: data as { hospital_name?: string },
    })
    // The shell header reads the tenant (with its code) from a cache — drop
    // it so a rename/code edit shows immediately.
    clearTenantCache(hospitalId)
    await logSaasAction({
      admin: access.admin,
      action: 'hospital.update',
      page: `/saas-admin/hospitals/${hospitalId}`,
      details: `Updated hospital #${hospitalId} (${Object.keys(data).join(', ')})`,
      request,
    })
    return NextResponse.json({ success: true, data: hospital, message: 'Hospital updated' })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? `Profile update failed: ${e.message}` : 'Update failed' },
      { status: 500 }
    )
  }
}