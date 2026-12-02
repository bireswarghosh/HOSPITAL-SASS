import { redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import Reports from './reports'

export const metadata = { title: 'Reports · Platform Administration' }

export default async function ReportsPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  return <Reports />
}