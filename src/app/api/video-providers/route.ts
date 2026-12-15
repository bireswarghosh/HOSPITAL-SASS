import { NextResponse, type NextRequest } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { requireDoctor } from '@/lib/doctor-auth'
import { resolveHospitalByCode } from '@/lib/patient-auth'
import { getHospitalVideoSettings, toPublicProviderName } from '@/lib/video-service'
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

export async function GET(request: NextRequest) {
  const adminSession = await getHospitalSession()
  if (adminSession?.hospitalId) {
    try {
      const data = await listHospitalVideoProviders(adminSession.hospitalId)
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

  // Allow Patient App / Doctor App Bearer tokens or explicit hospitalCode/hospital_id
  // to inspect non-secret enabled video providers without requiring Admin login.
  let hospitalId: number | null = null
  const patSession = await getPatientSession().catch(() => null)
  if (patSession) {
    hospitalId = await resolvePatientHospital(patSession).catch(() => null)
  }
  if (!hospitalId) {
    const docAuth = await requireDoctor(request).catch(() => null)
    if (docAuth && !(docAuth instanceof NextResponse)) {
      hospitalId = docAuth.hospitalId
    }
  }
  if (!hospitalId) {
    const code = request.nextUrl.searchParams.get('hospitalCode') ?? request.nextUrl.searchParams.get('hospital_code')
    const hidParam = Number(request.nextUrl.searchParams.get('hospital_id'))
    if (code) {
      const resolved = await resolveHospitalByCode(code).catch(() => null)
      if (resolved && !('error' in resolved)) hospitalId = resolved.hospital_id
    } else if (Number.isInteger(hidParam) && hidParam > 0) {
      hospitalId = hidParam
    }
  }

  if (!hospitalId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  try {
    const [data, policy] = await Promise.all([
      listHospitalVideoProviders(hospitalId),
      getHospitalVideoSettings(hospitalId),
    ])
    const enabledProviders = data.providers.filter((p) => p.enabled)
    return NextResponse.json({
      success: true,
      data: {
        hospitalId,
        hospitalName: data.hospitalName,
        enabled: policy.enabled,
        default_provider: toPublicProviderName(policy.default_provider),
        fallback_provider: policy.fallback_provider ? toPublicProviderName(policy.fallback_provider) : null,
        enabled_providers: enabledProviders.map((p) => toPublicProviderName(p.key)),
        providers: data.providers.map((p) => ({
          key: toPublicProviderName(p.key),
          internal_key: p.key,
          label: p.label,
          kind: p.kind,
          enabled: p.enabled,
          status: p.status,
        })),
      },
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
