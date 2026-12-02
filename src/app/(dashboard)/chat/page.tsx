'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  CheckCheck,
  MessageCircle,
  Search,
  Send,
  UserRound,
  Users,
} from 'lucide-react'

/**
 * Hospital staff chat (/chat), ported from the legacy Vite screen - which was
 * static mock data - into a real 1:1 messenger between active members of the
 * same hospital, with persisted history, unread badges, profile pictures,
 * names and roles.
 *
 * Delivery is poll-based, not sockets: this deployment runs stock
 * `next dev` / `next start` with no socket server, so the open thread
 * refetches every 3s and the conversation list every 10s. On a hospital LAN
 * that is effectively live, with none of the connection-state machinery (or
 * failure modes) a socket layer would need.
 */

type Peer = {
  id: number
  name: string
  role: string
  isAdmin: boolean
  hasAvatar: boolean
}

type Conversation = {
  peer: Peer
  lastBody: string | null
  lastAt: string | null
  lastFromMe: boolean
  unread: number
  total: number
}

type Message = {
  id: number
  fromMe: boolean
  body: string
  createdAt: string
  read: boolean
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function timeAgo(iso: string | null): string {
  if (!iso) return ''
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ''
  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000))
  if (secs < 60) return 'just now'
  const mins = Math.floor(secs / 60)
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

function bubbleTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
}

