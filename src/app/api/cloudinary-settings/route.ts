import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type CloudinaryRow = {
  id: number
  cloud_name: string
  api_key: string
  api_secret: string
  upload_preset: string | null
  created_at: Date | null
  updated_at: Date | null
}

export const runtime = 'nodejs'

async function testCloudinaryCredentials(params: {
  cloud_name: string
  api_key: string
  api_secret: string
}): Promise<{ success: true } | { success: false; message: string }> {
  try {
    const auth = Buffer.from(`${params.api_key}:${params.api_secret}`).toString('base64')
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(params.cloud_name)}/resources/image?max_results=1`,
      {
        headers: { Authorization: `Basic ${auth}` },
        cache: 'no-store',
      }
    )
    if (!res.ok) {
      let detail = ''
      try {
        const body = (await res.json()) as { error?: { message?: string } }
        detail = body?.error?.message ?? ''
      } catch {
        /* ignore */
      }
      return {
        success: false,
        message: detail || `Cloudinary rejected the credentials (HTTP ${res.status})`,
      }
    }
    return { success: true }
  } catch (e) {
    return {
      success: false,
      message: e instanceof Error ? e.message : 'Could not reach Cloudinary',
    }
  }
}

/**
 * `GET /api/cloudinary-settings` — the single booking-app Cloudinary row.
 * (Legacy table: `appointment_booking_app_cloudinary_settings`.)
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const rows = await prisma.$queryRaw<CloudinaryRow[]>`
      SELECT * FROM appointment_booking_app_cloudinary_settings ORDER BY id ASC LIMIT 1
    `
    const row = rows[0]
    if (row) {
      return NextResponse.json({
        success: true,
        data: {
          id: row.id,
          cloud_name: row.cloud_name ?? '',
          api_key: row.api_key ?? '',
          api_secret: row.api_secret ?? '',
          upload_preset: row.upload_preset ?? '',
          updated_at: row.updated_at,
        },
        source: 'database',
      })
    }
    return NextResponse.json({
      success: true,
      data: {
        id: null,
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME ?? '',
        api_key: process.env.CLOUDINARY_API_KEY ?? '',
        api_secret: process.env.CLOUDINARY_API_SECRET ?? '',
        upload_preset: '',
        updated_at: null,
      },
      source: 'environment',
    })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/cloudinary-settings',
      status: 500,
      message: e instanceof Error ? e.message : 'Cloudinary settings read failed',
    })
    return NextResponse.json(
      { success: false, message: 'Failed to load Cloudinary settings' },
      { status: 500 }
    )
  }
}

/**
 * `PUT /api/cloudinary-settings` — validates the credentials against
 * Cloudinary, then upserts the single settings row.
 */
export async function PUT(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const cloud_name = typeof body?.cloud_name === 'string' ? body.cloud_name.trim() : ''
    const api_key = typeof body?.api_key === 'string' ? body.api_key.trim() : ''
    const api_secret = typeof body?.api_secret === 'string' ? body.api_secret.trim() : ''
    const upload_preset =
      typeof body?.upload_preset === 'string' ? body.upload_preset.trim() : ''

    if (!cloud_name || !api_key || !api_secret) {
      return NextResponse.json(
        { success: false, message: 'Cloud Name, API Key, and API Secret are all required' },
        { status: 400 }
      )
    }
    if (cloud_name.length > 255 || api_key.length > 255 || api_secret.length > 255) {
      return NextResponse.json({ success: false, message: 'One of the fields is too long' }, { status: 400 })
    }

    const test = await testCloudinaryCredentials({ cloud_name, api_key, api_secret })
    if (!test.success) {
      return NextResponse.json(
        { success: false, message: `Failed to authenticate with Cloudinary: ${test.message}` },
        { status: 400 }
      )
    }

    const existing = await prisma.$queryRaw<{ id: number }[]>`
      SELECT id FROM appointment_booking_app_cloudinary_settings ORDER BY id ASC LIMIT 1
    `
    if (existing[0]) {
      await prisma.$executeRaw`
        UPDATE appointment_booking_app_cloudinary_settings
        SET cloud_name = ${cloud_name},
            api_key = ${api_key},
            api_secret = ${api_secret},
            upload_preset = ${upload_preset || null},
            updated_at = NOW()
        WHERE id = ${existing[0].id}
      `
    } else {
      await prisma.$executeRaw`
        INSERT INTO appointment_booking_app_cloudinary_settings
          (cloud_name, api_key, api_secret, upload_preset, created_at, updated_at)
        VALUES
          (${cloud_name}, ${api_key}, ${api_secret}, ${upload_preset || null}, NOW(), NOW())
      `
    }

    return NextResponse.json({
      success: true,
      message: 'Cloudinary settings saved and verified successfully!',
    })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Cloudinary settings update failed',
    })
    return NextResponse.json(
      { success: false, message: 'Failed to save Cloudinary settings' },
      { status: 500 }
    )
  }
}
