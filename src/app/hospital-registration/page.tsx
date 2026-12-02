'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  ShieldCheck,
  CalendarCheck,
  PhoneCall,
  BadgeCheck,
} from 'lucide-react'

/**
 * Public hospital onboarding form: `GET /hospital-registration`.
 *
 * HealthRay "Book a free demo" style: light page, pitch panel on the left,
 * compact white form card on the right. Every field the verification API
 * needs is kept (same keys as before), plus a consent checkbox. Submits to
 * `POST /api/public/hospital-registration`. Includes a honeypot `website`
 * field that bots fill and humans never see.
 */

const BUSINESS_TYPES = [
  'Hospital Management Software (HMS)',
  'Clinic Management Software (CMS)',
  'Polyclinic Management Software',
  'Laboratory Management Software (LIMS)',
  'Pharmacy Management Software',
  'Medical College & Hospital',
  'Channel Partner / Consultant',
  'Other',
]

const SPECIALITIES = [
  'Multi-Specialty',
  'General / Family Practice',
  'Cardiology',
  'Orthopedics & Podiatry',
  'Gastroenterology',
  'Gynecology (OB/GYN)',
  'Pediatrics',
  'Urology',
  'Pulmonology',
  'Nephrology',
  'Laboratory / Pathology',
  'Other',
]

type Form = Record<string, string>

const initial: Form = {
  hospital_name: '',
  business_type: '',
  speciality: '',
  no_of_beds: '',
  contact_name: '',
  contact_email: '',
  contact_phone: '',
  notes: '',
  website: '',
}

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:font-normal placeholder:text-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-100'

const labelClass =
  'mb-1 block text-xs font-semibold text-slate-700'

function TextField({
  id,
  label,
  value,
  onChange,
  required,
  ...rest
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  required?: boolean
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label} {required ? <span className="text-blue-700">*</span> : null}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
        {...rest}
      />
    </div>
  )
}

