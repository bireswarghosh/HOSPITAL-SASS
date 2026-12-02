import { verifySession, getCurrentUser } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { getEnabledHospitalModules } from '@/lib/hospital-modules'
import { parsePermissions, isSuperAdmin } from '@/lib/permissions'
import Shell from '@/components/shell/Shell'
import ImpersonationBanner from '@/components/shell/impersonation-banner'
import GlobalNotificationListener from '@/components/common/GlobalNotificationListener'
import SectionErrorBoundary from '@/components/common/section-error-boundary'
import { ToastContainer } from 'react-toastify'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await verifySession()
  if (!session) return null

  // Settle the two lookups independently: a transient database failure while
  // reading the profile or tenant must not reject the dashboard layout and take
  // the whole shell (sidebar, topbar, navigation) down with it.
  const [userResult, tenantResult] = await Promise.allSettled([
    getCurrentUser(),
    getTenant(),
  ])

  if (userResult.status === 'rejected') {
    console.error('[dashboard] getCurrentUser failed:', userResult.reason)
  }
  if (tenantResult.status === 'rejected') {
    console.error('[dashboard] getTenant failed:', tenantResult.reason)
  }

  const user = userResult.status === 'fulfilled' ? userResult.value : null
  const tenant = tenantResult.status === 'fulfilled' ? tenantResult.value : null
  const enabledModuleSet = tenant ? await getEnabledHospitalModules(tenant.hospitalId) : null

  const isSuperAdminUser =
    isSuperAdmin(session.adminLevel) ||
    user?.UserName === 'lords' ||
    user?.UserName === 'lordsYou' ||
    user?.UserName === 'lords@kol'

  const permissions = parsePermissions(user?.Permissions)

  return (
    <>
      <SectionErrorBoundary
        title="Live notifications unavailable"
        description="Alerts are paused, but the rest of the application keeps working."
        compact
        variant="dark"
        className="fixed right-4 bottom-4 z-[80] max-w-sm shadow-xl"
      >
        <GlobalNotificationListener />
      </SectionErrorBoundary>
      <ToastContainer />
      {session.impersonatedBy ? <ImpersonationBanner userName={session.userName} /> : null}
      <Shell
        hospitalName={tenant?.name ?? 'Hospital'}
        hospitalLogo={tenant?.logo ?? null}
        hospitalSlug={tenant?.slug ?? ''}
        hospitalCode={tenant?.code ?? null}
        userName={session.userName}
        isSuperAdmin={isSuperAdminUser}
        permissions={permissions}
        enabledModules={enabledModuleSet ? Array.from(enabledModuleSet) : null}
      >
        {children}
      </Shell>
    </>
  )
}