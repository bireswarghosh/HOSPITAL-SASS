import type { Metadata } from 'next'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { getReviewSocialForHospital } from '@/lib/review-social'
import ReviewSocialAnalytics from '@/components/review-social-analytics'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Profile Analytics — Review and Social',
  description: 'Views and taps on the hospital public profile URL',
}

export default async function ReviewSocialAnalyticsPage() {
  const session = await getSession()
  if (!session) return null
  const tenant = await getTenant()
  if (!tenant) return null

  const data = await getReviewSocialForHospital(tenant.hospitalId)

  return (
    <ReviewSocialAnalytics
      hospitalName={tenant.name}
      publicSlug={data?.profile.publicSlug || tenant.slug}
    />
  )
}
