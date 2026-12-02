import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

export const runtime = 'nodejs'

/** `POST /api/cloudinary-settings/test` — verifies credentials without saving. */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const cloud_name = typeof body?.cloud_name === 'string' ? body.cloud_name.trim() : ''
    const api_key = typeof body?.api_key === 'string' ? body.api_key.trim() : ''
    const api_secret = typeof body?.api_secret === 'string' ? body.api_secret.trim() : ''
    if (!cloud_name || !api_key || !api_secret) {
      return NextResponse.json(
        { success: false, message: 'Please provide Cloud Name, API Key, and API Secret to test' },
        { status: 400 }
      )
    }

    const auth = Buffer.from(`${api_key}:${api_secret}`).toString('base64')
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud_name)}/resources/image?max_results=1`,
      { headers: { Authorization: `Basic ${auth}` }, cache: 'no-store' }
    )
    if (!res.ok) {
      let detail = ''
      try {
        const data = (await res.json()) as { error?: { message?: string } }
        detail = data?.error?.message ?? ''
      } catch {
        /* ignore */
      }
      return NextResponse.json(
        {
          success: false,
          message: `Cloudinary connection test failed: ${
            detail || `credentials rejected (HTTP ${res.status})`
          }`,
        },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: 'Connected to Cloudinary successfully! Credentials are valid.',
    })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Cloudinary connection test failed',
    })
    return NextResponse.json(
      { success: false, message: 'Cloudinary connection test failed' },
      { status: 500 }
    )
  }
}
