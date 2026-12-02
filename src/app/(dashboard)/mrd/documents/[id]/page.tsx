import { notFound } from 'next/navigation'
import MrdDocumentDetailPage from '@/components/mrd/mrd-document-detail-page'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const documentId = Number(id)
  if (!Number.isInteger(documentId) || documentId <= 0) notFound()
  return <MrdDocumentDetailPage documentId={documentId} />
}
