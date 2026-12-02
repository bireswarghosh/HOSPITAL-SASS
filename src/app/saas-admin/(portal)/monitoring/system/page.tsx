import { redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import MonitoringSystem from './monitoring-system'

export const metadata = { title: 'System · Monitoring · Platform Administration' }

export default async function MonitoringSystemPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  return <MonitoringSystem />
}