import { redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import HelpConsole from './help'

export const metadata = { title: 'Help & Tickets · Platform Administration' }

export default async function HelpPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  return <HelpConsole />
}
