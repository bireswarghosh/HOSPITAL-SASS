import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { parsePermissions } from '@/lib/permissions'
import {
  ALL_PERMISSION_KEYS,
  PERMISSION_SECTIONS,
  buildPermissionTree,
} from '@/lib/permission-catalogue'
import { getAccessControlAccess, isHospitalMember } from '@/lib/user-admin-access'

/**
 * Read and write the `Permissions` JSON for one user.
 *
 * The legacy endpoint stored whatever object the browser sent, so a single
 * malformed save could drop every flag. Here the payload is validated against
 * the catalogue: known keys are coerced to booleans, and any key this app does
 * not know about yet is preserved untouched rather than silently deleted.
 */

const KNOWN_KEYS = new Set(ALL_PERMISSION_KEYS)

/** Guard against a huge body before it reaches the JSON validator. */
const MAX_BODY_BYTES = 256 * 1024

function requestIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? ''
}

/** Count of keys the account currently has explicitly revoked. */
function revokedCount(permissions: Record<string, boolean | string[]>): number {
  return ALL_PERMISSION_KEYS.filter((key) => permissions[key] === false).length
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getAccessControlAccess()
  if (!access) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  if (!access.canRead) {
    return NextResponse.json(
      { success: false, message: 'Not authorized to view permissions' },
      { status: 403 }
    )
  }

  const { id } = await params
  const userId = Number(id)
  if (!Number.isInteger(userId)) {
    return NextResponse.json({ success: false, message: 'Invalid user id' }, { status: 400 })
  }

  const user = await prisma.authentication.findUnique({
    where: { UserId: userId },
    select: { UserId: true, UserName: true, Active: true, Admin: true, Permissions: true },
  })
  if (!user) {
    return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 })
  }
  if (!(await isHospitalMember(access.hospitalId, userId))) {
    return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 })
  }

  // Only the flag map leaves the server here -- never Password, 2FA secret or
  // AllowedIP, which the legacy `SELECT *` endpoint used to ship.
  const permissions = parsePermissions(user.Permissions)

  return NextResponse.json({
    success: true,
    user: {
      UserId: user.UserId,
      UserName: user.UserName,
      Active: user.Active,
      Admin: user.Admin,
    },
    permissions,
    revoked: revokedCount(permissions),
    total: ALL_PERMISSION_KEYS.length,
    canEdit: access.canEdit,
    isDefault: !user.Permissions,
  })
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getAccessControlAccess()
  if (!access) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  if (!access.canEdit) {
    return NextResponse.json(
      { success: false, message: 'Not authorized to change permissions' },
      { status: 403 }
    )
  }

  const { id } = await params
  const userId = Number(id)
  if (!Number.isInteger(userId)) {
    return NextResponse.json({ success: false, message: 'Invalid user id' }, { status: 400 })
  }

  const target = await prisma.authentication.findUnique({
    where: { UserId: userId },
    select: { UserId: true, UserName: true, Permissions: true },
  })
  if (!target) {
    return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 })
  }
  if (!(await isHospitalMember(access.hospitalId, userId))) {
    return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 })
  }

  const raw = await request.text()
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ success: false, message: 'Payload too large' }, { status: 413 })
  }

  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json(
      { success: false, message: 'Permissions must be an object' },
      { status: 400 }
    )
  }

  const incoming = body as Record<string, unknown>

  // Reject junk up front rather than coercing it: a value of "false" (string) or
  // 0 silently becoming true is how an admin locks a user out by accident.
  const invalid = Object.keys(incoming).filter(
    (key) => KNOWN_KEYS.has(key) && typeof incoming[key] !== 'boolean'
  )
  if (invalid.length > 0) {
    return NextResponse.json(
      {
        success: false,
        message: `These permissions must be true or false: ${invalid.slice(0, 5).join(', ')}${
          invalid.length > 5 ? ` (+${invalid.length - 5} more)` : ''
        }`,
      },
      { status: 400 }
    )
  }

  // Start from what is already stored so keys the catalogue does not list yet
  // survive the save instead of being dropped.
  const next: Record<string, boolean | string[]> = parsePermissions(target.Permissions)
  for (const [key, value] of Object.entries(incoming)) {
    if (KNOWN_KEYS.has(key)) {
      next[key] = value as boolean
    } else if (typeof value === 'boolean' || Array.isArray(value)) {
      next[key] = value as boolean | string[]
    }
  }

  // A user who is left with every parent revoked is unreachable by definition;
  // the legacy page allowed it, so warn loudly in the response instead of
  // silently overwriting what the admin asked for.
  //
  // The real roots come from the tree, not from items[0]: "Dashboard Sections"
  // has no `dashboard` parent at all, so its three items are each their own
  // root and checking only the first would miss a revoked IPD/Diagnostic dash.
  const rootKeys = PERMISSION_SECTIONS.flatMap((section) =>
    buildPermissionTree(section.items).map((node) => node.key)
  )
  const rootRevoked = rootKeys.length > 0 && rootKeys.every((key) => next[key] === false)

  await prisma.authentication.update({
    where: { UserId: userId },
    data: { Permissions: JSON.stringify(next) } as never,
    select: { UserId: true, UserName: true },
  })

  const revoked = revokedCount(next)
  await prisma.activity_log.create({
    data: {
      hospital_id: access.hospitalId,
      userId: access.userId,
      username: access.userName ?? '',
      action: 'update_user_permissions',
      page: '/access-control',
      details: `Updated permissions for ${target.UserName ?? userId} (${revoked} of ${
        ALL_PERMISSION_KEYS.length
      } revoked)`,
      ipAddress: requestIp(request),
      userAgent: request.headers.get('user-agent') ?? '',
    },
  })

  return NextResponse.json({
    success: true,
    message: rootRevoked
      ? 'Permissions saved, but every section is revoked — this user can no longer sign in to any screen.'
      : 'Permissions updated successfully',
    user: { UserId: target.UserId, UserName: target.UserName },
    permissions: next,
    revoked,
    total: ALL_PERMISSION_KEYS.length,
    warning: rootRevoked ? 'all_sections_revoked' : null,
  })
}
