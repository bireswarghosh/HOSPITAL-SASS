'use client'

/**
 * `/discharge/[id]/print` - the discharge certificate as a letter
 * (legacy `DischargePrint.jsx`).
 *
 * Legacy's print page called `GET /admission/:id` with the *admission* id for
 * its medicine table, so a certificate printed with an admission that already
 * had `discertdtl` rows from another certificate showed the wrong drugs. The
 * lines here come from the certificate's own detail response.
 *
 * The page is laid out for A4 and prints through the browser, so there is no
 * server-side PDF renderer to keep in step with this markup.
 */

import { use } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, ArrowLeft, Printer } from 'lucide-react'
import { useCertificate } from '../../_cert'
import { DischargePrintSheet } from '../../_print-sheet'

/** Lines the certificate prints, dropping the empty ones legacy stored. */
function linesOf(value: unknown): string[] {
  return String(value ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

export default function DischargePrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const disCerId = decodeURIComponent(id)
  const router = useRouter()
  const { cert, error, loading } = useCertificate(disCerId)

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-amber-200 border-t-amber-500" />
      </div>
    )
  }

  if (error || !cert) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="max-w-sm rounded-3xl bg-rose-50 px-5 py-4 text-center ring-1 ring-rose-200">
          <AlertTriangle className="mx-auto h-5 w-5 text-rose-500" />
          <p className="mt-2 text-xs font-black text-rose-700">{error ?? 'Certificate not found'}</p>
        </div>
      </div>
    )
  }

  const medicines = (cert.medicines ?? []).filter((m) => (m.Medicine ?? '').trim() || (m.Type ?? '').trim())
  const emr = cert.emr ?? { diagnosis: [], complaints: [], pastHistory: [], investigations: [] }
  const emptyBlocks = [
    ['Significant findings', cert.significantFindings],
    ['Investigation results', cert.investigationResults],
    ['Condition at discharge', cert.conditionAtDischarge],
    ['Follow up', cert.followUp],
    ['Diagnosis', emr.diagnosis.join('\n')],
    ['Present complaints', emr.complaints.join('\n')],
    ['Past history', emr.pastHistory.join('\n')],
    ['Treatment done', emr.investigations.join('\n')],
    ['Medicines', medicines.map((m) => m.Medicine ?? m.Type ?? '').join('\n')],
  ].filter(([, v]) => linesOf(v).length === 0)

  return (
    <div className="min-h-full bg-slate-100 p-4 lg:p-6 print:bg-white print:p-0">
      {/* Screen-only toolbar */}
      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 print:hidden">
        <button
          type="button"
          onClick={() => router.push(`/discharge/${encodeURIComponent(disCerId)}`)}
          className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 text-[11px] font-black text-slate-600 shadow-sm transition-all hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to the summary
        </button>
        <div className="flex items-center gap-2">
          {emptyBlocks.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-2xl bg-amber-50 px-3 py-2 text-[10px] font-black text-amber-700 ring-1 ring-amber-200">
              <AlertTriangle className="h-3.5 w-3.5" />
              {emptyBlocks.length} section{emptyBlocks.length === 1 ? '' : 's'} will print blank:{' '}
              {emptyBlocks.map(([l]) => l).join(', ')}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 text-[11px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110"
          >
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
        </div>
      </div>

      <DischargePrintSheet disCerId={disCerId} />
    </div>
  )
}
