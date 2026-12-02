'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  Clock3,
  Inbox,
  LifeBuoy,
  Mail,
  MessageCircle,
  Phone,
  Save,
  Send,
} from 'lucide-react'
import { Card, EmptyState } from '@/components/saas-admin/ui'

type TicketMessage = {
  id: number
  author_scope: string
  author_name: string
  body: string
  created_at: string
}

type Ticket = {
  id: number
  hospital_id: number
  subject: string
  category: string
  priority: string
  status: string
  created_by_name: string
  created_at: string
  updated_at: string
  hospital?: { hospital_name: string }
  messages?: TicketMessage[]
  _count?: { messages: number }
}

type SupportConfig = {
  whatsapp_number: string
  phone_number: string
  email: string
  support_hours: string
  whatsapp_enabled: boolean
  tickets_enabled: boolean
}

const STATUS_STYLE: Record<string, string> = {
  open: 'border-sky-300 bg-sky-50 text-sky-700',
  in_progress: 'border-amber-300 bg-amber-50 text-amber-700',
  resolved: 'border-emerald-300 bg-emerald-50 text-emerald-700',
}

const PRIORITY_STYLE: Record<string, string> = {
  low: 'bg-slate-100 text-slate-600',
  normal: 'bg-indigo-50 text-indigo-600',
  high: 'bg-orange-100 text-orange-700',
  urgent: 'bg-red-100 text-red-700',
}

function fmt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

