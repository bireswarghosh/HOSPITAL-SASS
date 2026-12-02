import { getSession, getCurrentUser } from '@/lib/dal'
import { parsePermissions, isSuperAdmin } from '@/lib/permissions'
import FinalBillingCopy from '@/components/fina-bill-copy/final-billing-copy'

export const dynamic = 'force-dynamic'

/**
 * Final Billing Detail (`/fina-bill-copy/:id/:mode`), ported from the legacy
 * `src/pages/FinalBillingAddCopy.jsx` (which served both view and edit through
 * the same route).
 *
 * Thin server wrapper: it resolves the super-admin status and permission map
 * for the action buttons (Edit / Save / Print) the same way the dashboard
 * layout does, then hands control to the client screen.
 */
export default async function FinalBillCopyPage({
  params,
}: {
  params: Promise<{ id: string; mode: string }>
}) {
  const session = await getSession()
  if (!session) return null

  const { id, mode } = await params
  const user = await getCurrentUser()

  const superAdmin =
    isSuperAdmin(session.adminLevel) ||
    user?.UserName === 'lords' ||
    user?.UserName === 'lordsYou' ||
    user?.UserName === 'lords@kol'

  const permissions = parsePermissions(user?.Permissions)

  return (
    <FinalBillingCopy
      billId={decodeURIComponent(id)}
      mode={mode === 'edit' ? 'edit' : 'view'}
      isSuperAdmin={superAdmin}
      permissions={permissions}
    />
  )
}