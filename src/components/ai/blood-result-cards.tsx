'use client'

import { useState } from 'react'
import {
  CheckCircle2,
  AlertCircle,
  Clock,
  Droplets,
  FileDown,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Share2,
} from 'lucide-react'
import {
  downloadBloodStockPdf,
  openBankOnWhatsApp,
  shareBloodStockOnWhatsApp,
  type BloodShareBank,
} from '@/lib/blood-share'

export default function BloodResultCards({
  banks,
  groupLabel,
}: {
  banks: BloodShareBank[]
  groupLabel: string
}) {
  const [busy, setBusy] = useState<'pdf' | 'share' | null>(null)
  const [note, setNote] = useState('')
  const available = banks.filter((b) => b.available).length

  const onPdf = async () => {
    setBusy('pdf')
    setNote('')
    try {
      await downloadBloodStockPdf(banks, groupLabel)
      setNote('PDF downloaded.')
    } catch {
      setNote('Could not build the PDF. Try again.')
    } finally {
      setBusy(null)
    }
  }

  const onShare = async () => {
    setBusy('share')
    setNote('')
    try {
      const how = await shareBloodStockOnWhatsApp(banks, groupLabel)
      setNote(
        how === 'shared'
          ? 'Share sheet opened — pick WhatsApp to send the PDF.'
          : 'PDF downloaded — WhatsApp opened with the summary text; attach the PDF in chat.'
      )
    } catch {
      setNote('Sharing was cancelled.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-50 to-red-50 p-3 ring-1 ring-inset ring-rose-100">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white shadow">
          <Droplets className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-black text-slate-900">
            {available} of {banks.length} banks report {groupLabel} stock
          </p>
          <p className="text-[10px] text-slate-500">eRaktKosh · live · always call before travelling</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => void onPdf()}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[11px] font-black text-rose-700 shadow-sm ring-1 ring-rose-200 transition hover:bg-rose-50 disabled:opacity-50"
          >
            {busy === 'pdf' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
            PDF
          </button>
          <button
            type="button"
            onClick={() => void onShare()}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-3 py-2 text-[11px] font-black text-white shadow transition hover:brightness-110 disabled:opacity-50"
          >
            {busy === 'share' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Share2 className="h-3.5 w-3.5" />}
            WhatsApp PDF
          </button>
        </div>
      </div>
      {note ? <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-100">{note}</p> : null}

      <div className="grid gap-2.5 md:grid-cols-2">
        {banks.map((bank, i) => (
          <article
            key={`${bank.name}-${i}`}
            className={`relative flex flex-col overflow-hidden rounded-2xl border bg-white p-3 shadow-sm transition hover:shadow-md ${
              bank.available ? 'border-emerald-200' : 'border-slate-200'
            }`}
          >
            <span
              aria-hidden
              className={`absolute inset-x-0 top-0 h-1 ${
                bank.available
                  ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
                  : 'bg-gradient-to-r from-slate-200 to-slate-300'
              }`}
            />
            <div className="flex items-start justify-between gap-2">
              <h3 className="line-clamp-2 min-w-0 flex-1 pt-1 text-[12px] font-black leading-snug text-slate-900">
                {bank.name}
              </h3>
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wide ${
                  bank.available ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                }`}
              >
                {bank.available ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                {bank.available ? 'Available' : 'Check'}
              </span>
            </div>
            <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-slate-500">{bank.availabilityText}</p>
            {bank.address ? (
              <p className="mt-1 flex items-start gap-1 text-[10px] text-slate-400">
                <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-rose-400" />
                <span className="line-clamp-2">{bank.address}</span>
              </p>
            ) : null}
            {bank.updatedAt ? (
              <p className="mt-1 flex items-center gap-1 text-[9px] text-slate-400">
                <Clock className="h-3 w-3" /> {bank.updatedAt}
              </p>
            ) : null}
            <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-dashed border-slate-100 pt-2.5">
              {bank.phone ? (
                <a
                  href={`tel:${bank.phone.replace(/\s+/g, '')}`}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-2.5 py-2 text-[11px] font-black text-white shadow-sm transition hover:brightness-110"
                >
                  <Phone className="h-3.5 w-3.5" /> {bank.phone}
                </a>
              ) : (
                <span className="inline-flex flex-1 items-center justify-center rounded-xl bg-slate-100 px-2.5 py-2 text-[10px] font-bold text-slate-400">
                  No phone listed
                </span>
              )}
              <button
                type="button"
                onClick={() => openBankOnWhatsApp(bank, groupLabel)}
                title="Share this bank on WhatsApp"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-2 text-[11px] font-black text-white shadow-sm transition hover:brightness-110"
              >
                <MessageCircle className="h-3.5 w-3.5" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
