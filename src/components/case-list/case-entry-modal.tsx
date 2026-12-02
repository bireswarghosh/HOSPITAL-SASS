'use client'

/**
 * Read-only Case Entry popup used by the Case List "View" action.
 *
 * The legacy screen navigated to `/CaseEntry/:id/view`, which rendered the very
 * same form as Add and Edit inside a `mode === "view"` branch. This host keeps
 * that relationship - one form component, one code path - but presents it as a
 * popup instead of a route change, so the filtered list behind it stays intact.
 *
 * `CaseEntryForm` owns the read-only behaviour itself (`readOnly` disables the
 * form body through a single fieldset). This wrapper only provides the modal
 * chrome, the escape/backdrop dismissal and the escape hatch to the full page.
 */

import { useEffect } from 'react'
import { ExternalLink, X } from 'lucide-react'
import CaseEntryForm from '@/components/case-entry-form'

export function CaseEntryModal({ caseId, onClose }: { caseId: string; onClose: () => void }) {
  // Escape closes; the page behind must not scroll while the popup is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex h-[94dvh] w-[97vw] max-w-[1600px] flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2">
          <div className="min-w-0">
            <h2 className="truncate text-[13px] font-black text-slate-800">Case Entry · View</h2>
            <p className="truncate font-mono text-[10px] font-bold text-slate-400">
              {caseId} · read-only
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <a
              href={`/CaseEntry?caseId=${encodeURIComponent(caseId)}`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10.5px] font-black text-slate-600 transition hover:border-sky-300 hover:text-sky-700"
            >
              Open full page <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={onClose}
              title="Close"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2 sm:p-3">
          <CaseEntryForm editId={caseId} readOnly embedded onClose={onClose} />
        </div>
      </div>
    </div>
  )
}
