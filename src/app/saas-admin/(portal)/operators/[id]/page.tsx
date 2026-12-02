import { notFound, redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import { prisma } from '@/lib/prisma'
import { UserCog } from 'lucide-react'
import OperatorDetail from './operator-detail'
import { PageHeader, StatusBadge } from '@/components/saas-admin/ui'

export const metadata = { title: 'Operator · Platform Administration' }

export default async function OperatorDetailPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  const { id } = await params
  const operatorId = Number(id)
  if (!Number.isInteger(operatorId)) notFound()

  const operator = await prisma.saas_superadmin.findUnique({ where: { id: operatorId } })
  if (!operator) notFound()

  const recentLogs = await prisma.saas_activity_log.findMany({
    where: { userId: operatorId },
    orderBy: { createdAt: 'desc' },
    take: 8,
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title={operator.fullName ?? operator.username}
        subtitle={`@${operator.username}`}
        icon={<UserCog className="h-5 w-5" />}
        gradient="linear-gradient(135deg,#f59e0b,#b45309)"
        actions={<StatusBadge status={operator.status} />}
      />
      <OperatorDetail
        operator={{
          id: operator.id,
          username: operator.username,
          email: operator.email,
          fullName: operator.fullName,
          role: operator.role,
          status: operator.status,
          allowedIp: operator.allowedIp,
          twoFactorEnabled: operator.twoFactorEnabled,
          permissions: operator.permissions,
          lastLoginAt: operator.lastLoginAt?.toISOString() ?? null,
          lastLoginIp: operator.lastLoginIp,
          createdAt: operator.createdAt.toISOString(),
        }}
        recentLogs={recentLogs.map((l) => ({
          id: l.id,
          action: l.action,
          page: l.page,
          details: l.details,
          ipAddress: l.ipAddress,
          createdAt: l.createdAt.toISOString(),
        }))}
      />
    </div>
  )
}