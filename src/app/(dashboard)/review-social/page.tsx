import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { getReviewSocialForHospital } from '@/lib/review-social'
import ReviewSocialClient from '@/components/review-social-client'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Review and Social — Public Profile',
  description: 'Connect Google review, Facebook, Instagram, YouTube and share a public profile URL with QR code',
}

export default async function ReviewSocialPage() {
  const session = await getSession()
  if (!session) return null
  const tenant = await getTenant()
  if (!tenant) return null

  const data = await getReviewSocialForHospital(tenant.hospitalId)
  const h = await headers()
  const proto = h.get('x-forwarded-proto') ?? 'http'
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const origin = `${proto}://${host}`

  return (
    <ReviewSocialClient
      initial={data?.profile ?? null}
      origin={origin}
      hospitalSlug={tenant.slug}
      hospitalName={tenant.name}
    />
  )
}
