'use client'

/**
 * The discharge certificate letter, shared by the `/discharge/[id]/print`
 * route page and the print-preview popup on the `/discharge` register.
 *
 * Legacy's print page called `GET /admission/:id` with the *admission* id for
 * its medicine table, so a certificate printed with an admission that already
 * had `discertdtl` rows from another certificate showed the wrong drugs. The
 * lines here come from the certificate's own detail response.
 *
 * The sheet is laid out for A4 and prints through the browser, so there is no
 * server-side PDF renderer to keep in step with this markup.
 */

import { useEffect, useState } from 'react'
import JsBarcode from 'jsbarcode'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { dischargeTypeLabel } from '@/lib/discharge'
import { useCertificate } from './_cert'

/** Lines the certificate prints, dropping the empty ones legacy stored. */
function linesOf(value: unknown): string[] {
  return String(value ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

export function DischargePrintSheet({ disCerId }: { disCerId: string }) {
  const { cert, error, loading } = useCertificate(disCerId)

  // Hospital letterhead (same source as the due-details A4 sheet).
  const [hospital, setHospital] = useState({ name: 'LORDS HEALTH CARE', address: '', contact: '' })
  useEffect(() => {
    ;(async () => {
      try {
        const j = await (await fetch('/api/hospital-settings', { cache: 'no-store' })).json()
        if (j?.success && j.data) {
          setHospital({
            name: j.data.hospitalName || 'LORDS HEALTH CARE',
            address: String(j.data.address ?? '').replace(/\s*\n\s*/g, ', '),
            contact: [j.data.phone, j.data.email, j.data.website].filter(Boolean).join('  |  '),
          })
        }
      } catch {
        // Letterhead falls back to the defaults above.
      }
    })()
  }, [])

  // Admission barcode `A-<AdmitionId>`, as on the legacy certificate.
  const [barUrl, setBarUrl] = useState('')
  const admitionId = cert?.AdmitionId ?? ''
  useEffect(() => {
    if (!admitionId) return
    try {
      const canvas = document.createElement('canvas')
      JsBarcode(canvas, `A-${admitionId}`, {
        format: 'CODE128',
        width: 2,
        height: 40,
        displayValue: true,
        fontSize: 10,
      })
      setBarUrl(canvas.toDataURL('image/png'))
    } catch {
      setBarUrl('')
    }
  }, [admitionId])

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
          <AlertTriangle className="mx-auto h-5 w-5 text-rose-500" />
          <p className="mt-2 text-xs font-black text-rose-700">{error ?? 'Certificate not found'}</p>
        </div>
      </div>
    )
  }

  const medicines = (cert.medicines ?? []).filter((m) => (m.Medicine ?? '').trim() || (m.Type ?? '').trim())
  const printed = (cert.DisCerDate ?? '').slice(0, 10).split('-').reverse().join('/')
  const printedBy =
    (typeof window !== 'undefined' && window.localStorage.getItem('username')) || 'Admin'
  const address = [cert.Add1, cert.Add2, cert.Add3].filter((a) => String(a ?? '').trim()).join(', ')
  const emr = cert.emr ?? { diagnosis: [], complaints: [], pastHistory: [], investigations: [] }
  const medTitle = Number(cert.DiscType) === 4 ? 'On Going Medicine' : 'Medicines on discharge'
  // Fallback: when this certificate's own lists are empty, show what is on
  // file for the same admission — another certificate's blocks, or the lab
  // tests ordered on its diagnostic cases.
  type EmrKey = 'diagnosis' | 'complaints' | 'pastHistory' | 'investigations'
  const rel = cert.related
  const pickSrc = (key: EmrKey) =>
    rel?.otherCertificates.find((c) => (c.emr[key] ?? []).length > 0)
  const labTests = (rel?.labCases ?? []).flatMap((c) =>
    c.tests.map((t) => `${t} — ${c.caseNo ?? c.caseId}${c.caseDate ? ` · ${c.caseDate}` : ''}`)
  )
  const shown: Record<EmrKey, string[]> = {
    diagnosis: emr.diagnosis.length > 0 ? emr.diagnosis : (pickSrc('diagnosis')?.emr.diagnosis ?? []),
    complaints: emr.complaints.length > 0 ? emr.complaints : (pickSrc('complaints')?.emr.complaints ?? []),
    pastHistory: emr.pastHistory.length > 0 ? emr.pastHistory : (pickSrc('pastHistory')?.emr.pastHistory ?? []),
    investigations:
      emr.investigations.length > 0
        ? emr.investigations
        : labTests.length > 0
          ? labTests
          : (pickSrc('investigations')?.emr.investigations ?? []),
  }
  const shownFrom = (key: EmrKey): string | undefined => {
    if ((emr[key] ?? []).length > 0) return undefined
    if (key === 'investigations' && labTests.length > 0) return 'ordered in lab'
    const src = pickSrc(key)
    return src ? `from ${src.disCerNo ?? src.disCerId}` : undefined
  }

  return (
    <article className="mx-auto min-h-[297mm] w-full max-w-[210mm] bg-white p-[14mm] text-[11px] leading-relaxed text-slate-900 shadow-[0_30px_80px_-40px_rgba(15,23,42,0.45)] print:min-h-0 print:max-w-none print:p-0 print:shadow-none">
      <header className="border-b-2 border-slate-900 pb-2">
        <div className="flex items-center justify-between gap-4">
          <img src="/assets/lords.png" alt="" className="h-12 w-12 shrink-0 object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
          <div className="min-w-0 flex-1 text-center">
            <p className="text-[15px] font-black uppercase tracking-wide">{hospital.name}</p>
            {hospital.address ? <p className="text-[8.5px] font-semibold text-slate-600">{hospital.address}</p> : null}
            {hospital.contact ? <p className="text-[8.5px] font-semibold text-slate-600">{hospital.contact}</p> : null}
          </div>
          {barUrl ? (
            <img src={barUrl} alt={`A-${cert.AdmitionId ?? ''}`} className="h-12 shrink-0 object-contain" />
          ) : (
            <span className="w-12 shrink-0" />
          )}
        </div>
        <h1 className="mt-1.5 text-center text-lg font-black uppercase tracking-[0.2em]">Discharge Summary &amp; Certificate</h1>
        <p className="mt-0.5 text-center font-mono text-[10px] font-bold">
          {cert.DisCerNo ?? cert.DisCerId}
        </p>
        {dischargeTypeLabel(cert.DiscType) ? (
          <p className="text-center text-[10px] font-black uppercase tracking-[0.2em] text-slate-600">
            {dischargeTypeLabel(cert.DiscType)}
          </p>
        ) : null}
      </header>

      <section className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1">
        <Row label="Patient" value={cert.PatientName ?? ''} strong />
        <Row label="Discharge date" value={printed || '-'} />
        <Row
          label="Age / Sex"
          value={`${cert.Age ?? '-'} ${cert.AgeType ?? ''} / ${String(cert.Sex ?? '-').toUpperCase()}`}
        />
        <Row label="Discharge time" value={cert.DisCerTime ?? '-'} />
        <Row label="Admission no" value={cert.AdmitionId ?? '-'} mono />
        <Row label="Admission date" value={(cert.AdmitionDate ?? '').slice(0, 10).split('-').reverse().join('/') || '-'} />
        <Row label="Admission time" value={cert.AdmitionTime ?? '-'} />
        <Row label="Consultant" value={cert.primaryDoctor || '-'} />
        <Row label="Bed" value={cert.Bed ?? '-'} />
        <Row label="Department" value={cert.DepartmentName ?? '-'} />
        <Row label="Referring doctor" value={cert.referringDoctor || '-'} />
        <Row label="Contact" value={cert.PhoneNo ?? '-'} mono />
      </section>

      {address ? (
        <p className="mt-1.5 text-[10px] font-semibold text-slate-600">
          <span className="text-[9px] font-black uppercase tracking-wider text-slate-500">Address: </span>
          {address}
        </p>
      ) : null}

      {cert.Remarks ? (
        <p className="mt-2 border-l-2 border-slate-300 pl-2 italic">{cert.Remarks}</p>
      ) : null}

      <EmrBlock title="Diagnosis" items={shown.diagnosis} source={shownFrom('diagnosis')} />
      <EmrBlock title="Present complaints" items={shown.complaints} source={shownFrom('complaints')} />
      <EmrBlock title="Past history" items={shown.pastHistory} source={shownFrom('pastHistory')} />
      <Block title="Significant findings" value={cert.significantFindings} />
      <Block title="Investigation results" value={cert.investigationResults} />
      <EmrBlock title="Treatment done" items={shown.investigations} source={shownFrom('investigations')} />

      <section className="mt-3">
        <h2 className="mb-1 text-[10px] font-black uppercase tracking-[0.14em]">{medTitle}</h2>
        {medicines.length === 0 ? (
          <p className="italic text-slate-400">No medicines recorded.</p>
        ) : (
          <table className="w-full border-collapse text-[10px]">
            <thead>
              <tr className="border-y border-slate-300 text-left">
                <th className="w-8 py-1 pr-2 font-black">#</th>
                <th className="py-1 pr-2 font-black">Medicine</th>
                <th className="w-20 py-1 pr-2 font-black">Dose</th>
                <th className="w-20 py-1 pr-2 font-black">Unit</th>
                <th className="w-14 py-1 font-black">Days</th>
              </tr>
            </thead>
            <tbody>
              {medicines.map((m, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="py-1 pr-2 font-bold">{i + 1}</td>
                  <td className="py-1 pr-2">
                    {m.Type ? `${m.Type} - ` : ''}
                    {m.Medicine ?? ''}
                  </td>
                  <td className="py-1 pr-2">{m.dose ?? ''}</td>
                  <td className="py-1 pr-2">{m.unit ?? ''}</td>
                  <td className="py-1">{m.days ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <Block title="Condition at discharge" value={cert.conditionAtDischarge} />
      <Block title="Follow up and instructions" value={cert.followUp} />

      <section className="mt-6 flex items-end justify-between gap-8">
        <div className="flex-1 text-[10px] text-slate-500">
          <p>
            Registration: <span className="font-mono">{cert.registrationId ?? `D-${cert.DisCerId}`}</span>
          </p>
          <p className="mt-1">This is a computer generated certificate and is valid without a signature.</p>
          <p className="mt-1">Printed by <span className="font-mono">{printedBy}</span> · {new Date().toLocaleString('en-IN')}</p>
        </div>
        <div className="w-56 text-center">
          <div className="h-10 border-b border-slate-400" />
          <p className="mt-1 text-[10px] font-black">{cert.primaryDoctor || 'Consultant'}</p>
          <p className="text-[9px] text-slate-500">Signature</p>
        </div>
      </section>
    </article>
  )
}

function Row({ label, value, strong, mono }: { label: string; value: string; strong?: boolean; mono?: boolean }) {
  return (
    <p className="flex gap-2">
      <span className="w-28 shrink-0 text-[9px] font-black uppercase tracking-wider text-slate-500">{label}</span>
      <span className={`min-w-0 flex-1 ${strong ? 'font-black' : 'font-semibold'} ${mono ? 'font-mono' : ''}`}>
        {value || '-'}
      </span>
    </p>
  )
}

function Block({ title, value }: { title: string; value: unknown }) {
  const lines = linesOf(value)
  return (
    <section className="mt-3">
      <h2 className="mb-1 text-[10px] font-black uppercase tracking-[0.14em]">{title}</h2>
      {lines.length === 0 ? (
        <p className="italic text-slate-400">Not recorded.</p>
      ) : (
        <ol className="list-decimal space-y-0.5 pl-5">
          {lines.map((l, i) => (
            <li key={i} className="whitespace-pre-wrap">
              {l.replace(/^\s*\d+\.\s*/, '')}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** Bulleted EMR lists (diagnosis / complaints / past history / treatment). */
function EmrBlock({ title, items, source }: { title: string; items: string[]; source?: string }) {
  const rows = (items ?? []).map((s) => String(s ?? '').trim()).filter(Boolean)
  return (
    <section className="mt-3">
      <h2 className="mb-1 text-[10px] font-black uppercase tracking-[0.14em]">
        {title}
        {source ? <span className="ml-1 normal-case tracking-normal text-slate-400">· {source}</span> : null}
      </h2>
      {rows.length === 0 ? (
        <p className="italic text-slate-400">Not recorded.</p>
      ) : (
        <ol className="list-decimal space-y-0.5 pl-5">
          {rows.map((l, i) => (
            <li key={i} className="whitespace-pre-wrap">
              {l.replace(/^\s*\d+\.\s*/, '')}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
