import { NextResponse, type NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { listHospitalVideoProviders } from '@/lib/video-providers'
import { getHospitalVideoSettings, logVideoEvent, upsertHospitalVideoSettings } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/admin/video-settings` - returns hospital-scoped dynamic video
 * consultation settings along with available providers (secrets masked).
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const [settings, providersData] = await Promise.all([
      getHospitalVideoSettings(session.hospitalId),
      listHospitalVideoProviders(session.hospitalId),
    ])
    return NextResponse.json({
      success: true,
      data: {
        ...settings,
        providers: providersData.providers.map((p) => ({
          key: p.key,
          label: p.label,
          enabled: p.enabled,
          status: p.status,
          config: p.config,
        })),
      },
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Could not load video settings' },
      { status: 500 }
    )
  }
}

/**
 * `PUT /api/v1/admin/video-settings` - updates hospital-wide video settings
 * (`enabled`, `default_provider`, `fallback_provider`,
 * `max_call_duration_minutes`, `join_before_minutes`, `waiting_timeout_seconds`,
 * `recording_enabled`). Applies to new sessions only; ongoing calls continue
 * uninterrupted on their original room/provider.
 */
export async function PUT(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  try {
    const updated = await upsertHospitalVideoSettings(session.hospitalId, body as never)
    await logVideoEvent({
      hospitalId: session.hospitalId,
      eventType: 'admin.video_settings.updated',
      userId: session.userId,
      role: 'admin',
      provider: updated.default_provider,
      eventData: {
        enabled: updated.enabled,
        default_provider: updated.default_provider,
        fallback_provider: updated.fallback_provider,
        max_call_duration_minutes: updated.max_call_duration_minutes,
      },
    })
    return NextResponse.json({
      success: true,
      message: 'Video settings updated. Changes apply to new consultations without interrupting ongoing calls.',
      data: updated,
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Could not update video settings' },
      { status: 400 }
    )
  }
}