function dayLabel(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  if (sameDay(d, today)) return 'Today'
  if (sameDay(d, yesterday)) return 'Yesterday'
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Teammate photo with initials fallback (404 hides the <img>). */
function PeerAvatar({ peer, size, text }: { peer: Peer; size: string; text: string }) {
  const [imgOk, setImgOk] = useState(true)
  return (
    <span className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-400 font-black text-white shadow-md ${size} ${text}`}>
      {initialsOf(peer.name)}
      {peer.hasAvatar && imgOk && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/chat/avatar/${peer.id}`}
          alt={`${peer.name} profile picture`}
          onError={() => setImgOk(false)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </span>
  )
}

export default function ChatPage() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [totalUnread, setTotalUnread] = useState(0)
  const [loadingList, setLoadingList] = useState(true)
  const [searchInput, setSearchInput] = useState('')

  const [peerId, setPeerId] = useState<number | null>(null)
  const [peer, setPeer] = useState<Peer | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loadingThread, setLoadingThread] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const stickRef = useRef(true)

  const loadConversations = useCallback(async (quiet = false) => {
    if (!quiet) setLoadingList(true)
    try {
      const r = await fetch('/api/chat/conversations').then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to load chats')
      setConversations(r.data ?? [])
      setTotalUnread(r.totalUnread ?? 0)
    } catch (e) {
      if (!quiet) setError((e as Error).message)
    } finally {
      if (!quiet) setLoadingList(false)
    }
  }, [])

  const loadThread = useCallback(
    async (id: number, before?: number) => {
      if (before === undefined) setLoadingThread(true)
      else setLoadingOlder(true)
      try {
        const params = new URLSearchParams({ with: String(id), limit: '50' })
        if (before !== undefined) params.set('before', String(before))
        const r = await fetch(`/api/chat/messages?${params}`).then((x) => x.json())
        if (!r.success) throw new Error(r.error || r.message || 'Failed to load messages')
        setPeer(r.peer)
        const page: Message[] = r.data ?? []
        setMessages((prev) => (before === undefined ? page : [...page, ...prev]))
        setHasMore(Boolean(r.hasMore))
        // Anything newly arrived from the peer is now on screen: clear it.
        const fresh = page.some((m) => !m.fromMe && !m.read)
        if (fresh) {
          await fetch('/api/chat/read', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ with: id }),
          }).catch(() => {})
          void loadConversations(true)
        }
        return page
      } catch (e) {
        setError((e as Error).message)
        return []
      } finally {
        if (before === undefined) setLoadingThread(false)
        else setLoadingOlder(false)
      }
    },
    [loadConversations]
  )

  // Initial directory load.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadConversations()
  }, [loadConversations])

  // Open thread (re)load + 3s poll while a peer is selected.
  useEffect(() => {
    if (peerId === null) return
    stickRef.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadThread(peerId)
    const t = setInterval(() => {
      void loadThread(peerId)
    }, 3000)
    return () => clearInterval(t)
  }, [peerId, loadThread])

  // Conversation list refreshes every 10s for badges and ordering.
  useEffect(() => {
    const t = setInterval(() => {
      void loadConversations(true)
    }, 10000)
    return () => clearInterval(t)
  }, [loadConversations])

  // Smart auto-scroll: stick to the bottom on open/send, and on polls only
  // when the reader was already near the bottom.
  useEffect(() => {
    const el = scrollRef.current
    if (el && stickRef.current) el.scrollTop = el.scrollHeight
  }, [messages])

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (peerId === null || sending || !draft.trim()) return
    setSending(true)
    setError(null)
    try {
      const r = await fetch('/api/chat/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: peerId, body: draft }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.error || r.message || 'Failed to send')
      stickRef.current = true
      setDraft('')
      setMessages((prev) => [...prev, r.data])
      void loadConversations(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send')
    } finally {
      setSending(false)
    }
  }

  const loadOlder = () => {
    if (peerId === null || messages.length === 0 || loadingOlder) return
    stickRef.current = false
    void loadThread(peerId, messages[0].id)
  }

  const filtered = useMemo(() => {
    const q = searchInput.trim().toLowerCase()
    if (!q) return conversations
    return conversations.filter((c) => c.peer.name.toLowerCase().includes(q))
  }, [conversations, searchInput])

  const activeConv = useMemo(
    () => conversations.find((c) => c.peer.id === peerId) ?? null,
    [conversations, peerId]
  )

  // Group bubbles under Today / Yesterday / date headers.
  const groups = useMemo(() => {
    const out: { label: string; items: Message[] }[] = []
    for (const m of messages) {
      const label = dayLabel(m.createdAt)
      const last = out[out.length - 1]
      if (last && last.label === label) last.items.push(m)
      else out.push({ label, items: [m] })
    }
    return out
  }, [messages])

  return (
    <div className="flex h-[calc(100vh-7rem)] min-h-[500px] flex-col">
      {error && (
        <div className="mb-3 flex shrink-0 items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg px-2 hover:bg-red-100">✕</button>
        </div>
      )}

      <div className="chatting-panel min-h-0 flex-1 overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <div className="flex h-full min-h-0">
          {/* ── Left: directory + threads ── */}
          <div className={`min-h-0 w-full flex-col border-r border-slate-100 md:flex md:w-[320px] md:shrink-0 ${peerId === null ? 'flex' : 'hidden'}`}>
            <div className="shrink-0 border-b border-slate-100 bg-gradient-to-r from-sky-50/70 via-white to-cyan-50/50 p-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-[0.16em] text-slate-500">
                  <MessageCircle className="h-4 w-4 text-sky-500" /> Staff Chat
                </h2>
                {totalUnread > 0 && (
                  <span className="rounded-full bg-red-500 px-2.5 py-0.5 text-[11px] font-black text-white">
                    {totalUnread} new
                  </span>
                )}
              </div>
              <div className="relative mt-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by name..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pl-9 pr-3 text-[13px] font-medium outline-none placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                />
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {loadingList ? (
                <div className="space-y-2 p-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="flex animate-pulse items-center gap-3">
                      <div className="h-11 w-11 rounded-full bg-slate-200" />
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3 w-2/3 rounded bg-slate-200" />
                        <div className="h-2 w-1/2 rounded bg-slate-100" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filtered.length === 0 ? (
                <div className="px-4 py-12 text-center">
                  <Users className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-2 text-sm font-bold text-slate-600">No teammates found</p>
                  <p className="mt-0.5 text-xs text-slate-400">Try a different search.</p>
                </div>
              ) : (
                <ul>
                  {filtered.map((c) => (
                    <li key={c.peer.id}>
                      <button
                        onClick={() => setPeerId(c.peer.id)}
                        className={`relative flex w-full items-center gap-3 border-b border-slate-50 px-4 py-3 text-left transition-colors hover:bg-sky-50/60 ${
                          peerId === c.peer.id ? 'bg-gradient-to-r from-sky-100/80 to-cyan-50/40' : ''
                        }`}
                      >
                        {peerId === c.peer.id && (
                          <span aria-hidden className="absolute left-0 top-1/2 h-10 w-1 -translate-y-1/2 rounded-full bg-gradient-to-b from-sky-500 to-cyan-400 shadow-[0_0_8px_1px_rgba(14,165,233,0.5)]" />
                        )}
                        <span className="relative shrink-0">
                          <PeerAvatar peer={c.peer} size="h-11 w-11" text="text-sm" />
                          {c.unread > 0 && (
                            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-black text-white ring-2 ring-white">
                              {c.unread > 99 ? '99+' : c.unread}
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-bold text-slate-900">
                              {c.peer.name}
                            </span>
                            {c.lastAt && <span className="shrink-0 text-[11px] font-semibold text-slate-400">{timeAgo(c.lastAt)}</span>}
                          </span>
                          <span className={`block truncate text-[13px] ${c.unread > 0 ? 'font-bold text-slate-800' : 'text-slate-500'}`}>
                            {c.lastBody ? `${c.lastFromMe ? 'You: ' : ''}${c.lastBody}` : 'Start the conversation…'}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* ── Center: thread ── */}
          <div className={`min-h-0 min-w-0 flex-1 flex-col ${peerId === null ? 'hidden md:flex' : 'flex'}`}>
            {peerId === null || !peer ? (
              <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-6 py-16 text-center">
                <div aria-hidden className="pointer-events-none absolute inset-0">
                  <div className="absolute left-[15%] top-[10%] h-40 w-40 rounded-full bg-sky-200/50 blur-3xl" />
                  <div className="absolute bottom-[10%] right-[12%] h-48 w-48 rounded-full bg-cyan-200/50 blur-3xl" />
                </div>
                <span className="relative flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-sky-500 to-cyan-500 text-white shadow-xl shadow-sky-500/30">
                  <MessageCircle className="h-8 w-8" />
                </span>
                <h3 className="relative mt-4 text-lg font-black text-slate-800">Hospital staff chat</h3>
                <p className="relative mt-1 max-w-sm text-sm text-slate-500">
                  Pick a teammate on the left to message. History is kept per conversation, with
                  unread badges until you read them.
                </p>
              </div>
            ) : (
              <>
                <div className="flex shrink-0 items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-sky-50/80 via-white to-cyan-50/60 px-4 py-3">
                  <button onClick={() => setPeerId(null)} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 md:hidden" aria-label="Back to chats">
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <span className="relative">
                    <PeerAvatar peer={peer} size="h-10 w-10" text="text-sm" />
                    <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" title="Teammate" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900">{peer.name}</p>
                  </div>
                </div>

                <div
                  ref={scrollRef}
                  onScroll={handleScroll}
                  className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 [background-color:#f0f4f8] [background-image:radial-gradient(rgba(14,165,233,0.10)_1px,transparent_1px)] [background-size:18px_18px]"
                >
                  {hasMore && (
                    <div className="text-center">
                      <button
                        onClick={loadOlder}
                        disabled={loadingOlder}
                        className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-bold text-sky-700 shadow-sm hover:bg-sky-50 disabled:opacity-60"
                      >
                        {loadingOlder ? 'Loading…' : 'Load older messages'}
                      </button>
                    </div>
                  )}
                  {loadingThread ? (
                    <div className="flex h-full items-center justify-center">
                      <div className="h-8 w-8 animate-spin rounded-full border-2 border-sky-600 border-t-transparent" />
                    </div>
                  ) : messages.length === 0 ? (
                    <p className="rounded-2xl bg-white px-4 py-8 text-center text-sm text-slate-500 shadow-sm">
                      No messages yet with {peer.name}. Say hello below - it stays in history.
                    </p>
                  ) : (
                    groups.map((g) => (
                      <div key={g.label}>
                        <p className="mb-3 text-center text-[11px] font-black uppercase tracking-wider text-slate-400">
                          <span className="rounded-full bg-white px-3 py-1 shadow-sm">{g.label}</span>
                        </p>
                        <div className="space-y-2">
                          {g.items.map((m) => (
                            <div key={m.id} className={`flex ${m.fromMe ? 'justify-end' : 'justify-start'}`}>
                              <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 shadow-sm ${
                                m.fromMe
                                  ? 'rounded-br-md bg-gradient-to-r from-sky-500 to-cyan-500 text-white'
                                  : 'rounded-bl-md border border-slate-100 bg-white text-slate-800'
                              }`}>
                                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{m.body}</p>
                                <p className={`mt-1 flex items-center justify-end gap-1 text-[10px] font-semibold ${m.fromMe ? 'text-white/80' : 'text-slate-400'}`}>
                                  {bubbleTime(m.createdAt)}
                                  {m.fromMe && (m.read ? <CheckCheck className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />)}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleSend} className="flex shrink-0 items-center gap-2 border-t border-slate-100 bg-white p-3">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Message ${peer.name}…`}
                    maxLength={2000}
                    className="min-w-0 flex-1 rounded-full border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm shadow-inner outline-none placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    title="Send"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow-md shadow-sky-500/30 transition-all hover:brightness-110 hover:shadow-lg active:scale-95 disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </>
            )}
          </div>

          {/* ── Right: peer card ── */}
          <div className="hidden w-[260px] shrink-0 flex-col border-l border-slate-100 bg-slate-50/40 p-5 lg:flex">
            {peer ? (
              <>
                <div className="flex flex-col items-center text-center">
                  <PeerAvatar peer={peer} size="h-20 w-20" text="text-2xl" />
                  <p className="mt-3 font-bold text-slate-900">{peer.name}</p>
                </div>
                <dl className="mt-5 space-y-2 text-[13px]">
                  <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 shadow-sm">
                    <dt className="flex items-center gap-1.5 font-semibold text-slate-500">
                      <MessageCircle className="h-3.5 w-3.5" /> Exchanged
                    </dt>
                    <dd className="font-bold tabular-nums text-slate-800">{activeConv?.total ?? messages.length}</dd>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 shadow-sm">
                    <dt className="flex items-center gap-1.5 font-semibold text-slate-500">
                      <UserRound className="h-3.5 w-3.5" /> Unread
                    </dt>
                    <dd className="font-bold tabular-nums text-slate-800">{activeConv?.unread ?? 0}</dd>
                  </div>
                </dl>
                <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
                  Only active members of your hospital appear here. History is kept for every conversation.
                </p>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <UserRound className="h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-500">Teammate details</p>
                <p className="mt-0.5 text-xs text-slate-400">Select a conversation to see profile and counts.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
