import { redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import MonitoringIncident from './monitoring-incident'

export const metadata = { title: 'Incident · Monitoring · Platform Administration' }

export default async function MonitoringIncidentPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  const { id } = await params
  return <MonitoringIncident incidentId={Number(id)} />
}