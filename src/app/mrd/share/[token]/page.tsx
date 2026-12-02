import { notFound } from 'next/navigation'
import MrdPublicSharePage from '@/components/mrd/mrd-public-share-page'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!token || token.length < 20) notFound()
  return <MrdPublicSharePage token={token} />
}
