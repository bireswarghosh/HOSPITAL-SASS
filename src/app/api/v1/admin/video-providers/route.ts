import { NextResponse } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { listHospitalVideoProviders } from '@/lib/video-providers'
import { toPublicProviderName } from '@/lib/video-service'
import { getUsageMap } from '@/lib/video-usage'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/v1/admin/video-providers` - lists video consultation providers
 * (Jitsi, 100ms, ZEGOCLOUD, etc.) with usage & masked config for the hospital.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const data = await listHospitalVideoProviders(session.hospitalId)
    const usage = await getUsageMap(
      data.providers.map((p) => ({ key: p.key, config: p.config as Record<string, unknown> }))
    )
    return NextResponse.json({
      success: true,
      hospital_id: session.hospitalId,
      providers: data.providers.map((p) => ({
        ...p,
        public_name: toPublicProviderName(p.key),
        usage: usage[p.key],
      })),
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Could not load video providers' },
      { status: 500 }
    )
  }
}
