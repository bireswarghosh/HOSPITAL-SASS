'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  CircleDot,
  Clock3,
  LifeBuoy,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Send,
} from 'lucide-react'

type SupportConfig = {
  whatsapp_number: string
  phone_number: string
  email: string
  support_hours: string
  whatsapp_enabled: boolean
  tickets_enabled: boolean
}

type TicketMessage = {
  id: number
  author_scope: string
  author_name: string
  body: string
  created_at: string
}

type Ticket = {
  id: number
  subject: string
  category: string
  priority: string
  status: string
  created_by_name: string
  created_at: string
  updated_at: string
  messages?: TicketMessage[]
  _count?: { messages: number }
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

function waLink(number: string): string {
  const digits = number.replace(/[^\d]/g, '')
  const text = encodeURIComponent('Hello Platform Support, I need help with ')
  return `https://wa.me/${digits}?text=${text}`
}

export default function HelpPage() {
  const [config, setConfig] = useState<SupportConfig | null>(null)
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [openCount, setOpenCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState('general')
  const [priority, setPriority] = useState('normal')
  const [message, setMessage] = useState('')
  const [raising, setRaising] = useState(false)
  const [raisedOk, setRaisedOk] = useState(false)

  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [thread, setThread] = useState<Ticket | null>(null)
  const [loadingThread, setLoadingThread] = useState(false)
  const [reply, setReply] = useState('')
  const [sendingReply, setSendingReply] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [c, t] = await Promise.all([
        fetch('/api/support/config', { cache: 'no-store' }).then((x) => x.json()),
        fetch('/api/support/tickets', { cache: 'no-store' }).then((x) => x.json()),
      ])
      if (!c.success) throw new Error(c.message ?? 'Failed to load support info')
      if (!t.success) throw new Error(t.message ?? 'Failed to load tickets')
      setConfig(c.data as SupportConfig)
      setTickets((t.data.tickets ?? []) as Ticket[])
      setOpenCount(t.data.openCount ?? 0)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Load failed')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const openThread = async (id: number) => {
    if (expandedId === id) {
      setExpandedId(null)
      setThread(null)
      return
    }
    setExpandedId(id)
    setLoadingThread(true)
    setReply('')
    try {
      const r = await fetch(`/api/support/tickets/${id}`, { cache: 'no-store' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to load ticket')
      setThread(r.data as Ticket)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load ticket')
      setExpandedId(null)
    } finally {
      setLoadingThread(false)
    }
  }

  const raiseTicket = async (e: React.FormEvent) => {
    e.preventDefault()
    if (raising || !subject.trim() || !message.trim()) return
    setRaising(true)
    setError(null)
    setRaisedOk(false)
    try {
      const r = await fetch('/api/support/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject, category, priority, message }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to raise ticket')
      setSubject('')
      setMessage('')
      setCategory('general')
      setPriority('normal')
      setRaisedOk(true)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to raise ticket')
    } finally {
      setRaising(false)
    }
  }

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (expandedId === null || sendingReply || !reply.trim()) return
    setSendingReply(true)
    try {
      const r = await fetch(`/api/support/tickets/${expandedId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: reply }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to send')
      setReply('')
      await openThread(expandedId)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send')
    } finally {
      setSendingReply(false)
    }
  }

  const wa = (config?.whatsapp_number ?? '').trim()
  const phone = (config?.phone_number ?? '').trim()
  const email = (config?.email ?? '').trim()
  const hours = (config?.support_hours ?? '').trim()

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg px-2 hover:bg-red-100">✕</button>
        </div>
      ) : null}

      {/* ------------------------------------------------ hero */}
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
              Platform support
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">Help & Support</h1>
            <p className="mt-1 text-[12px] font-semibold text-slate-300">
              {loading
                ? 'Loading support channels…'
                : openCount > 0
                  ? `${openCount} open ticket${openCount === 1 ? '' : 's'} — the platform team will reply here`
                  : 'Reach the platform admin team directly, or raise a ticket below'}
            </p>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------ contact channels */}
      <div className="grid shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {config?.whatsapp_enabled && wa ? (
          <a
            href={waLink(wa)}
            target="_blank"
            rel="noreferrer"
            className="group relative overflow-hidden rounded-2xl border border-emerald-200 bg-gradient-to-b from-emerald-50 to-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 to-green-400" aria-hidden />
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 text-white shadow-md shadow-emerald-500/30">
                <MessageCircle className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-[10px] font-black tracking-wider text-slate-400 uppercase">WhatsApp</span>
                <span className="block text-sm font-black text-slate-800 tabular-nums">{wa}</span>
              </span>
            </div>
            <span className="mt-3 block rounded-xl bg-emerald-600 px-3 py-2 text-center text-xs font-black text-white transition-colors group-hover:bg-emerald-500">
              Chat on WhatsApp
            </span>
          </a>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4">
            <p className="text-[10px] font-black tracking-wider text-slate-400 uppercase">WhatsApp</p>
            <p className="mt-1 text-xs font-semibold text-slate-500">Not configured yet — ask the platform team to add it.</p>
          </div>
        )}

        {phone ? (
          <a
            href={`tel:${phone.replace(/[^\d+]/g, '')}`}
            className="group relative overflow-hidden rounded-2xl border border-indigo-200 bg-gradient-to-b from-indigo-50 to-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 to-cyan-400" aria-hidden />
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-md shadow-indigo-500/30">
                <Phone className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-[10px] font-black tracking-wider text-slate-400 uppercase">Call support</span>
                <span className="block text-sm font-black text-slate-800 tabular-nums">{phone}</span>
              </span>
            </div>
            <span className="mt-3 block rounded-xl bg-indigo-600 px-3 py-2 text-center text-xs font-black text-white transition-colors group-hover:bg-indigo-500">
              Call now
            </span>
          </a>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4">
            <p className="text-[10px] font-black tracking-wider text-slate-400 uppercase">Call</p>
            <p className="mt-1 text-xs font-semibold text-slate-500">Not configured yet — ask the platform team to add it.</p>
          </div>
        )}

        {email ? (
          <a
            href={`mailto:${email}`}
            className="group relative overflow-hidden rounded-2xl border border-cyan-200 bg-gradient-to-b from-cyan-50 to-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-500 to-sky-400" aria-hidden />
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-md shadow-cyan-500/30">
                <Mail className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-[10px] font-black tracking-wider text-slate-400 uppercase">Email</span>
                <span className="block truncate text-sm font-black text-slate-800">{email}</span>
              </span>
            </div>
            <span className="mt-3 block rounded-xl bg-cyan-600 px-3 py-2 text-center text-xs font-black text-white transition-colors group-hover:bg-cyan-500">
              Write an email
            </span>
          </a>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4">
            <p className="text-[10px] font-black tracking-wider text-slate-400 uppercase">Email</p>
            <p className="mt-1 text-xs font-semibold text-slate-500">Not configured yet — ask the platform team to add it.</p>
          </div>
        )}

        <div className="relative overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50 to-white p-4 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 to-orange-400" aria-hidden />
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/30">
              <Clock3 className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-[10px] font-black tracking-wider text-slate-400 uppercase">Support hours</span>
              <span className="block text-sm font-black text-slate-800">{hours || 'Not published yet'}</span>
            </span>
          </div>
          <p className="mt-3 rounded-xl bg-amber-100/70 px-3 py-2 text-center text-[11px] font-bold text-amber-800">
            Tickets are answered in queue order
          </p>
        </div>
      </div>

      {/* ------------------------------------------------ tickets */}
      <div className="grid shrink-0 grid-cols-1 gap-4 lg:grid-cols-5">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
          <div className="flex items-center gap-2 bg-gradient-to-r from-slate-800 to-slate-700 px-4 py-2.5">
            <span className="rounded-lg bg-white/20 p-1.5 text-white"><Plus className="h-4 w-4" /></span>
            <h3 className="text-[11px] font-black tracking-wider text-white uppercase">Raise a ticket</h3>
          </div>
          <div className="p-4">
            {config && !config.tickets_enabled ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-700">
                Ticketing is currently paused by the platform team — please use WhatsApp or call instead.
              </p>
            ) : (
              <form onSubmit={raiseTicket} className="flex flex-col gap-3">
                {raisedOk ? (
                  <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" /> Ticket raised — it appears in your list below.
                  </p>
                ) : null}
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold tracking-wide text-slate-500 uppercase">Subject</span>
                  <input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    maxLength={200}
                    placeholder="e.g. Money receipt not printing"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold tracking-wide text-slate-500 uppercase">Category</span>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                    >
                      <option value="general">General</option>
                      <option value="billing">Billing</option>
                      <option value="technical">Technical</option>
                      <option value="account">Account</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold tracking-wide text-slate-500 uppercase">Priority</span>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                    >
                      <option value="low">Low</option>
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </label>
                </div>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold tracking-wide text-slate-500 uppercase">Describe the issue</span>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={5}
                    maxLength={4000}
                    placeholder="What happened, where (which screen), and what you expected…"
                    className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                  />
                </label>
                <button
                  type="submit"
                  disabled={raising || !subject.trim() || !message.trim()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-2.5 text-sm font-black text-white shadow-md shadow-indigo-500/25 transition-all hover:from-indigo-500 hover:to-cyan-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-4 w-4" /> {raising ? 'Raising…' : 'Raise ticket'}
                </button>
              </form>
            )}
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-3">
          <div className="flex items-center gap-2 bg-gradient-to-r from-slate-800 to-slate-700 px-4 py-2.5">
            <span className="rounded-lg bg-white/20 p-1.5 text-white"><MessageCircle className="h-4 w-4" /></span>
            <h3 className="text-[11px] font-black tracking-wider text-white uppercase">My tickets</h3>
            {openCount > 0 ? (
              <span className="rounded-md bg-amber-400/90 px-1.5 py-0.5 text-[10px] font-black text-slate-900">{openCount} open</span>
            ) : null}
          </div>
          <div className="p-4">
            {loading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : tickets.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
                <p className="text-sm font-bold text-slate-600">No tickets yet</p>
                <p className="mt-0.5 text-xs text-slate-400">Raise your first ticket from the form — replies from the platform team appear here.</p>
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {tickets.map((t) => {
                  const open = expandedId === t.id
                  return (
                    <li key={t.id} className="overflow-hidden rounded-xl border border-slate-200">
                      <button
                        onClick={() => void openThread(t.id)}
                        className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors ${open ? 'bg-indigo-50/60' : 'bg-white hover:bg-slate-50'}`}
                      >
                        <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${STATUS_STYLE[t.status] ?? STATUS_STYLE.open}`}>
                          {t.status.replace('_', ' ')}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-bold text-slate-800">#{t.id} · {t.subject}</span>
                          <span className="block text-[10px] font-semibold text-slate-400 tabular-nums">
                            {fmt(t.updated_at)} · {t._count?.messages ?? '?'} messages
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
                              <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
                                {(thread.messages ?? []).map((m) => (
                                  <div key={m.id} className={`flex ${m.author_scope === 'hospital' ? 'justify-end' : 'justify-start'}`}>
                                    <div className={`max-w-[85%] rounded-2xl px-3 py-2 shadow-sm ${
                                      m.author_scope === 'hospital'
                                        ? 'rounded-br-md bg-gradient-to-r from-indigo-500 to-cyan-500 text-white'
                                        : 'rounded-bl-md border border-emerald-200 bg-emerald-50/70 text-slate-800'
                                    }`}>
                                      <p className="text-[10px] font-black uppercase tracking-wide opacity-70">
                                        {m.author_scope === 'hospital' ? 'You' : `Platform · ${m.author_name}`}
                                      </p>
                                      <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">{m.body}</p>
                                      <p className={`mt-0.5 text-right text-[10px] font-semibold tabular-nums ${m.author_scope === 'hospital' ? 'text-white/80' : 'text-slate-400'}`}>
                                        {fmt(m.created_at)}
                                      </p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                              <form onSubmit={sendReply} className="mt-2 flex items-center gap-2">
                                <input
                                  value={reply}
                                  onChange={(e) => setReply(e.target.value)}
                                  placeholder={thread.status === 'resolved' ? 'Replying reopens this ticket…' : 'Write a follow-up…'}
                                  maxLength={4000}
                                  className="min-w-0 flex-1 rounded-full border border-slate-300 bg-white px-3 py-2 text-[13px] outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                                />
                                <button
                                  type="submit"
                                  disabled={sendingReply || !reply.trim()}
                                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-indigo-600 to-cyan-500 text-white shadow-md transition-all hover:brightness-110 active:scale-95 disabled:opacity-40"
                                  title="Send follow-up"
                                >
                                  <Send className="h-4 w-4" />
                                </button>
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
          </div>
        </section>
      </div>

      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
        <CircleDot className="h-3.5 w-3.5" />
        Tickets go straight to the platform admin team. For urgent outages, call or WhatsApp instead of waiting in queue.
      </p>
    </div>
  )
}
