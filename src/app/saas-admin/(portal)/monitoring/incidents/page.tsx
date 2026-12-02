import { redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import MonitoringIncidents from './monitoring-incidents'

export const metadata = { title: 'Incidents · Monitoring · Platform Administration' }

export default async function MonitoringIncidentsPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  return <MonitoringIncidents />
}