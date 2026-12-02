'use client'

/**
 * Inline "Cards & Loyalty Privileges" panel.
 *
 * The compact, embedded version of `CardRedemptionWidget` used inside forms
 * (the money-receipt popup, admission screens). It mirrors the legacy
 * `CardRedemptionWidget.jsx` bar: mobile lookup, linked-status line, a quick
 * loyalty enrol button, and an expandable drawer with the health-card and
 * loyalty details.
 *
 * Indoor receipts cannot carry a second discount - the admission's final bill
 * already processes card privileges - so this panel is informational there:
 * it shows what the patient holds and lets reception enrol them, while the
 * points for the payment are earned when the receipt is saved.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Loader2,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'

type HealthCard = {
  id: number
  card_number: string
  plan_name: string
  status: string
  is_expired: boolean
  expiry_date?: string | null
  opd_discount_percent: number
  ipd_service_discount_percent: number
  ipd_bed_discount_percent: number
  diagnostic_discount_percent: number
  pharmacy_discount_percent: number
  free_doctor_visits_remaining: number
  remaining_coverage_balance: number
  members: { id: number; member_name: string; relationship: string; phone_no?: string | null }[]
}

type Loyalty = {
  id: number
  card_number: string
  patient_name?: string
  current_points_balance: number
  lifetime_points_earned?: number
  current_tier?: string
  status?: string
  point_value_inr: number
  redeem_min_threshold: number
  redeem_max_discount_pct: number
  diagnostics_max_point_discount_pct: number
  is_enabled: boolean
}

const digits10 = (value: string) => String(value || '').replace(/\D/g, '').slice(-10)
const money = (n: number) =>
  `₹${(Number.isFinite(n) ? n : 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export default function CardPrivilegesInline({
  phone,
  patientName,
  amount = 0,
  disabled = false,
  defaultExpanded = false,
  context = 'IPD',
}: {
  phone: string
  patientName: string
  amount?: number
  disabled?: boolean
  defaultExpanded?: boolean
  /**
   * Where the panel is embedded. Indoor receipts cannot carry a second
   * discount, so the copy there says privileges are processed centrally. The
   * OPD Case Entry screen shows the same privileges but tells the user that the
   * OPD bill applies them.
   */
  context?: 'OPD' | 'IPD'
}) {
  const cleanPhone = digits10(phone)
  const [loading, setLoading] = useState(false)
  const [healthCard, setHealthCard] = useState<HealthCard | null>(null)
  const [loyalty, setLoyalty] = useState<Loyalty | null>(null)
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [enrolling, setEnrolling] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const cacheRef = useRef<Record<string, { healthCard: HealthCard | null; loyalty: Loyalty | null }>>({})

  const lookup = useCallback(async (value: string) => {
    const cached = cacheRef.current[value]
    if (cached) {
      setHealthCard(cached.healthCard)
      setLoyalty(cached.loyalty)
      return
    }
    setLoading(true)
    setError('')
    try {
      const j = await fetch(`/api/cards/lookup?phone=${value}`, { cache: 'no-store' }).then((r) => r.json())
      const data = {
        healthCard: (j.healthCard ?? null) as HealthCard | null,
        loyalty: (j.loyalty ?? null) as Loyalty | null,
      }
      cacheRef.current[value] = data
      setHealthCard(data.healthCard)
      setLoyalty(data.loyalty)
    } catch {
      setHealthCard(null)
      setLoyalty(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (cleanPhone.length !== 10) {
      // Clearing a stale card when the phone becomes unusable is a one-off sync.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHealthCard(null)
      setLoyalty(null)
      return
    }
    const t = setTimeout(() => void lookup(cleanPhone), 400)
    return () => clearTimeout(t)
  }, [cleanPhone, lookup])

  const enroll = async () => {
    if (cleanPhone.length !== 10 || enrolling) return
    setEnrolling(true)
    setError('')
    try {
      const j = await fetch('/api/v1/loyalty/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone_no: cleanPhone,
          patient_name: patientName || 'Privilege Patient',
          initial_points: 50,
        }),
      }).then((r) => r.json())
      if (!j.success) {
        if (String(j.message ?? '').toLowerCase().includes('already')) {
          delete cacheRef.current[cleanPhone]
          await lookup(cleanPhone)
          return
        }
        throw new Error(j.message || 'Could not enrol in loyalty')
      }
      setNotice(j.message || 'Enrolled in the loyalty programme — 50 welcome points added.')
      delete cacheRef.current[cleanPhone]
      await lookup(cleanPhone)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not enrol in loyalty')
    } finally {
      setEnrolling(false)
    }
  }

  // No usable mobile number: nothing to look up.
  if (cleanPhone.length !== 10) return null

  const hasCards = Boolean(healthCard || loyalty)
  const points = Math.floor(Number(loyalty?.current_points_balance ?? 0))
  const pointValue = Number(loyalty?.point_value_inr) || 1
  const ipdPct = healthCard
    ? healthCard.ipd_service_discount_percent || healthCard.ipd_bed_discount_percent
    : 0

  const statusLine = loading
    ? 'Checking card…'
    : healthCard
      ? `${healthCard.plan_name}${loyalty ? ` · ${points} pts` : ''}`
      : loyalty
        ? `${points} pts · ${loyalty.current_tier ?? 'SILVER'} tier`
        : 'No card linked'

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Bar */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        title={statusLine}
        onClick={() => setExpanded((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setExpanded((v) => !v)
          }
        }}
        className={`flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-2.5 text-left transition ${
          hasCards
            ? 'bg-gradient-to-r from-slate-900 via-slate-900 to-blue-950 text-white'
            : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
              hasCards ? 'bg-white/15 text-blue-200' : 'bg-white text-fuchsia-600 ring-1 ring-slate-200'
            }`}
          >
            <CreditCard className="h-4 w-4" />
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className={`text-[12px] font-black tracking-tight ${hasCards ? 'text-blue-100' : 'text-slate-800'}`}>
                Cards &amp; Loyalty Privileges
              </span>
              {hasCards && (
                <span className="rounded-full bg-amber-400 px-1.5 py-px text-[8.5px] font-black text-amber-950">
                  ACTIVE
                </span>
              )}
              {loading && <Loader2 className="h-3 w-3 animate-spin text-blue-300" />}
            </span>
            <span className={`block truncate text-[10.5px] font-semibold ${hasCards ? 'text-slate-300' : 'text-slate-500'}`}>
              Mobile {cleanPhone}
              {healthCard && <> · {healthCard.plan_name}</>}
              {loyalty && <> · {points} pts ({money(points * pointValue)})</>}
              {!hasCards && !loading && <> — No card linked</>}
            </span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {!hasCards && !loading && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                if (!disabled) void enroll()
              }}
              disabled={disabled || enrolling}
              className="inline-flex h-6 items-center gap-1 rounded-md bg-gradient-to-r from-fuchsia-500 to-pink-600 px-2 text-[10px] font-black text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
            >
              {enrolling ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Sparkles className="h-2.5 w-2.5" />}
              {enrolling ? 'Enrolling…' : '+ Enroll in Loyalty'}
            </button>
          )}
          <span
            className={`inline-flex h-6 items-center gap-0.5 rounded-md border px-2 text-[10px] font-black ${
              hasCards
                ? 'border-white/25 text-white/90'
                : 'border-slate-300 text-slate-600'
            }`}
          >
            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            {expanded ? 'Hide Options' : 'Show Options'}
          </span>
        </span>
      </div>

      {/* Drawer */}
      {expanded && (
        <div className="space-y-2.5 border-t border-slate-100 p-3">
          <p className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[10.5px] font-semibold leading-relaxed text-amber-800">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {context === 'OPD' ? (
                <>
                  <b>Outdoor case:</b> card privileges are applied on the OPD bill. This panel shows what the patient
                  holds and lets reception enrol them, so the counter can see the benefit before billing.
                </>
              ) : (
                <>
                  <b>Indoor admission:</b> duplicate discounts are locked here. Card privileges are processed centrally
                  in the indoor final bill; this panel only shows privileges and enrols patients.
                </>
              )}
            </span>
          </p>

          {notice && (
            <p className="flex items-start gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[10.5px] font-bold text-emerald-700">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {notice}
            </p>
          )}
          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[10.5px] font-bold text-rose-700">
              {error}
            </p>
          )}

          {!hasCards && !loading && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
              <p className="text-[10.5px] font-semibold text-slate-500">
                No active loyalty card or health card on this mobile. Enrol now; the patient earns points for this
                receipt.
              </p>
              <button
                type="button"
                onClick={() => void enroll()}
                disabled={disabled || enrolling}
                className="inline-flex items-center gap-1 rounded-lg border border-fuchsia-300 bg-white px-2.5 py-1 text-[10px] font-black text-fuchsia-700 transition hover:bg-fuchsia-50 disabled:opacity-60"
              >
                {enrolling ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                Quick enrol (+50 pts)
              </button>
            </div>
          )}

          {healthCard && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5 text-[11.5px] font-black text-slate-800">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-600" /> Health card
                  <span className="rounded-full bg-white px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-600 ring-1 ring-slate-200">
                    {healthCard.card_number}
                  </span>
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase ${
                    healthCard.is_expired || healthCard.status !== 'ACTIVE'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {healthCard.is_expired ? 'Expired' : healthCard.status}
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10.5px] font-semibold text-slate-600">
                <span className="truncate">
                  Plan: <b className="text-slate-800">{healthCard.plan_name}</b>
                </span>
                <span>
                  IPD benefit: <b className="text-slate-800">{ipdPct}%</b>
                </span>
                <span>
                  OPD: <b className="text-slate-800">{healthCard.opd_discount_percent}%</b>
                </span>
                <span>
                  Diagnostics: <b className="text-slate-800">{healthCard.diagnostic_discount_percent}%</b>
                </span>
                <span>
                  Free visits: <b className="text-slate-800">{healthCard.free_doctor_visits_remaining}</b>
                </span>
                <span>
                  Coverage left: <b className="text-slate-800">{money(healthCard.remaining_coverage_balance)}</b>
                </span>
              </div>
              {healthCard.members.length > 0 && (
                <div className="mt-2 rounded-lg bg-white/70 px-2 py-1.5 ring-1 ring-amber-100">
                  <p className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wide text-amber-700">
                    <Users className="h-3 w-3" /> Members
                  </p>
                  <p className="mt-0.5 text-[10.5px] font-semibold text-slate-600">
                    {healthCard.members.map((m) => `${m.member_name} (${m.relationship})`).join(' · ')}
                  </p>
                </div>
              )}
            </div>
          )}

          {loyalty && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5 text-[11.5px] font-black text-slate-800">
                  <Sparkles className="h-3.5 w-3.5 text-sky-600" /> Loyalty
                  <span className="rounded-full bg-white px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-600 ring-1 ring-slate-200">
                    {loyalty.card_number}
                  </span>
                </span>
                <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                  {loyalty.current_tier ?? 'SILVER'}
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10.5px] font-semibold text-slate-600">
                <span>
                  Points: <b className="text-slate-800">{points}</b>
                </span>
                <span>
                  1 pt = <b className="text-slate-800">{money(pointValue)}</b>
                </span>
                <span>
                  Worth: <b className="text-slate-800">{money(points * pointValue)}</b>
                </span>
                <span>
                  Lifetime: <b className="text-slate-800">{loyalty.lifetime_points_earned ?? 0} pts</b>
                </span>
              </div>
              {!loyalty.is_enabled && (
                <p className="mt-1.5 rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-500">
                  Loyalty redemption is disabled in Loyalty Settings.
                </p>
              )}
            </div>
          )}

          <p className="text-[9.5px] font-semibold text-slate-400">
            {context === 'OPD'
              ? 'Points for this case are credited automatically when the OPD bill is saved'
              : 'Points for this payment are credited automatically when the receipt is saved'}
            {amount > 0 ? ` (${money(amount)})` : ''}.
          </p>
        </div>
      )}
    </div>
  )
}
