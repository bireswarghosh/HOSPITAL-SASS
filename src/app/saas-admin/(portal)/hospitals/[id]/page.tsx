import { notFound, redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import { prisma } from '@/lib/prisma'
import HospitalDetail from './hospital-detail'

export const metadata = { title: 'Hospital · Platform Administration' }

export default async function HospitalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  const { id } = await params
  const hospitalId = Number(id)
  if (!Number.isInteger(hospitalId)) notFound()

  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: hospitalId },
    include: {
      subscription: {
        orderBy: { updated_at: 'desc' },
        take: 1,
        include: { plan: true },
      },
      hospital_user: {
        orderBy: { id: 'asc' },
      },
      _count: { select: { hospital_user: true } },
    },
  })
  if (!hospital) notFound()

  const superadminUserIds = hospital.hospital_user.map((hu) => hu.user_id).filter((v): v is number => v !== null)
  const authRows = await prisma.authentication.findMany({
    where: { UserId: { in: superadminUserIds } },
    select: { UserId: true, UserName: true, email: true, Active: true },
  })
  const authByUserId = new Map(authRows.map((a) => [a.UserId, a]))

  const payments = await prisma.subscription_payment.findMany({
    where: { hospital_id: hospitalId, status: 'paid' },
    orderBy: { paid_at: 'desc' },
    take: 10,
    select: { payment_id: true, amount: true, currency: true, status: true, payment_method: true, paid_at: true },
  })

  const sub = hospital.subscription[0]

  return (
    <div className="space-y-5">
      <HospitalDetail
        hospital={{
          hospital_id: hospital.hospital_id,
          hospital_name: hospital.hospital_name,
          slug: hospital.slug,
          hospital_code: hospital.hospital_code,
          is_demo: hospital.is_demo,
          hospital_email: hospital.hospital_email,
          hospital_type: hospital.hospital_type,
          hospital_logo: hospital.hospital_logo,
          phone: hospital.phone,
          address: hospital.address,
          city: hospital.city,
          state: hospital.state,
          pin_code: hospital.pin_code,
          no_of_beds: hospital.no_of_beds,
          emergency_available: hospital.emergency_available,
          ambulance_contact: hospital.ambulance_contact,
          status: hospital.status,
          is_verified: hospital.is_verified,
          timezone: hospital.timezone,
          contact_name: hospital.contact_name,
          contact_email: hospital.contact_email,
          contact_phone: hospital.contact_phone,
          registration_notes: hospital.registration_notes,
          registration_source: hospital.registration_source,
          created_at: hospital.created_at.toISOString(),
        }}
        users={hospital.hospital_user.map((hu) => {
          const auth = authByUserId.get(hu.user_id ?? -1)
          return {
            id: hu.id,
            userId: hu.user_id,
            role: hu.role,
            isActive: hu.is_active,
            username: auth?.UserName ?? null,
            email: auth?.email ?? null,
            authActive: auth?.Active ?? null,
          }
        })}
        members={hospital._count.hospital_user}
        subscription={
          sub
            ? {
                subscription_id: sub.subscription_id,
                status: sub.status,
                planName: sub.plan.name,
                period: sub.current_period_end?.toISOString() ?? null,
                autoRenew: sub.auto_renew,
              }
            : null
        }
        payments={payments.map((p) => ({
          payment_id: p.payment_id,
          amount: p.amount.toFixed(2),
          currency: p.currency,
          payment_method: p.payment_method,
          paid_at: p.paid_at?.toISOString() ?? null,
        }))}
      />
    </div>
  )
}