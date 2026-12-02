import { Suspense } from 'react'
import { IndoorReceiptPage } from '@/components/indoor-receipt/indoor-receipt-page'

/**
 * `/initialFormData/<receipt id>?mode=view|edit` - the indoor money receipt
 * that the admission list and the Money Receipt List open.
 *
 * The id embeds the fiscal session (`001645/26-27`), so the catch-all route
 * receives it split on `/` (or percent-encoded as one segment); joining the
 * segments restores the id the API expects.
 */
export default async function InitialFormDataPage({
  params,
}: {
  params: Promise<{ id: string[] }>
}) {
  const { id } = await params
  const raw = (Array.isArray(id) ? id : [id]).join('/')
  let receiptId = raw
  try {
    receiptId = decodeURIComponent(raw)
  } catch {
    receiptId = raw
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center text-sm font-semibold text-slate-400">
          Loading receipt…
        </div>
      }
    >
      <IndoorReceiptPage receiptId={receiptId} />
    </Suspense>
  )
}
