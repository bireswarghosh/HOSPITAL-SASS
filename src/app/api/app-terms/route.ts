import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

/** Mirrors the Vite screen: every field is required once tags are stripped. */
function stripTags(html: unknown): string {
  return String(html ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim()
}

/**
 * `GET /api/app-terms` — the single app-content row (terms, privacy, about).
 * (Legacy: `GET /app-terms` → `{ success, data }`.)
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const row = await prisma.appointment_booking_app_terms_conditions.findFirst({
      orderBy: { id: 'asc' },
    })
    return NextResponse.json({
      success: true,
      data: row
        ? {
            terms_content: row.terms_content ?? '',
            privacy_policy: row.privacy_policy ?? '',
            about_us: row.about_us ?? '',
          }
        : null,
    })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/app-terms',
      status: 500,
      message: e instanceof Error ? e.message : 'App terms read failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to load settings' }, { status: 500 })
  }
}

/**
 * `PUT /api/app-terms` — upserts the single app-content row. All three
 * fields are required (checked after stripping tags, like the legacy
 * screen). Content is stored as the editor's HTML, unchanged.
 */
export async function PUT(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const fields = {
      terms_content: typeof body?.terms_content === 'string' ? body.terms_content : '',
      privacy_policy: typeof body?.privacy_policy === 'string' ? body.privacy_policy : '',
      about_us: typeof body?.about_us === 'string' ? body.about_us : '',
    }
    const labels: Record<keyof typeof fields, string> = {
      terms_content: 'Terms & Conditions',
      privacy_policy: 'Privacy Policy',
      about_us: 'About Us',
    }
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
      if (!stripTags(fields[key])) {
        return NextResponse.json(
          { success: false, message: `${labels[key]} is required` },
          { status: 400 }
        )
      }
      if (fields[key].length > 200000) {
        return NextResponse.json(
          { success: false, message: `${labels[key]} is too long` },
          { status: 400 }
        )
      }
    }

    const existing = await prisma.appointment_booking_app_terms_conditions.findFirst({
      orderBy: { id: 'asc' },
      select: { id: true },
    })
    const row = existing
      ? await prisma.appointment_booking_app_terms_conditions.update({
          where: { id: existing.id },
          data: fields,
        })
      : await prisma.appointment_booking_app_terms_conditions.create({ data: fields })
    return NextResponse.json({ success: true, message: 'Terms updated successfully', data: { id: row.id } })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'App terms update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update settings' }, { status: 500 })
  }
}
