'use client'

/**
 * `/discharge/[id]` - the certificate summary route (deep-linkable).
 *
 * Renders the shared `DischargeSummary` tabbed panel; the same panel opens
 * as a popup from the `/discharge` register.
 */

import { use } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { DischargeSummary } from '../_summary'

export default function DischargeViewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const disCerId = decodeURIComponent(id)

  return (
    <div className="flex min-h-full flex-col gap-4 p-4 lg:p-6">
      <Link
        href="/discharge"
        className="inline-flex w-fit items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-[11px] font-black text-slate-600 shadow-sm transition-all hover:bg-slate-50"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to the register
      </Link>
      <DischargeSummary disCerId={disCerId} />
    </div>
  )
}
