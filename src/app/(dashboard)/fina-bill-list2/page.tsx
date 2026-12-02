import { getSession, getCurrentUser } from '@/lib/dal'
import { parsePermissions, isSuperAdmin } from '@/lib/permissions'
import FinalBillingList2 from '@/components/fina-bill-list2/final-billing-list2'

export const dynamic = 'force-dynamic'

/**
 * Final Billing Summary & Reports (`/fina-bill-list2`), ported from the legacy
 * `src/pages/FinalBillingList2.jsx`.
 *
 * This is a thin server wrapper: it resolves the signed-in user's super-admin
 * status and permission map the same way the dashboard layout does, and hands
 * them to the client screen so the action buttons (New Bill / View / Edit /
 * Delete / WhatsApp) can mirror the legacy gating without any extra round trip.
 */
export default async function FinalBillList2Page() {
  const session = await getSession()
  if (!session) return null

  const user = await getCurrentUser()

  const superAdmin =
    isSuperAdmin(session.adminLevel) ||
    user?.UserName === 'lords' ||
    user?.UserName === 'lordsYou' ||
    user?.UserName === 'lords@kol'

  const permissions = parsePermissions(user?.Permissions)

  return <FinalBillingList2 isSuperAdmin={superAdmin} permissions={permissions} />
}