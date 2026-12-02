import { redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import MonitoringDashboard from './monitoring-dashboard'

export const metadata = { title: 'Monitoring & Diagnosis · Platform Administration' }

export default async function MonitoringPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  return <MonitoringDashboard />
}