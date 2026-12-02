'use client'

/**
 * "Cards & Loyalty Privileges" floating button for the OPD bill drawer.
 *
 * Port of `FRONTEND/src/components/cards/CardRedemptionWidget.jsx`, presented
 * as a floating action button (bottom-right) that opens a popover:
 * - the button shows the linked status (loyalty points, "HC" for a health
 *   card, or an alert when nothing is linked),
 * - the popover offers a health-card discount or loyalty-points redemption
 *   (never both), plus a quick-enrol button when the patient has neither,
 * - the chosen discount is reported to the parent so it lands in `DiscAmt`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  X,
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

export type CardMeta = {
  type: 'HEALTH_CARD' | 'LOYALTY'
  card_number: string
  health_card_id?: number
  loyalty_account_id?: number
  member_id?: number | null
  use_free_visit?: boolean
  points_redeemed?: number
  discount_amount: number
  plan_name?: string
}

type Props = {
  phone: string
  patientName: string
  billAmount: number
  department?: 'OPD' | 'IPD' | 'DIAGNOSTIC'
  disabled?: boolean
  /** Absolute card discount currently reflected in the parent's DiscAmt. */
  appliedDiscount?: number
  onApplyDiscount: (discount: number, meta: CardMeta | null) => void
}

const digits10 = (value: string) => String(value || '').replace(/\D/g, '').slice(-10)
const money = (n: number) =>
  `₹${(Number.isFinite(n) ? n : 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export default function CardRedemptionWidget({
  phone,
  patientName,
  billAmount,
  department = 'OPD',
  disabled = false,
  appliedDiscount = 0,
  onApplyDiscount,
}: Props) {
  const [loading, setLoading] = useState(false)
  const [healthCard, setHealthCard] = useState<HealthCard | null>(null)
  const [loyalty, setLoyalty] = useState<Loyalty | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [selected, setSelected] = useState<'NONE' | 'HEALTH_CARD' | 'LOYALTY'>(
    appliedDiscount > 0 ? 'HEALTH_CARD' : 'NONE'
  )
  const [memberId, setMemberId] = useState('')
  const [useFreeVisit, setUseFreeVisit] = useState(false)
  const [pointsInput, setPointsInput] = useState('')
  const [enrolling, setEnrolling] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const cacheRef = useRef<Record<string, { healthCard: HealthCard | null; loyalty: Loyalty | null }>>({})
  const cleanPhone = digits10(phone)

  const lookup = useCallback(async (value: string) => {
    if (value.length !== 10) {
      setHealthCard(null)
      setLoyalty(null)
      return
    }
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
      // Clearing the cached card when the phone becomes invalid is a one-off sync.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHealthCard(null)
      setLoyalty(null)
      return
    }
    const t = setTimeout(() => lookup(cleanPhone), 500)
    return () => clearTimeout(t)
  }, [cleanPhone, lookup])

  const gross = Number(billAmount) || 0
  const hasCards = Boolean(healthCard || loyalty)
  const activePoints = Number(loyalty?.current_points_balance ?? 0)

  const healthDiscount = useMemo(() => {
    if (!healthCard || healthCard.is_expired || healthCard.status !== 'ACTIVE' || gross <= 0) return 0
    if (department === 'OPD' && useFreeVisit && healthCard.free_doctor_visits_remaining > 0) return gross
    const pct =
      department === 'OPD'
        ? healthCard.opd_discount_percent
        : department === 'IPD'
          ? healthCard.ipd_service_discount_percent || healthCard.ipd_bed_discount_percent
          : healthCard.diagnostic_discount_percent
    return Number((((gross * (Number(pct) || 0)) / 100)).toFixed(2))
  }, [healthCard, gross, department, useFreeVisit])

  const pointValue = Number(loyalty?.point_value_inr) || 1
  const maxPoints = useMemo(() => {
    if (!loyalty || gross <= 0) return 0
    const byBalance = Math.floor(Number(loyalty.current_points_balance) || 0)
    let pct = Number(loyalty.redeem_max_discount_pct) || 50
    if (department === 'DIAGNOSTIC') pct = Math.min(pct, Number(loyalty.diagnostics_max_point_discount_pct) || 15)
    const byCap = Math.floor(((gross * pct) / 100) / pointValue)
    return Math.max(0, Math.min(byBalance, byCap))
  }, [loyalty, gross, department, pointValue])

  const enteredPoints = Math.min(Math.max(0, Number(pointsInput) || 0), maxPoints)
  const pointsDiscount = Number((enteredPoints * pointValue).toFixed(2))

  const applyHealthCard = () => {
    if (disabled || !healthCard || healthDiscount <= 0) return
    setSelected('HEALTH_CARD')
    setNotice(
      `${healthCard.plan_name}: ${money(healthDiscount)} discount applied${
        useFreeVisit && department === 'OPD' ? ' (free consultation)' : ''
      }.`
    )
    onApplyDiscount(healthDiscount, {
      type: 'HEALTH_CARD',
      card_number: healthCard.card_number,
      health_card_id: healthCard.id,
      member_id: memberId ? Number(memberId) : null,
      use_free_visit: useFreeVisit,
      discount_amount: healthDiscount,
      plan_name: healthCard.plan_name,
    })
  }

  const applyLoyalty = () => {
    if (disabled || !loyalty || pointsDiscount <= 0) return
    setSelected('LOYALTY')
    setNotice(`${enteredPoints} points redeemed for ${money(pointsDiscount)}.`)
    onApplyDiscount(pointsDiscount, {
      type: 'LOYALTY',
      card_number: loyalty.card_number,
      loyalty_account_id: loyalty.id,
      points_redeemed: enteredPoints,
      discount_amount: pointsDiscount,
    })
  }

  const clearSelection = () => {
    setSelected('NONE')
    setUseFreeVisit(false)
    setPointsInput('')
    setNotice('')
    onApplyDiscount(0, null)
  }

  const quickEnroll = async () => {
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
        throw new Error(j.message || 'Could not enrol')
      }
      setNotice(j.message || 'Enrolled in the loyalty programme.')
      delete cacheRef.current[cleanPhone]
      await lookup(cleanPhone)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not enrol')
    } finally {
      setEnrolling(false)
    }
  }

  // Not enough digits to identify a patient: nothing useful to float.
  if (cleanPhone.length !== 10) return null

  const healthLocked = selected === 'LOYALTY'
  const loyaltyLocked = selected === 'HEALTH_CARD'
  const privilegeActive = selected !== 'NONE'

  const statusLine = loading
    ? 'Checking card…'
    : !hasCards
      ? 'No card linked'
      : healthCard
        ? `${healthCard.plan_name}${loyalty ? ` · ${activePoints} pts` : ''}`
        : `${activePoints} pts · ${loyalty?.current_tier ?? 'SILVER'} tier`

  const badge = loading ? '…' : loyalty ? String(Math.floor(activePoints)) : healthCard ? 'HC' : '!'

  return (
    <>
      {/* click-away layer, invisible so the drawer stays visible */}
      {expanded && (
        <div className="fixed inset-0 z-[65]" aria-hidden onClick={() => setExpanded(false)} />
      )}

      {/* Floating action button */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        title={`Cards & Loyalty Privileges — ${statusLine}`}
        aria-label="Cards & Loyalty Privileges"
        aria-expanded={expanded}
        className="fixed bottom-5 right-5 z-[66] flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 via-pink-500 to-rose-500 text-white shadow-xl shadow-pink-500/40 ring-4 ring-white/70 transition-all hover:-translate-y-0.5 hover:shadow-2xl active:scale-95"
      >
        <CreditCard className="h-6 w-6" />
        <span
          className={`absolute -right-1 -top-1 min-w-[22px] rounded-full px-1 py-0.5 text-[9.5px] font-black shadow ring-2 ring-white ${
            loading
              ? 'bg-slate-400 text-white'
              : loyalty
                ? 'bg-emerald-500 text-white'
                : healthCard
                  ? 'bg-sky-500 text-white'
                  : 'bg-amber-400 text-slate-900'
          }`}
        >
          {badge}
        </span>
        <span
          className={`absolute -bottom-0.5 -left-0.5 h-3.5 w-3.5 rounded-full border-2 border-white ${
            privilegeActive ? 'bg-blue-500' : hasCards ? 'bg-emerald-500' : 'bg-amber-400'
          }`}
        />
      </button>

      {/* Floating panel */}
      {expanded && (
        <div className="fixed bottom-24 right-5 z-[70] flex max-h-[72vh] w-[min(92vw,380px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="relative bg-gradient-to-r from-fuchsia-600 via-pink-600 to-rose-600 px-3.5 py-3 text-white">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[12.5px] font-black">
                  <CreditCard className="h-4 w-4" /> Cards &amp; Loyalty Privileges
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                </p>
                <p className="mt-0.5 truncate text-[10.5px] font-semibold text-pink-100">
                  Mobile {cleanPhone} — {statusLine}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Close"
                className="shrink-0 rounded-lg p-1 text-pink-100 transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span
                className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wide ${
                  privilegeActive
                    ? 'bg-blue-500/90 text-white'
                    : hasCards
                      ? 'bg-emerald-400/25 text-emerald-50 ring-1 ring-emerald-200/40'
                      : 'bg-amber-400/25 text-amber-50 ring-1 ring-amber-200/40'
                }`}
              >
                {privilegeActive ? 'Applied to bill' : hasCards ? 'Active privilege available' : 'No privilege'}
              </span>
              {loyalty && (
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-black text-white ring-1 ring-white/20">
                  {activePoints} pts · {money(activePoints * pointValue)}
                </span>
              )}
              {healthCard && (
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-black text-white ring-1 ring-white/20">
                  {healthCard.plan_name}
                </span>
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
            {notice && (
              <p className="flex items-start gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {notice}
              </p>
            )}
            {error && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700">
                {error}
              </p>
            )}

            {!hasCards && !loading && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                <p className="text-[11.5px] font-bold text-slate-600">No card linked to this mobile number</p>
                <p className="mt-0.5 text-[10px] font-medium text-slate-400">
                  Enrol the patient to start earning and redeeming loyalty points.
                </p>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => void quickEnroll()}
                    disabled={enrolling}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-fuchsia-500 to-pink-600 px-3 py-1.5 text-[10.5px] font-black text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
                  >
                    {enrolling ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                    Enroll in loyalty (50 welcome pts)
                  </button>
                )}
              </div>
            )}

            {/* Health card */}
            {healthCard && (
              <div
                className={`rounded-xl border p-2.5 ${
                  healthLocked ? 'border-slate-200 bg-slate-50 opacity-60' : 'border-amber-200 bg-amber-50/60'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                    <span className="text-[11.5px] font-black text-slate-800">Health Card</span>
                    <span className="rounded-full bg-white px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-600 ring-1 ring-slate-200">
                      {healthCard.card_number}
                    </span>
                  </div>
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
                  <span className="truncate">Plan: <b className="text-slate-800">{healthCard.plan_name}</b></span>
                  <span>OPD: <b className="text-slate-800">{healthCard.opd_discount_percent}%</b></span>
                  <span>Free visits: <b className="text-slate-800">{healthCard.free_doctor_visits_remaining}</b></span>
                  <span>Coverage: <b className="text-slate-800">{money(healthCard.remaining_coverage_balance)}</b></span>
                </div>

                {healthCard.members.length > 0 && (
                  <select
                    value={memberId}
                    onChange={(e) => setMemberId(e.target.value)}
                    disabled={disabled || healthLocked}
                    className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-700 outline-none focus:border-amber-400"
                  >
                    <option value="">Primary holder</option>
                    {healthCard.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.member_name} ({m.relationship})
                      </option>
                    ))}
                  </select>
                )}

                {department === 'OPD' && healthCard.free_doctor_visits_remaining > 0 && (
                  <label className="mt-2 flex items-center gap-2 rounded-lg bg-white/70 px-2 py-1.5 text-[10.5px] font-bold text-slate-700 ring-1 ring-amber-100">
                    <input
                      type="checkbox"
                      checked={useFreeVisit}
                      onChange={(e) => setUseFreeVisit(e.target.checked)}
                      disabled={disabled || healthLocked}
                      className="h-3.5 w-3.5 accent-amber-600"
                    />
                    Use a free doctor consultation ({healthCard.free_doctor_visits_remaining} left)
                  </label>
                )}

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-amber-800">Discount: {money(healthDiscount)}</span>
                  {selected === 'HEALTH_CARD' ? (
                    <button
                      type="button"
                      onClick={clearSelection}
                      disabled={disabled}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[10.5px] font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      Remove discount
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={applyHealthCard}
                      disabled={disabled || healthLocked || healthDiscount <= 0}
                      title={healthLocked ? 'Loyalty points are already applied — one privilege per bill.' : undefined}
                      className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 px-3 py-1.5 text-[10.5px] font-black text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {healthLocked ? <Lock className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                      Apply health card
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Loyalty */}
            {loyalty && (
              <div
                className={`rounded-xl border p-2.5 ${
                  loyaltyLocked ? 'border-slate-200 bg-slate-50 opacity-60' : 'border-sky-200 bg-sky-50/60'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-sky-600" />
                    <span className="text-[11.5px] font-black text-slate-800">Loyalty</span>
                    <span className="rounded-full bg-white px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-600 ring-1 ring-slate-200">
                      {loyalty.card_number}
                    </span>
                  </div>
                  <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                    {loyalty.current_tier ?? 'SILVER'}
                  </span>
                </div>

                <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10.5px] font-semibold text-slate-600">
                  <span>Points: <b className="text-slate-800">{activePoints}</b></span>
                  <span>1 pt = <b className="text-slate-800">{money(pointValue)}</b></span>
                  <span>Redeem up to: <b className="text-slate-800">{maxPoints} pts</b></span>
                  <span>Lifetime: <b className="text-slate-800">{loyalty.lifetime_points_earned ?? 0} pts</b></span>
                </div>

                {!loyalty.is_enabled ? (
                  <p className="mt-2 rounded-lg bg-slate-100 px-2 py-1.5 text-[10.5px] font-bold text-slate-600">
                    Loyalty redemption is disabled in Loyalty Settings.
                  </p>
                ) : (
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    <label className="min-w-[110px] flex-1">
                      <span className="mb-0.5 block text-[9.5px] font-black tracking-wide text-slate-400 uppercase">
                        Points to redeem
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={maxPoints}
                        value={pointsInput}
                        onChange={(e) => setPointsInput(e.target.value)}
                        disabled={disabled || loyaltyLocked}
                        placeholder={`max ${maxPoints}`}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-700 outline-none focus:border-sky-400"
                      />
                    </label>
                    <span className="pb-1.5 text-[11px] font-black text-sky-800">= {money(pointsDiscount)}</span>
                    {selected === 'LOYALTY' ? (
                      <button
                        type="button"
                        onClick={clearSelection}
                        disabled={disabled}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[10.5px] font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                      >
                        Remove discount
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={applyLoyalty}
                        disabled={disabled || loyaltyLocked || pointsDiscount <= 0}
                        title={loyaltyLocked ? 'A health-card discount is already applied — one privilege per bill.' : undefined}
                        className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 px-3 py-1.5 text-[10.5px] font-black text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {loyaltyLocked ? <Lock className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                        Redeem points
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <p className="text-[9.5px] font-semibold text-slate-400">
              Only one privilege can be used per bill — health-card discount and loyalty points cannot be combined.
            </p>
          </div>
        </div>
      )}
    </>
  )
}
