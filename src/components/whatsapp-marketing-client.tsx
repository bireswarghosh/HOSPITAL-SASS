'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  CheckCheck,
  Check,
  FileText,
  Inbox,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react'
import type { WhatsAppTemplate } from '@/lib/whatsapp-settings'

/**
 * Marketing → WhatsApp: Inbox + Templates.
 *
 * - Inbox reads the tenant's `whatsapp_logs` (`direction` splits hospital
 *   sends from webhook-received patient messages) via `GET /api/whatsapp/inbox`
 *   and replies through the existing server-side send endpoint, so no
 *   credential ever touches the browser. Polls while visible.
 * - Templates lists the tenant library and syncs it from Meta with the
 *   existing `templates/sync` endpoint. Editing stays in WhatsApp Settings.
 */

type TabKey = 'inbox' | 'templates'

type Conversation = {
  contact: string
  name: string | null
  lastText: string | null
  lastAt: string | null
  lastDirection: string
  unread: number
}

type InboxMessage = {
  id: number
  direction: string
  text: string | null
  status: string | null
  messageType: string | null
  at: string | null
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string }
    if (body?.message) return body.message
  } catch {
    /* non-JSON body */
  }
  return res.statusText || fallback
}

function timeOf(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function statusTicks(status: string | null) {
  if (status === 'READ') return <CheckCheck className="h-3.5 w-3.5 text-sky-500" />
  if (status === 'DELIVERED' || status === 'SUCCESS' || status === 'SENT')
    return <CheckCheck className="h-3.5 w-3.5 text-slate-400" />
  if (status === 'FAILED') return <span className="text-[10px] font-bold text-rose-500">!</span>
  return <Check className="h-3.5 w-3.5 text-slate-300" />
}

export default function WhatsAppMarketingClient({
  canEdit,
  connected,
  connectionLabel,
}: {
  canEdit: boolean
  connected: boolean
  connectionLabel: string
}) {
  const [tab, setTab] = useState<TabKey>('inbox')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const [conversations, setConversations] = useState<Conversation[]>([])
  const [loadingConvs, setLoadingConvs] = useState(true)
  const [search, setSearch] = useState('')
  const [activeContact, setActiveContact] = useState<string | null>(null)
  const [thread, setThread] = useState<InboxMessage[]>([])
  const [loadingThread, setLoadingThread] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const threadEndRef = useRef<HTMLDivElement | null>(null)

  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([])
  const [loadingTemplates, setLoadingTemplates] = useState(false)
  const [syncing, setSyncing] = useState(false)

  const loadConversations = useCallback(async (quiet = false) => {
    if (!quiet) setLoadingConvs(true)
    try {
      const res = await fetch('/api/whatsapp/inbox', { cache: 'no-store' })
      if (!res.ok) throw new Error(await readError(res, 'Could not load the inbox.'))
      const body = (await res.json()) as { data?: { conversations?: Conversation[] } }
      setConversations(body.data?.conversations ?? [])
    } catch (e) {
      if (!quiet) setError(e instanceof Error ? e.message : 'Could not load the inbox.')
    } finally {
      if (!quiet) setLoadingConvs(false)
    }
  }, [])

  const loadThread = useCallback(async (contact: string, quiet = false) => {
    if (!quiet) setLoadingThread(true)
    try {
      const res = await fetch(`/api/whatsapp/inbox?contact=${encodeURIComponent(contact)}`, {
        cache: 'no-store',
      })
      if (!res.ok) throw new Error(await readError(res, 'Could not load the conversation.'))
      const body = (await res.json()) as { data?: { messages?: InboxMessage[] } }
      setThread(body.data?.messages ?? [])
    } catch (e) {
      if (!quiet) setError(e instanceof Error ? e.message : 'Could not load the conversation.')
    } finally {
      if (!quiet) setLoadingThread(false)
    }
  }, [])

  const loadTemplates = useCallback(async () => {
    setLoadingTemplates(true)
    setError('')
    try {
      const res = await fetch('/api/whatsapp-settings/templates', { cache: 'no-store' })
      if (!res.ok) throw new Error(await readError(res, 'Could not load templates.'))
      const body = (await res.json()) as { data?: WhatsAppTemplate[] }
      setTemplates(body.data ?? [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load templates.')
    } finally {
      setLoadingTemplates(false)
    }
  }, [])

  useEffect(() => {
    void loadConversations()
  }, [loadConversations])
  // Poll the list while visible; opening a thread refresh clears its unread.
  useEffect(() => {
    if (tab !== 'inbox') return
    const id = window.setInterval(() => {
      if (document.hidden) return
      void loadConversations(true)
      if (activeContact) void loadThread(activeContact, true)
    }, 15000)
    return () => window.clearInterval(id)
  }, [tab, activeContact, loadConversations, loadThread])

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [thread])

  function openConversation(contact: string) {
    setActiveContact(contact)
    setError('')
    setConversations((prev) => prev.map((c) => (c.contact === contact ? { ...c, unread: 0 } : c)))
    void loadThread(contact)
  }

  function selectTab(next: TabKey) {
    setTab(next)
    setError('')
    setNotice('')
    if (next === 'templates') void loadTemplates()
    if (next === 'inbox') void loadConversations(true)
  }

  async function sendReply() {
    const text = draft.trim()
    if (!text || !activeContact || sending) return
    setSending(true)
    setError('')
    try {
      const res = await fetch('/api/whatsapp-settings/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contactNo: activeContact, messageType: 'text', message: text }),
      })
      if (!res.ok) throw new Error(await readError(res, 'Could not send the message.'))
      setDraft('')
      await loadThread(activeContact, true)
      await loadConversations(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the message.')
    } finally {
      setSending(false)
    }
  }

  async function syncTemplates() {
    setSyncing(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/whatsapp-settings/templates/sync', { method: 'POST' })
      if (!res.ok) throw new Error(await readError(res, 'Template sync failed.'))
      const body = (await res.json()) as { message?: string }
      setNotice(body.message ?? 'Templates synced from Meta.')
      await loadTemplates()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Template sync failed.')
    } finally {
      setSyncing(false)
    }
  }

  /**
   * Newest first: the API already returns conversations in last-message order,
   * but sorting here makes the ordering explicit and immune to any provider row
   * that lacks a timestamp (those sink to the bottom instead of jumping ahead).
   */
  const ordered = useMemo(
    () =>
      [...conversations].sort((a, b) => {
        const ta = a.lastAt ? new Date(a.lastAt).getTime() : 0
        const tb = b.lastAt ? new Date(b.lastAt).getTime() : 0
        return tb - ta
      }),
    [conversations]
  )

  const visible = search.trim()
    ? ordered.filter((c) =>
        `${c.contact} ${c.name ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())
      )
    : ordered

  return (
    <div className="space-y-5">
      {/* ── Header ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-emerald-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-emerald-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-teal-500/30" style={{ animationDelay: '-3s' }} />
        </div>
        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400 shadow-lg shadow-emerald-500/40">
              <MessageCircle className="h-7 w-7 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.28em] text-emerald-300">
                Marketing
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">WhatsApp</h1>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-300">
                Patient inbox and Meta templates for the connected number.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 backdrop-blur">
            <span className={`h-2.5 w-2.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            <div className="leading-none">
              <p className="text-sm font-black">{connected ? 'Connected' : 'Not connected'}</p>
              <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {connectionLabel}
              </p>
            </div>
          </div>
        </div>
      </div>

      {notice ? (
        <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-semibold text-emerald-800">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] font-semibold text-rose-800">
          {error}
        </p>
      ) : null}

      {/* ── Tabs ── */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'inbox', label: 'Inbox', icon: Inbox },
            { key: 'templates', label: 'Templates', icon: FileText },
          ] as const
        ).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => selectTab(key)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
              tab === key
                ? 'bg-slate-900 text-white shadow-lg shadow-slate-900/20'
                : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'inbox' ? (
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          {/* Conversation list */}
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  {visible.length} conversation{visible.length === 1 ? '' : 's'}
                </span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9.5px] font-black text-emerald-700">
                  Newest first
                </span>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search number or name…"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>
            <div className="max-h-[540px] divide-y divide-slate-100 overflow-y-auto">
              {loadingConvs ? (
                <p className="flex items-center gap-2 px-4 py-8 text-[13px] font-semibold text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading conversations…
                </p>
              ) : visible.length === 0 ? (
                <p className="px-4 py-8 text-center text-[13px] font-semibold text-slate-400">
                  No conversations yet. Patient replies and sent messages will appear here.
                </p>
              ) : (
                visible.map((c) => (
                  <button
                    key={c.contact}
                    type="button"
                    onClick={() => openConversation(c.contact)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                      activeContact === c.contact ? 'bg-emerald-50/60' : ''
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-sm font-black text-white">
                      {(c.name ?? c.contact).slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold text-slate-900">
                          {c.name || c.contact}
                        </span>
                        {c.unread > 0 ? (
                          <span className="shrink-0 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-black text-white">
                            {c.unread}
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 block truncate text-[12px] text-slate-500">
                        {c.lastDirection === 'out' ? 'You: ' : ''}
                        {c.lastText ?? '—'}
                      </span>
                      <span className="mt-0.5 block text-[10px] font-semibold text-slate-400">
                        {c.contact} · {timeOf(c.lastAt)}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>

          {/* Thread */}
          <section className="flex min-h-[420px] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            {!activeContact ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 p-10 text-center">
                <Inbox className="h-10 w-10 text-slate-200" />
                <p className="text-sm font-bold text-slate-500">Select a conversation to read and reply.</p>
              </div>
            ) : (
              <>
                <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                  <div>
                    <p className="text-sm font-black text-slate-900">
                      {conversations.find((c) => c.contact === activeContact)?.name || activeContact}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-400">{activeContact}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadThread(activeContact)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Refresh
                  </button>
                </header>
                <div className="max-h-[440px] flex-1 space-y-2.5 overflow-y-auto bg-slate-50/60 p-4">
                  {loadingThread ? (
                    <p className="flex items-center gap-2 text-[13px] font-semibold text-slate-400">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading…
                    </p>
                  ) : thread.length === 0 ? (
                    <p className="py-8 text-center text-[13px] font-semibold text-slate-400">
                      No messages in this thread yet.
                    </p>
                  ) : (
                    thread.map((m) =>
                      m.direction === 'in' ? (
                        <div key={m.id} className="flex justify-start">
                          <div className="max-w-[80%] rounded-2xl rounded-tl-md bg-white px-3.5 py-2.5 shadow-sm ring-1 ring-slate-200">
                            <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-slate-800">
                              {m.text}
                            </p>
                            <p className="mt-1 text-right text-[10px] font-semibold text-slate-400">
                              {timeOf(m.at)}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div key={m.id} className="flex justify-end">
                          <div className="max-w-[80%] rounded-2xl rounded-tr-md bg-emerald-600 px-3.5 py-2.5 text-white shadow-sm">
                            <p className="whitespace-pre-wrap text-[13px] leading-relaxed">{m.text}</p>
                            <p className="mt-1 flex items-center justify-end gap-1 text-[10px] font-semibold text-emerald-100">
                              {timeOf(m.at)} {statusTicks(m.status)}
                            </p>
                          </div>
                        </div>
                      )
                    )
                  )}
                  <div ref={threadEndRef} />
                </div>
                {canEdit && connected ? (
                  <div className="flex items-center gap-2 border-t border-slate-100 p-3">
                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          void sendReply()
                        }
                      }}
                      placeholder="Type a reply… (Enter to send)"
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                    />
                    <button
                      type="button"
                      onClick={sendReply}
                      disabled={sending || !draft.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      Send
                    </button>
                  </div>
                ) : (
                  <p className="border-t border-slate-100 px-5 py-3 text-[12px] font-semibold text-slate-400">
                    {!connected ? (
                      <>
                        Connect WhatsApp first —{' '}
                        <Link href="/whatsapp-settings" className="font-bold text-emerald-600 hover:underline">
                          open WhatsApp Settings
                        </Link>
                      </>
                    ) : (
                      'You can view this inbox but not reply.'
                    )}
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      ) : null}

      {tab === 'templates' ? (
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                <FileText className="h-4 w-4 text-emerald-500" /> Meta Templates
              </h2>
              <p className="mt-0.5 text-[12px] text-slate-500">
                Approved message templates synced from the connected WABA.
              </p>
            </div>
            {canEdit ? (
              <button
                type="button"
                onClick={syncTemplates}
                disabled={syncing || !connected}
                title={!connected ? 'Connect WhatsApp first' : 'Pull the latest templates from Meta'}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                {syncing ? 'Syncing…' : 'Sync from Meta'}
              </button>
            ) : null}
          </header>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-3 font-black">Template</th>
                  <th className="px-5 py-3 font-black">Category</th>
                  <th className="px-5 py-3 font-black">Status</th>
                  <th className="px-5 py-3 font-black">Language</th>
                  <th className="px-5 py-3 font-black">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingTemplates ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center font-semibold text-slate-400">
                      Loading templates…
                    </td>
                  </tr>
                ) : templates.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center font-semibold text-slate-400">
                      No templates yet. {connected ? 'Sync them from Meta.' : 'Connect WhatsApp, then sync.'}
                    </td>
                  </tr>
                ) : (
                  templates.map((t) => (
                    <tr key={t.templateKey} className="align-top hover:bg-slate-50/60">
                      <td className="px-5 py-3">
                        <p className="font-bold text-slate-900">{t.templateName}</p>
                        <p className="font-mono text-[11px] text-slate-400">{t.templateKey}</p>
                      </td>
                      <td className="px-5 py-3">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                          {t.templateCategory}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            t.status === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700'
                              : t.status === 'NOT_REGISTERED'
                                ? 'bg-slate-100 text-slate-500'
                                : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 font-semibold text-slate-500">{t.language}</td>
                      <td className="max-w-md px-5 py-3 text-slate-600">
                        <p className="line-clamp-3 whitespace-pre-wrap">{t.messageText}</p>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  )
}