export default function HospitalRegistrationPage() {
  const [form, setForm] = useState<Form>(initial)
  const [consent, setConsent] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [reference, setReference] = useState<string | null>(null)

  function set(key: string, value: string) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!consent) {
      setError('Please tick the consent box so our team can contact you for verification.')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/public/hospital-registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          hospital_type: form.business_type || 'private',
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) throw new Error(data?.message ?? 'Could not submit registration')
      setReference(typeof data.reference === 'string' ? data.reference : null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit registration')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-blue-50 via-white to-slate-100">
      {/* top strip */}
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <span className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-blue-500 text-white shadow-md shadow-blue-600/30">
              <Building2 size={18} aria-hidden />
            </span>
            <span className="text-sm font-black tracking-tight text-slate-900">
              Appstromed <span className="font-semibold text-slate-400">· Hospital onboarding</span>
            </span>
          </span>
          <Link href="/login" className="text-xs font-semibold text-blue-700 hover:underline">
            Already onboard? Sign in →
          </Link>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-5xl items-start gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_500px] lg:py-12">
        {/* pitch panel */}
        <div className="pt-1 lg:pt-6">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-blue-700/10 px-3 py-1 text-[11px] font-black tracking-widest text-blue-800 uppercase">
            <CalendarCheck size={13} aria-hidden /> Book a free demo
          </p>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
            See your hospital running on Appstromed
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
            Fill the short form and our team replies within one business day with a
            free walkthrough on your own workflows — OPD, billing, pharmacy and reports.
          </p>

          <ul className="mt-6 space-y-3">
            {[
              { Icon: ClipboardList, title: 'You submit the form', text: 'Takes two minutes — no payment, no commitment.' },
              { Icon: PhoneCall, title: 'We call you back', text: 'Verification call plus a demo on your departments.' },
              { Icon: BadgeCheck, title: 'You get a sign-in', text: 'Approved hospitals receive login + subscription.' },
            ].map(({ Icon, title, text }) => (
              <li key={title} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700/10 text-blue-700">
                  <Icon size={17} aria-hidden />
                </span>
                <span>
                  <span className="block text-[13px] font-black text-slate-900">{title}</span>
                  <span className="block text-xs text-slate-500">{text}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-500">
            <span className="flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-emerald-600" aria-hidden /> Free review, no payment now
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-emerald-600" aria-hidden /> Data migration included
            </span>
          </div>
        </div>

        {/* form card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_24px_60px_-24px_rgba(30,64,175,0.35)]">
          <div className="border-b border-slate-100 bg-gradient-to-r from-blue-800 to-blue-600 px-4 py-3">
            <h2 className="text-base font-black tracking-tight text-white">Book a free demo</h2>
            <p className="mt-0.5 text-[11px] font-medium text-blue-100">
              Our team replies within one business day.
            </p>
          </div>

          {reference ? (
            <div className="px-5 py-10 text-center">
              <CheckCircle2 size={44} className="mx-auto text-emerald-500" aria-hidden />
              <h3 className="mt-4 text-lg font-black text-slate-900">Demo request received</h3>
              <p className="mx-auto mt-2 max-w-xs text-[13px] leading-relaxed text-slate-500">
                Our platform team will call you back with a demo login. Keep this reference for any follow-up.
              </p>
              <p className="mx-auto mt-4 inline-block rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-sm font-black tracking-wider text-emerald-700">
                {reference}
              </p>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => {
                    setForm(initial)
                    setConsent(false)
                    setReference(null)
                  }}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Request another demo
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-2.5 px-4 py-4">
              <TextField
                id="contact_name"
                label="Full name"
                value={form.contact_name}
                onChange={(v) => set('contact_name', v)}
                placeholder="e.g. Dr. A. Sharma"
                required
                maxLength={255}
                autoComplete="name"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <TextField
                  id="contact_phone"
                  label="Mobile number"
                  value={form.contact_phone}
                  onChange={(v) => set('contact_phone', v)}
                  placeholder="+91 …"
                  type="tel"
                  required
                  maxLength={20}
                  autoComplete="tel"
                />
                <TextField
                  id="contact_email"
                  label="Work email"
                  value={form.contact_email}
                  onChange={(v) => set('contact_email', v)}
                  placeholder="you@example.com"
                  type="email"
                  required
                  maxLength={255}
                  autoComplete="email"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <TextField
                    id="hospital_name"
                    label="Hospital / clinic name"
                    value={form.hospital_name}
                    onChange={(v) => set('hospital_name', v)}
                    placeholder="e.g. City Care Hospital"
                    required
                    maxLength={255}
                    autoComplete="organization"
                  />
                </div>
                <TextField
                  id="no_of_beds"
                  label="No. of beds"
                  value={form.no_of_beds}
                  onChange={(v) => set('no_of_beds', v)}
                  placeholder="e.g. 50"
                  type="number"
                  min={0}
                  inputMode="numeric"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="business_type" className={labelClass}>
                    Business type <span className="text-blue-700">*</span>
                  </label>
                  <select
                    id="business_type"
                    value={form.business_type}
                    onChange={(e) => set('business_type', e.target.value)}
                    className={`${inputClass} appearance-none`}
                    required
                  >
                    <option value="">Your Business</option>
                    {BUSINESS_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="speciality" className={labelClass}>
                    Speciality <span className="text-blue-700">*</span>
                  </label>
                  <select
                    id="speciality"
                    value={form.speciality}
                    onChange={(e) => set('speciality', e.target.value)}
                    className={`${inputClass} appearance-none`}
                    required
                  >
                    <option value="">Your Speciality</option>
                    {SPECIALITIES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="notes" className={labelClass}>
                  Anything we should know? <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <textarea
                  id="notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => set('notes', e.target.value)}
                  placeholder="Departments, go-live date, current software…"
                  maxLength={1000}
                  className={`${inputClass} resize-none`}
                />
              </div>

              {/* honeypot */}
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={form.website}
                onChange={(e) => set('website', e.target.value)}
                className="hidden"
                aria-hidden
              />

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-blue-700"
                />
                <span>
                  I agree to be contacted for verification. <span className="text-blue-700">*</span>
                </span>
              </label>

              {error ? (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-gradient-to-r from-blue-800 to-blue-600 py-3 text-sm font-black text-white shadow-lg shadow-blue-600/30 transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
              >
                {saving ? 'Submitting…' : 'Book free demo'}
              </button>
              <p className="text-center text-[11px] leading-relaxed text-slate-400">
                No spam. Your details are used only to arrange the demo.
              </p>
            </form>
          )}
        </div>
      </main>
    </div>
  )
}
