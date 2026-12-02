'use client'

/**
 * Tabbed discharge workspace for popups: certificate edit, discharge advice
 * (medicines + clinical entries + linked-record copy), and linked records
 * read-only. Everything stays mounted while switching tabs so unsaved edits
 * in one tab survive a look at another.
 *
 * The route pages (`edit`, `advice`) stay separate for deep links; this is
 * the one-click version used from the register popup.
 */

import { useState } from 'react'
import { History, Loader2, MessageCircle, PencilLine, Printer, X } from 'lucide-react'
import { useCertificate } from './_cert'
import { CertificateForm } from './_form'
import { AdviceEditor, LinkedRecords } from './[id]/advice/page'

type TabKey = 'edit' | 'advice' | 'linked'

export function DischargeWorkspace({
  disCerId,
  initialTab = 'edit',
  onClose,
  onSaved,
  onPrintPreview,
}: {
  disCerId: string
  initialTab?: TabKey
  onClose: () => void
  onSaved: (id: string) => void
  /** Print button in the header — opens the print preview instead of the print route. */
  onPrintPreview?: (id: string) => void
}) {
  const { cert, error, loading } = useCertificate(disCerId)
  const [tab, setTab] = useState<TabKey>(initialTab)

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
      </div>
    )
  }

  if (error || !cert) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center p-6">
        <div className="max-w-sm rounded-3xl bg-rose-50 px-5 py-4 text-center ring-1 ring-rose-200">
          <p className="mt-2 text-xs font-black text-rose-700">{error ?? 'Certificate not found'}</p>
          <button
            type="button"
            onClick={onClose}
            className="mt-3 rounded-xl bg-rose-600 px-3 py-1.5 text-[10px] font-black text-white"
          >
            Close
          </button>
        </div>
      </div>
    )
  }

  const emr = cert.emr ?? { diagnosis: [], complaints: [], pastHistory: [], investigations: [] }
  const adviceCount =
    (cert.medicines ?? []).length + emr.diagnosis.length + emr.complaints.length + emr.pastHistory.length + emr.investigations.length
  const linkedCount = (cert.related?.otherCertificates.length ?? 0) + (cert.related?.labCases.length ?? 0)

  const tabs: { key: TabKey; label: string; count?: number; icon: React.ReactNode }[] = [
    { key: 'edit', label: 'Edit certificate', icon: <PencilLine className="h-3.5 w-3.5" /> },
    { key: 'advice', label: 'Discharge advice', count: adviceCount, icon: <MessageCircle className="h-3.5 w-3.5" /> },
    { key: 'linked', label: 'Linked records', count: linkedCount, icon: <History className="h-3.5 w-3.5" /> },
  ]

  return (
    <div className="flex min-h-full flex-col gap-4">
      <div className="sticky top-0 z-10 -m-1 overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-900 p-2 text-white shadow-lg">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.4)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_80%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="absolute -right-8 -top-10 h-28 w-28 rounded-full bg-amber-400/25 blur-2xl" />
        </div>
        <div className="relative flex items-center gap-1.5">
          <span className="hidden font-mono text-[10px] font-black text-white/60 lg:inline">{disCerId}</span>
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-black transition-all ${
                tab === t.key
                  ? 'bg-white text-slate-900 shadow-md ring-1 ring-white/40'
                  : 'text-white/65 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className={tab === t.key ? 'text-amber-600' : 'text-white/50'}>{t.icon}</span>
              <span className="truncate">{t.label}</span>
              {t.count !== undefined ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-black tabular-nums ${
                    tab === t.key ? 'bg-amber-100 text-amber-700' : 'bg-white/15 text-white/70'
                  }`}
                >
                  {t.count}
                </span>
              ) : null}
            </button>
          ))}
          {onPrintPreview ? (
            <button
              type="button"
              onClick={() => onPrintPreview(disCerId)}
              title="Print preview of this certificate"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 text-[10px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            title="Close"
            className="shrink-0 rounded-xl bg-white/10 p-2 text-white transition-all hover:bg-white/25"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className={tab === 'edit' ? '' : 'hidden'}>
        <CertificateForm
          mode="edit"
          cert={cert}
          disCerId={disCerId}
          embedded
          onClose={onClose}
          onSaved={onSaved}
        />
      </div>
      <div className={tab === 'advice' ? '' : 'hidden'}>
        <AdviceEditor cert={cert} disCerId={disCerId} embedded />
      </div>
      <div className={tab === 'linked' ? '' : 'hidden'}>
        <LinkedRecords cert={cert} readOnly />
      </div>
    </div>
  )
}
