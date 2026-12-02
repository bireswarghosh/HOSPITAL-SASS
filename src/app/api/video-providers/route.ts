import { NextResponse, type NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import {
  listHospitalVideoProviders,
  providerDefinition,
  saveHospitalVideoProvider,
} from '@/lib/video-providers'
import { testVideoProvider } from '@/lib/video-provider-test'
import { getUsageMap } from '@/lib/video-usage'

/**
 * Hospital-level video consultation settings.
 *
 * GET    - effective providers (platform defaults + hospital overrides).
 * POST   - save/override one provider for this hospital.
 * DELETE - remove the override and inherit the platform default again.
 *
 * The hospital always comes from the signed-in session; a body hospital_id is
 * never accepted.
 */

export async function GET() {
  const session = await getHospitalSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const data = await listHospitalVideoProviders(session.hospitalId)
    // Quotas are platform-wide (one provider account), so the hospital sees the
    // same remaining-minutes figure the switching logic uses.
    const usage = await getUsageMap(
      data.providers.map((p) => ({ key: p.key, config: p.config as Record<string, unknown> }))
    )
    return NextResponse.json({
      success: true,
      data: { ...data, providers: data.providers.map((p) => ({ ...p, usage: usage[p.key] })) },
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Video settings read failed' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const provider = typeof body.provider === 'string' ? body.provider : ''
  const def = providerDefinition(provider)
  if (!def) return NextResponse.json({ success: false, message: 'Unknown video provider' }, { status: 400 })

  try {
    if (body.action === 'test') {
      const result = await testVideoProvider(session.hospitalId, def.key)
      return NextResponse.json({ success: true, message: result.message, data: { ok: result.ok } })
    }

    const config = body.config && typeof body.config === 'object' ? (body.config as Record<string, unknown>) : undefined
    await saveHospitalVideoProvider(session.hospitalId, def.key, {
      enabled: body.enabled === true,
      priority: typeof body.priority === 'number' ? body.priority : null,
      config,
      clearSecrets: Array.isArray(body.clearSecrets)
        ? body.clearSecrets.filter((v): v is string => typeof v === 'string')
        : undefined,
      reset: body.reset === true,
    })
    const data = await listHospitalVideoProviders(session.hospitalId)
    return NextResponse.json({ success: true, message: `${def.label} override saved`, data })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Video setting save failed' },
      { status: 400 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session?.hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const provider = request.nextUrl.searchParams.get('provider') ?? ''
  if (!providerDefinition(provider)) {
    return NextResponse.json({ success: false, message: 'Unknown video provider' }, { status: 400 })
  }
  try {
    await saveHospitalVideoProvider(session.hospitalId, provider, { reset: true })
    const data = await listHospitalVideoProviders(session.hospitalId)
    return NextResponse.json({ success: true, message: 'Override removed', data })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Could not remove override' },
      { status: 500 }
    )
  }
}
