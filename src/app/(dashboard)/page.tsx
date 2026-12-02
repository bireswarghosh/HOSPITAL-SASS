import { getTenant } from '@/lib/tenant'
import { verifySession } from '@/lib/dal'
import HospitalCommandCenter from '@/components/dashboard/hospital-command-center'

/**
 * Root landing page: the unified hospital command center.
 *
 * It stays a server component so the session and tenant are resolved before any
 * of the dashboard's data is requested, and the heavy client bundle is left to
 * the child. This replaces the old three-card module picker - the individual
 * OPD/IPD/Diagnostic dashboards are still one click away from the sidebar, the
 * topbar shortcuts and the "Detail" buttons on each panel here.
 */
export default async function DashboardHomePage() {
  const session = await verifySession()
  if (!session) return null

  const tenant = await getTenant()

  return (
    <HospitalCommandCenter
      userName={session.userName}
      hospitalName={tenant?.name ?? 'Hospital'}
    />
  )
}
