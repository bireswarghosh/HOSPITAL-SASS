import { notFound, redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import { prisma } from '@/lib/prisma'
import { CreditCard } from 'lucide-react'
import SubscriptionDetail from './subscription-detail'
import { PageHeader, StatusBadge } from '@/components/saas-admin/ui'

export const metadata = { title: 'Subscription · Platform Administration' }

export default async function SubscriptionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  const { id } = await params
  const subscriptionId = Number(id)
  if (!Number.isInteger(subscriptionId)) notFound()

  const sub = await prisma.subscription.findUnique({
    where: { subscription_id: subscriptionId },
    include: {
      hospital: true,
      plan: true,
      subscription_payment: { orderBy: { created_at: 'desc' } },
    },
  })
  if (!sub) notFound()

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${sub.hospital.hospital_name} · ${sub.plan.name}`}
        subtitle={`subscription #${sub.subscription_id}`}
        icon={<CreditCard className="h-5 w-5" />}
        gradient="linear-gradient(135deg,#3b82f6,#1d4ed8)"
        actions={<StatusBadge status={sub.status} />}
      />
      <SubscriptionDetail
        subscription={{
          subscription_id: sub.subscription_id,
          status: sub.status,
          plan: { plan_id: sub.plan.plan_id, name: sub.plan.name, price_monthly: sub.plan.price_monthly.toFixed(2), currency: sub.plan.currency },
          hospital: { hospital_id: sub.hospital.hospital_id, name: sub.hospital.hospital_name, status: sub.hospital.status },
          start_at: sub.start_at?.toISOString() ?? null,
          trial_end_at: sub.trial_end_at?.toISOString() ?? null,
          current_period_start: sub.current_period_start?.toISOString() ?? null,
          current_period_end: sub.current_period_end?.toISOString() ?? null,
          auto_renew: sub.auto_renew,
          cancel_at: sub.cancel_at?.toISOString() ?? null,
          razorpay_sub_id: sub.razorpay_sub_id,
          created_at: sub.created_at.toISOString(),
        }}
        payments={sub.subscription_payment.map((p) => ({
          payment_id: p.payment_id,
          amount: p.amount.toFixed(2),
          currency: p.currency,
          status: p.status,
          payment_method: p.payment_method,
          razorpay_payment_id: p.razorpay_payment_id,
          paid_at: p.paid_at?.toISOString() ?? null,
          created_at: p.created_at.toISOString(),
        }))}
      />
    </div>
  )
}