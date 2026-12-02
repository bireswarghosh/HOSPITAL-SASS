import { getSession, getCurrentUser } from '@/lib/dal'
import { parsePermissions, isSuperAdmin } from '@/lib/permissions'
import FinalBillingAdd from '@/components/fina-bill-add/final-billing-add'

export const dynamic = 'force-dynamic'

/**
 * Final Billing Add (`/fina-bill-add-copy`), ported from the legacy
 * `src/pages/FinalBillingAddCopy.jsx` "add" mode.
 *
 * Thin server wrapper: resolves the super-admin status and permission map the
 * same way the dashboard layout does, then hands control to the client screen.
 */
export default async function FinalBillAddPage() {
  const session = await getSession()
  if (!session) return null

  const user = await getCurrentUser()

  const superAdmin =
    isSuperAdmin(session.adminLevel) ||
    user?.UserName === 'lords' ||
    user?.UserName === 'lordsYou' ||
    user?.UserName === 'lords@kol'

  const permissions = parsePermissions(user?.Permissions)

  return <FinalBillingAdd isSuperAdmin={superAdmin} permissions={permissions} />
}