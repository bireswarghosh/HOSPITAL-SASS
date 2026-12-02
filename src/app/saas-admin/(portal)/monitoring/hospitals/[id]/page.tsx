import { redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import MonitoringHospital from './monitoring-hospital'

export const metadata = { title: 'Hospital · Monitoring · Platform Administration' }

export default async function MonitoringHospitalPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  const { id } = await params
  return <MonitoringHospital hospitalId={Number(id)} />
}