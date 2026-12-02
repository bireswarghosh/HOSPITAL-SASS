import { Suspense } from 'react'
import { IndoorReceiptPage } from '@/components/indoor-receipt/indoor-receipt-page'

/**
 * `/initialFormData?admId=<admission>` - create a money receipt for an
 * admission. This is what the admission list's "Receipt" action opens.
 */
export default function InitialFormDataNewPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center text-sm font-semibold text-slate-400">
          Loading admission…
        </div>
      }
    >
      <IndoorReceiptPage />
    </Suspense>
  )
}
