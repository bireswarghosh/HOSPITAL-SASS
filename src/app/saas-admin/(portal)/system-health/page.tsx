import { redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import SystemHealthPageClient from './system-health-client'

export const metadata = { title: 'System Health · Platform Administration' }

export default async function SystemHealthPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  return <SystemHealthPageClient />
}