export default function HelpConsole() {
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [byStatus, setByStatus] = useState<Record<string, number>>({})
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [thread, setThread] = useState<Ticket | null>(null)
  const [loadingThread, setLoadingThread] = useState(false)
  const [reply, setReply] = useState('')
  const [sending, setSending] = useState(false)
  const [replyStatus, setReplyStatus] = useState('')

  const [config, setConfig] = useState<SupportConfig | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedOk, setSavedOk] = useState(false)

  const loadQueue = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const q = filter ? `?status=${encodeURIComponent(filter)}` : ''
      const [t, c] = await Promise.all([
        fetch(`/api/saas-admin/support/tickets${q}`, { cache: 'no-store' }).then((x) => x.json()),
        fetch('/api/saas-admin/support/config', { cache: 'no-store' }).then((x) => x.json()),
      ])
      if (!t.success) throw new Error(t.message ?? 'Failed to load queue')
      if (!c.success) throw new Error(c.message ?? 'Failed to load config')
      setTickets((t.data.tickets ?? []) as Ticket[])
      setByStatus((t.data.byStatus ?? {}) as Record<string, number>)
      setConfig(c.data as SupportConfig)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Load failed')
    } finally {
      setLoading(false)
    }
  }, [filter])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadQueue()
  }, [loadQueue])

  const openTicket = async (id: number) => {
    if (selectedId === id) {
      setSelectedId(null)
      setThread(null)
      return
    }
    setSelectedId(id)
    setLoadingThread(true)
    setReply('')
    setReplyStatus('')
    try {
      const r = await fetch(`/api/saas-admin/support/tickets/${id}`, { cache: 'no-store' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to load ticket')
      setThread(r.data as Ticket)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load ticket')
      setSelectedId(null)
    } finally {
      setLoadingThread(false)
    }
  }

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (selectedId === null || sending || !reply.trim()) return
    setSending(true)
    try {
      const r = await fetch(`/api/saas-admin/support/tickets/${selectedId}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: reply, status: replyStatus || undefined }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to send')
      setReply('')
      setReplyStatus('')
      await openTicket(selectedId)
      await loadQueue()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send')
    } finally {
      setSending(false)
    }
  }

  const changeStatus = async (status: string) => {
    if (selectedId === null) return
    try {
      const r = await fetch(`/api/saas-admin/support/tickets/${selectedId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to change status')
      await openTicket(selectedId)
      await loadQueue()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change status')
    }
  }

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!config || saving) return
    setSaving(true)
    setSavedOk(false)
    try {
      const r = await fetch('/api/saas-admin/support/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to save')
      setConfig(r.data as SupportConfig)
      setSavedOk(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#070a16] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-emerald-600/40" />
          <div className="orb bottom-[-8rem] left-[24%] h-64 w-64 bg-indigo-500/35" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent" />
        </div>
        <div className="relative flex min-w-0 flex-wrap items-center gap-4">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-lg shadow-emerald-500/40"
            style={{ background: 'linear-gradient(135deg,#10b981,#4f46e5)' }}
          >
            <LifeBuoy className="h-7 w-7 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-black tracking-[0.28em] text-emerald-300 uppercase">
              Hospital support queue
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">Help & Tickets</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-slate-300 tabular-nums">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/40 bg-sky-400/15 px-2.5 py-0.5">
                <Inbox className="h-3.5 w-3.5 text-sky-300" /> {byStatus.open ?? 0} open
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-0.5">
                <Clock3 className="h-3.5 w-3.5 text-amber-300" /> {byStatus.in_progress ?? 0} in progress
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/40 bg-emerald-400/15 px-2.5 py-0.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> {byStatus.resolved ?? 0} resolved
              </span>
            </p>
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>
      ) : null}

      <div className="grid shrink-0 grid-cols-1 items-start gap-2.5 xl:grid-cols-5">
        <Card
          title="Ticket queue"
          badge={`${tickets.length}`}
          icon={<Inbox className="h-4 w-4" />}
          className="xl:col-span-3"
          actions={
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-[11px] font-bold text-white outline-none [&>option]:text-slate-900"
            >
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In progress</option>
              <option value="resolved">Resolved</option>
            </select>
          }
        >
          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : tickets.length === 0 ? (
            <EmptyState message={filter ? `No ${filter.replace('_', ' ')} tickets.` : 'Queue is clear — no tickets from any hospital.'} />
          ) : (
            <ul className="flex max-h-[560px] flex-col gap-2 overflow-y-auto pr-0.5">
              {tickets.map((t) => {
                const open = selectedId === t.id
                return (
                  <li key={t.id} className="overflow-hidden rounded-xl border border-slate-200">
                    <button
                      onClick={() => void openTicket(t.id)}
                      className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors ${open ? 'bg-indigo-50/60' : 'bg-white hover:bg-slate-50'}`}
                    >
                      <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${STATUS_STYLE[t.status] ?? STATUS_STYLE.open}`}>
                        {t.status.replace('_', ' ')}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-bold text-slate-800">
                          #{t.id} · {t.subject}
                        </span>
                        <span className="block truncate text-[10px] font-semibold text-slate-400 tabular-nums">
                          {t.hospital?.hospital_name ?? `Hospital #${t.hospital_id}`} · {t.created_by_name} · {fmt(t.updated_at)} · {t._count?.messages ?? '?'} msgs
                        </span>
                      </span>
                      <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase ${PRIORITY_STYLE[t.priority] ?? PRIORITY_STYLE.normal}`}>
                        {t.priority}
                      </span>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                    {open ? (
                      <div className="border-t border-slate-100 bg-slate-50/50 px-3 py-3">
                        {loadingThread || !thread ? (
                          <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
                        ) : (
                          <>
                            <div className="mb-2 flex flex-wrap items-center gap-2">
                              <span className="text-[10px] font-black tracking-wider text-slate-400 uppercase">Set status:</span>
                              {(['open', 'in_progress', 'resolved'] as const).map((s) => (
                                <button
                                  key={s}
                                  onClick={() => void changeStatus(s)}
                                  className={`rounded-full border px-2.5 py-1 text-[10px] font-black uppercase transition-all ${thread.status === s ? STATUS_STYLE[s] : 'border-slate-200 bg-white text-slate-400 hover:border-indigo-300 hover:text-indigo-600'}`}
                                >
                                  {s.replace('_', ' ')}
                                </button>
                              ))}
                              <span className="ml-auto text-[10px] font-semibold text-slate-400 tabular-nums">
                                opened {fmt(thread.created_at)}
                              </span>
                            </div>
                            <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
                              {(thread.messages ?? []).map((m) => (
                                <div key={m.id} className={`flex ${m.author_scope === 'platform' ? 'justify-end' : 'justify-start'}`}>
                                  <div className={`max-w-[85%] rounded-2xl px-3 py-2 shadow-sm ${
                                    m.author_scope === 'platform'
                                      ? 'rounded-br-md bg-gradient-to-r from-indigo-600 to-cyan-500 text-white'
                                      : 'rounded-bl-md border border-slate-200 bg-white text-slate-800'
                                  }`}>
                                    <p className="text-[10px] font-black uppercase tracking-wide opacity-70">
                                      {m.author_scope === 'platform' ? `Platform · ${m.author_name}` : `${m.author_name}`}
                                    </p>
                                    <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">{m.body}</p>
                                    <p className={`mt-0.5 text-right text-[10px] font-semibold tabular-nums ${m.author_scope === 'platform' ? 'text-white/80' : 'text-slate-400'}`}>
                                      {fmt(m.created_at)}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                            <form
                              onSubmit={sendReply}
                              className="mt-2 flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-2.5"
                            >
                              <textarea
                                value={reply}
                                onChange={(e) => setReply(e.target.value)}
                                rows={2}
                                maxLength={4000}
                                placeholder="Reply to the hospital…"
                                className="w-full resize-y rounded-lg bg-slate-50 px-3 py-2 text-[13px] outline-none placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
                              />
                              <div className="flex items-center gap-2">
                                <select
                                  value={replyStatus}
                                  onChange={(e) => setReplyStatus(e.target.value)}
                                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-600 outline-none"
                                >
                                  <option value="">Keep status</option>
                                  <option value="in_progress">→ In progress</option>
                                  <option value="resolved">→ Resolved</option>
                                </select>
                                <button
                                  type="submit"
                                  disabled={sending || !reply.trim()}
                                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-500 px-3 py-1.5 text-xs font-black text-white shadow transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-40"
                                >
                                  <Send className="h-3.5 w-3.5" /> {sending ? 'Sending…' : 'Send reply'}
                                </button>
                              </div>
                            </form>
                          </>
                        )}
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card title="Public contact details" icon={<MessageCircle className="h-4 w-4" />} className="xl:col-span-2">
          {!config ? (
            <div className="h-40 animate-pulse rounded-xl bg-slate-100" />
          ) : (
            <form onSubmit={saveConfig} className="flex flex-col gap-3">
              {savedOk ? (
                <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> Saved — hospital /Help pages show this now.
                </p>
              ) : null}
              <label className="block">
                <span className="mb-1 flex items-center gap-1 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                  <MessageCircle className="h-3 w-3" /> WhatsApp number
                </span>
                <input
                  value={config.whatsapp_number}
                  onChange={(e) => setConfig({ ...config, whatsapp_number: e.target.value })}
                  maxLength={30}
                  placeholder="e.g. +91 98765 43210"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                />
              </label>
              <label className="block">
                <span className="mb-1 flex items-center gap-1 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                  <Phone className="h-3 w-3" /> Call number
                </span>
                <input
                  value={config.phone_number}
                  onChange={(e) => setConfig({ ...config, phone_number: e.target.value })}
                  maxLength={30}
                  placeholder="e.g. +91 33 4000 1234"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                />
              </label>
              <label className="block">
                <span className="mb-1 flex items-center gap-1 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                  <Mail className="h-3 w-3" /> Email
                </span>
                <input
                  value={config.email}
                  onChange={(e) => setConfig({ ...config, email: e.target.value })}
                  maxLength={160}
                  placeholder="support@example.com"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                />
              </label>
              <label className="block">
                <span className="mb-1 flex items-center gap-1 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                  <Clock3 className="h-3 w-3" /> Support hours
                </span>
                <input
                  value={config.support_hours}
                  onChange={(e) => setConfig({ ...config, support_hours: e.target.value })}
                  maxLength={160}
                  placeholder="e.g. Mon–Sat, 9am–7pm IST"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                />
              </label>
              <div className="flex flex-col gap-2">
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs font-bold text-slate-600">
                  WhatsApp channel visible
                  <input
                    type="checkbox"
                    checked={config.whatsapp_enabled}
                    onChange={(e) => setConfig({ ...config, whatsapp_enabled: e.target.checked })}
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs font-bold text-slate-600">
                  Hospitals can raise tickets
                  <input
                    type="checkbox"
                    checked={config.tickets_enabled}
                    onChange={(e) => setConfig({ ...config, tickets_enabled: e.target.checked })}
                    className="h-4 w-4 accent-indigo-600"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2.5 text-sm font-black text-white shadow-md transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              >
                <Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save contact details'}
              </button>
              <p className="flex items-center gap-1.5 text-[11px] leading-relaxed text-slate-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Changes apply instantly to every hospital Help page.
              </p>
            </form>
          )}
        </Card>
      </div>
    </div>
  )
}
