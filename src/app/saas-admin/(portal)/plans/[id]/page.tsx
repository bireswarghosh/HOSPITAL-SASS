import { notFound, redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import { prisma } from '@/lib/prisma'
import { ReceiptText } from 'lucide-react'
import PlanDetail from './plan-detail'
import { PageHeader, StatusBadge } from '@/components/saas-admin/ui'

export const metadata = { title: 'Plan · Platform Administration' }

export default async function PlanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  const { id } = await params
  const planId = Number(id)
  if (!Number.isInteger(planId)) notFound()

  const plan = await prisma.plan.findUnique({
    where: { plan_id: planId },
    include: {
      subscription: {
        include: { hospital: { select: { hospital_id: true, hospital_name: true, status: true } } },
        orderBy: { updated_at: 'desc' },
      },
    },
  })
  if (!plan) notFound()

  return (
    <div className="space-y-5">
      <PageHeader
        title={plan.name}
        subtitle={`${plan.code} · subscription sold: ${plan.subscription.length}`}
        icon={<ReceiptText className="h-5 w-5" />}
        gradient="linear-gradient(135deg,#10b981,#047857)"
        actions={<StatusBadge status={plan.is_active ? 'active' : 'disabled'} />}
      />
      <PlanDetail
        plan={{
          plan_id: plan.plan_id,
          name: plan.name,
          code: plan.code,
          description: plan.description,
          price_monthly: plan.price_monthly.toFixed(2),
          price_yearly: plan.price_yearly.toFixed(2),
          currency: plan.currency,
          feature_json: JSON.stringify(plan.feature_json ?? {}),
          limits_json: JSON.stringify(plan.limits_json ?? {}),
          is_active: plan.is_active,
        }}
        subscriptions={plan.subscription.map((s) => ({
          subscription_id: s.subscription_id,
          hospital_name: s.hospital.hospital_name,
          hospital_status: s.hospital.status,
          status: s.status,
        }))}
      />
    </div>
  )
}