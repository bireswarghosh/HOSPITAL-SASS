import { redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import SettingsHub from './settings-hub'

export const metadata = { title: 'Settings · Platform Administration' }

export default async function SettingsPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  return <SettingsHub />
}