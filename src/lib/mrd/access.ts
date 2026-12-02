import 'server-only'

import { getHospitalSession, getCurrentUser } from '@/lib/dal'
import { isSuperAdmin, parsePermissions } from '@/lib/permissions'
import { prisma } from '@/lib/prisma'

export type MrdAccess = {
  hospitalId: number
  userId: number
  userName: string
  isAdmin: boolean
  canView: boolean
  canCreate: boolean
  canManage: boolean
  canDelete: boolean
  canViewAll: boolean
  canPreview: boolean
  canDownload: boolean
  canShare: boolean
  canAi: boolean
  canManageTaxonomy: boolean
  canManageFolders: boolean
  canArchive: boolean
  canTrash: boolean
  canRequests: boolean
  canRequestsManage: boolean
  canReminders: boolean
  canApprovals: boolean
  canSigning: boolean
  canReports: boolean
  canRetention: boolean
  canAlerts: boolean
  canSettings: boolean
}

/**
 * Resolves MRD access from the same hospital session and permission map used by
 * the rest of the dashboard. Missing MRD keys default to "visible + create own
 * documents"; destructive and taxonomy actions need an explicit grant or admin.
 */
export async function getMrdAccess(): Promise<MrdAccess | null> {
  const session = await getHospitalSession()
  if (!session?.userId) return null

  const user = await getCurrentUser()
  if (!user) return null

  const moduleRow = await prisma.hospital_module.findUnique({
    where: { hospital_id_module_key: { hospital_id: session.hospitalId, module_key: 'mrd_documents' } },
    select: { enabled: true },
  })
  if (moduleRow && !moduleRow.enabled) return null

  const permissions = parsePermissions(user.Permissions)
  // Only the platform super-admin bypasses MRD permissions. Sub-admins
  // (Admin=2) are ordinary user-management accounts and must be assigned MRD
  // explicitly, otherwise every hospital admin could read every record.
  // Strict viewing rule: ONLY the platform super-admin sees every document.
  // Hospital admins, managers and ordinary users see their own documents plus
  // documents explicitly shared with them (active internal shares). The
  // `mrd_documents_manage` / `mrd_documents_viewAll` grants still authorize
  // administrative ACTIONS (cancel approvals, retention, reports switch below)
  // but they no longer confer a browse-everything pass — medical records are
  // too sensitive for role-wide read access.
  const admin = isSuperAdmin(session.adminLevel) || isSuperAdmin(user.Admin)

  // MRD is opt-in. A user must be explicitly assigned the MRD section from
  // /access-control; a missing key no longer means "allowed". Administrators
  // keep their override, but ordinary user-management accounts get nothing
  // until the assignment is saved.
  const canView = admin || permissions.mrd === true
  if (!canView) return null

  const granted = (key: string) => admin || permissions[key] === true
  const canManage = granted('mrd_documents_manage')
  const canCreate = granted('mrd_documents_create')
  const canDelete = granted('mrd_documents_delete')
  // Superadmin-only. See the rule above: no other role, however privileged,
  // may enumerate or open the whole registry.
  const canViewAll = admin
  const canPreview = granted('mrd_documents_preview')
  const canDownload = granted('mrd_documents_download')
  const canShare = granted('mrd_sharing')
  const canManageTaxonomy = granted('mrd_taxonomy')
  const canManageFolders = granted('mrd_folders_manage')
  const canArchive = granted('mrd_archive')
  const canTrash = admin || canDelete || permissions.mrd_trash === true

  return {
    hospitalId: session.hospitalId,
    userId: session.userId,
    userName: user.UserName ?? session.userName,
    isAdmin: admin,
    canView,
    canCreate,
    canManage,
    canDelete,
    canViewAll,
    canPreview,
    canDownload,
    canShare,
    canAi: granted('mrd_ai'),
    canManageTaxonomy,
    canManageFolders,
    canArchive,
    canTrash,
    canRequests: granted('mrd_requests'),
    canRequestsManage: granted('mrd_requests_manage'),
    canReminders: granted('mrd_reminders'),
    canApprovals: granted('mrd_approvals'),
    canSigning: granted('mrd_signing'),
    canReports: granted('mrd_reports'),
    canRetention: granted('mrd_retention'),
    canAlerts: granted('mrd_alerts'),
    canSettings: granted('mrd_settings'),
  }
}

export function canEditDocument(
  access: MrdAccess,
  document: { created_by: number; hospital_id: number }
): boolean {
  if (document.hospital_id !== access.hospitalId) return false
  return access.canManage || document.created_by === access.userId
}

/** View access for a document. Effective rule for every document, restricted
 * or not: platform superadmin, the creator, the assignee, or an active
 * internal share — and nothing else. No role grant bypasses this check, which
 * is what the "Restricted (owner, creator, assignee and explicit shares
 * only)" badge in the UI promises.
 *
 * Administrative ACTIONS (edit/delete/share/version/approve) still honour the
 * manage grants via canEditDocument — delegation to act is separate from the
 * right to browse and open. Viewing paths must only ever call this function.
 */
export async function canAccessMrdDocument(
  access: MrdAccess,
  document: { id: number; created_by: number; hospital_id: number; restricted?: boolean | null; assign_to?: number | null }
): Promise<boolean> {
  if (document.hospital_id !== access.hospitalId) return false
  if (access.canViewAll) return true
  if (document.created_by === access.userId) return true
  if (document.assign_to === access.userId) return true
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const share = await prisma.mrd_document_share.findFirst({
    where: {
      hospital_id: access.hospitalId,
      document_id: document.id,
      user_id: access.userId,
      AND: [
        { OR: [{ start_date: null }, { start_date: { lte: today } }] },
        { OR: [{ end_date: null }, { end_date: { gte: today } }] },
      ],
    },
    select: { id: true },
  })
  return Boolean(share)
}
