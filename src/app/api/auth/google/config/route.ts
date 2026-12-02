import { NextResponse, type NextRequest } from 'next/server'
import {
  getGoogleConfig,
  getGoogleStatus,
  getPublicGoogleConfig,
  updateGoogleConfig,
  verifyGoogleConnection,
  type GoogleConfigPatch,
} from '@/lib/google-docs'
import { currentUserId, requestOrigin } from '@/lib/google-oauth-state'
import { getSession } from '@/lib/dal'
import { isSuperAdmin } from '@/lib/permissions'
import { getCurrentUser } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/** Editing the shared OAuth client is a super-admin action. */
async function requireSuperAdmin(): Promise<NextResponse | null> {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const user = await getCurrentUser()
  const superAdmin =
    isSuperAdmin(session.adminLevel) ||
    user?.UserName === 'lords' ||
    user?.UserName === 'lordsYou' ||
    user?.UserName === 'lords@kol'

  if (!superAdmin) {
    return NextResponse.json(
      { success: false, message: 'Only a super admin can change the Google OAuth client' },
      { status: 403 }
    )
  }
  return null
}

export async function GET() {
  const denied = await requireSuperAdmin()
  if (denied) return denied

  const [config, status, stored] = await Promise.all([
    getPublicGoogleConfig(),
    getGoogleStatus(),
    getGoogleConfig(),
  ])
  const origin = await requestOrigin()

  return NextResponse.json({
    success: true,
    config,
    // the URI this app will actually send to Google
    expectedRedirectUri: `${origin}/api/auth/google/callback`,
    configuredRedirectUri: stored.redirectUri,
    status,
  })
}

export async function PUT(request: NextRequest) {
  const denied = await requireSuperAdmin()
  if (denied) return denied

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const input = (body ?? {}) as Record<string, unknown>
  const patch: GoogleConfigPatch = {}
  if (typeof input.clientId === 'string') patch.clientId = input.clientId
  if (typeof input.clientSecret === 'string') patch.clientSecret = input.clientSecret
  if (typeof input.redirectUri === 'string') patch.redirectUri = input.redirectUri
  if (typeof input.driveFolderId === 'string') patch.driveFolderId = input.driveFolderId

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ success: false, message: 'No settings supplied' }, { status: 400 })
  }

  const updated = await updateGoogleConfig(patch)
  const status = await getGoogleStatus()

  return NextResponse.json({
    success: true,
    config: await getPublicGoogleConfig(),
    status,
    changed: Object.keys(patch),
    clientIdPresent: Boolean(updated.clientId),
  })
}

/** Actively tests the stored credentials against Google. */
export async function POST() {
  const denied = await requireSuperAdmin()
  if (denied) return denied

  const userId = await currentUserId()
  if (!userId) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const result = await verifyGoogleConnection()
  return NextResponse.json({ success: result.ok, ...result })
}
