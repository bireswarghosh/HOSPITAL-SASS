import { redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import CronPageClient from './cron-client'

export const metadata = { title: 'Cron Monitor · Platform Administration' }

export default async function CronPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  return <CronPageClient />
}
