'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Banknote, CalendarClock, CheckCircle2, ReceiptText, Zap } from 'lucide-react'
import { inputClass, labelClass, buttonClass, ghostButtonClass, dangerButtonClass, StatusBadge, Card } from '@/components/saas-admin/ui'
import { swalConfirm } from '@/lib/swal'

export type SubscriptionView = {
  subscription_id: number
  status: string
  plan: { plan_id: number; name: string; price_monthly: string; currency: string }
  hospital: { hospital_id: number; name: string; status: string }
  start_at: string | null
  trial_end_at: string | null
  current_period_start: string | null
  current_period_end: string | null
  auto_renew: boolean
  cancel_at: string | null
  razorpay_sub_id: string | null
  created_at: string
}

export type SubscriptionPaymentView = {
  payment_id: number
  amount: string
  currency: string
  status: string
  payment_method: string | null
  razorpay_payment_id: string | null
  paid_at: string | null
  created_at: string
}

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN') : '—')

async function post(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) throw new Error(data.message ?? 'Request failed')
  return data.data
}

export default function SubscriptionDetail({
  subscription,
  payments,
}: {
  subscription: SubscriptionView
  payments: SubscriptionPaymentView[]
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <LifecycleActions subscription={subscription} />
        <Card title="Payment history" icon={<ReceiptText size={14} aria-hidden />} badge={`${payments.length} entries`}>
          {payments.length === 0 ? (
            <p className="text-xs text-slate-500">No payments recorded.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Amount</th>
                  <th className="py-2 pr-3 font-medium">Method</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 font-medium">Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.payment_id}>
                    <td className="py-2 pr-3 text-slate-400">{fmtDate(p.paid_at ?? p.created_at)}</td>
                    <td className="py-2 pr-3 font-medium text-slate-700">
                      {p.currency} {Number(p.amount).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2 pr-3 text-slate-400">{p.payment_method ?? '—'}</td>
                    <td className="py-2 pr-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="py-2 text-slate-500">{p.razorpay_payment_id ?? `#${p.payment_id}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <div className="space-y-5">
        <Card title="Details" icon={<CalendarClock size={14} aria-hidden />}>
          <dl className="space-y-2 text-xs">
            {[
              ['Hospital', subscription.hospital.name],
              ['Hospital status', subscription.hospital.status],
              ['Plan', subscription.plan.name],
              ['Monthly price', `${subscription.plan.currency} ${Number(subscription.plan.price_monthly).toLocaleString('en-IN')}`],
              ['Started', fmtDate(subscription.start_at)],
              ['Trial ends', fmtDate(subscription.trial_end_at)],
              ['Period start', fmtDate(subscription.current_period_start)],
              ['Period end', fmtDate(subscription.current_period_end)],
              ['Auto-renew', subscription.auto_renew ? 'on' : 'off'],
              ['Cancel scheduled', fmtDate(subscription.cancel_at)],
              ['Created', fmtDate(subscription.created_at)],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">{k}</dt>
                <dd className="text-right text-slate-700">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[11px] text-slate-500">
            Razorpay id: {subscription.razorpay_sub_id ?? 'none'}
          </p>
          {subscription.razorpay_sub_id ? (
            <Link href={`/saas-admin/hospitals/${subscription.hospital.hospital_id}`} className={`${ghostButtonClass} mt-3 w-full`}>
              View hospital →
            </Link>
          ) : null}
        </Card>

        <RazorpayPanel subscription={subscription} />
      </div>
    </div>
  )
}

function LifecycleActions({ subscription }: { subscription: SubscriptionView }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const ACTIONS: { id: 'start_trial' | 'activate' | 'renew' | 'cancel'; label: string; tone: 'primary' | 'ghost' | 'danger' }[] = [
    { id: 'start_trial', label: 'Start trial', tone: 'primary' },
    { id: 'activate', label: 'Activate', tone: 'primary' },
    { id: 'renew', label: 'Renew', tone: 'ghost' },
    { id: 'cancel', label: 'Cancel', tone: 'danger' },
  ]

  async function run(action: string) {
    if (action === 'cancel' && !(await swalConfirm('Cancel this subscription? Auto-renew stops and the period runs out.'))) return
    setBusy(action)
    setError(null)
    try {
      await post(`/api/saas-admin/subscriptions/${subscription.subscription_id}/status`, { action })
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card title="Lifecycle" icon={<Zap size={14} aria-hidden />}>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        {ACTIONS.map((a) => {
          const cls = a.tone === 'primary' ? buttonClass : a.tone === 'danger' ? dangerButtonClass : ghostButtonClass
          const disabled = busy !== null
          return (
            <button key={a.id} type="button" className={cls} disabled={disabled} onClick={() => void run(a.id)}>
              {busy === a.id ? 'Working…' : a.label}
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-[11px] text-slate-500">
        Allowed transitions are enforced server-side. Cancel waits for the
        current period to finish; renew extends it by 30 days.
      </p>
    </Card>
  )
}

function RazorpayPanel({ subscription }: { subscription: SubscriptionView }) {
  const router = useRouter()
  const [note, setNote] = useState('')
  const [amount, setAmount] = useState(subscription.plan.price_monthly)
  const [busy, setBusy] = useState<'manual' | 'razorpay' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [razorpayId, setRazorpayId] = useState<string | null>(null)

  async function recordPayment() {
    setBusy('manual')
    setError(null)
    try {
      await post(`/api/saas-admin/subscriptions/${subscription.subscription_id}/payments`, {
        amount: Number(amount),
        currency: subscription.plan.currency,
        note: note || undefined,
      })
      setNote('')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(null)
    }
  }

  async function createRazorpay() {
    setBusy('razorpay')
    setError(null)
    try {
      const data = await post(`/api/saas-admin/subscriptions/${subscription.subscription_id}/razorpay`, {})
      setRazorpayId(typeof data === 'object' && data && 'razorpaySubId' in data ? String(data.razorpaySubId) : null)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card title="Billing" icon={<Banknote size={14} aria-hidden />}>
      <div className="space-y-3">
        <div>
          <label className={labelClass} htmlFor="pmt-amount">
            Amount ({subscription.plan.currency})
          </label>
          <input id="pmt-amount" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputClass} mt-1.5`} />
        </div>
        <div>
          <label className={labelClass} htmlFor="pmt-note">
            Note
          </label>
          <input id="pmt-note" value={note} onChange={(e) => setNote(e.target.value)} className={`${inputClass} mt-1.5`} placeholder="e.g. cheque #1234" />
        </div>

        {error ? <p className="text-xs text-red-600">{error}</p> : null}

        <button type="button" className={buttonClass} disabled={busy !== null} onClick={() => void recordPayment()}>
          {busy === 'manual' ? 'Recording…' : 'Record payment'}
        </button>

        <div className="border-t border-slate-200 pt-3">
          <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <Zap size={11} aria-hidden />
            Razorpay
          </p>
          {subscription.razorpay_sub_id ? (
            <p className="mt-1.5 text-[11px] text-emerald-600">
              <CheckCircle2 size={11} aria-hidden className="mr-1 inline" />
              Razorpay subscription {subscription.razorpay_sub_id} created. Payment events reconcile through the
              webhook automatically.
            </p>
          ) : (
            <>
              <button type="button" className={`${ghostButtonClass} mt-2 w-full`} disabled={busy !== null} onClick={() => void createRazorpay()}>
                {busy === 'razorpay' ? 'Creating…' : 'Create Razorpay subscription'}
              </button>
              {razorpayId ? (
                <p className="mt-1.5 text-[11px] text-slate-400">Created: {razorpayId}</p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </Card>
  )
}