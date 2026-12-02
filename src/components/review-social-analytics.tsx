'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Eye, Star, Share2, Phone, ThumbsUp, Download, Smartphone, MousePointerClick,
  ArrowLeft, CalendarDays, Users, MonitorSmartphone, Globe, History,
} from 'lucide-react'
import type { ProfileAnalytics } from '@/lib/review-social'

const EVENT_META: Record<string, { label: string; icon: typeof Eye }> = {
  view: { label: 'Views', icon: Eye },
  review_click: { label: 'Review taps', icon: Star },
  social_click: { label: 'Social taps', icon: ThumbsUp },
  call_click: { label: 'Call taps', icon: Phone },
  share: { label: 'Shares', icon: Share2 },
  save_contact: { label: 'Saves', icon: Download },
  install: { label: 'Installs', icon: Smartphone },
  fab_click: { label: 'Floating button taps', icon: MousePointerClick },
}

const PLATFORM_COLORS: Record<string, string> = {
  facebook: '#1877F2',
  instagram: '#E1306C',
  youtube: '#FF0000',
  linkedin: '#0A66C2',
  x: '#000000',
}

function platformColor(p: string): string {
  return PLATFORM_COLORS[p.trim().toLowerCase()] || '#0F766E'
}

export default function ReviewSocialAnalytics({
  hospitalName,
  publicSlug,
}: {
  hospitalName: string
  publicSlug: string
}) {
  const [days, setDays] = useState(30)
  const [data, setData] = useState<ProfileAnalytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [custom, setCustom] = useState(false)
  const today = useMemo(() => new Date().toISOString().slice(0, 10), [])
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [subs, setSubs] = useState<{
    summary: { total: number; avg: number; promoters: number; critics: number }
    data: Array<{
      id: string
      rating: number
      name: string
      email: string | null
      phone: string | null
      review: string | null
      at: string
      comments: Array<{ id: string; author: string; comment: string; at: string }>
    }>
    total: number
    pages: number
  } | null>(null)
  const [subPage, setSubPage] = useState(1)
  const [subsLoading, setSubsLoading] = useState(true)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [commentBusy, setCommentBusy] = useState<string | null>(null)

  const load = useCallback(async (query: string) => {
    setLoading(true)
    setError(null)
    try {
      const r = await fetch(`/api/review-social/analytics${query}`, { cache: 'no-store' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to load analytics')
      setData(r.data as ProfileAnalytics)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load analytics')
    } finally {
      setLoading(false)
    }
  }, [])

  const queryFor = useCallback((d: number, c: boolean, f: string, t: string) => {
    if (c && /^\d{4}-\d{2}-\d{2}$/.test(f) && /^\d{4}-\d{2}-\d{2}$/.test(t) && f <= t) {
      return `?from=${f}&to=${t}`
    }
    return `?days=${d}`
  }, [])

  useEffect(() => {
    // Data fetch on mount / range change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(queryFor(days, custom, from, to))
  }, [days, custom, from, to, load, queryFor])

  const loadSubs = useCallback(async (page: number) => {
    setSubsLoading(true)
    try {
      const r = await fetch(`/api/review-social/submissions?page=${page}&limit=10`, { cache: 'no-store' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to load submissions')
      setSubs(r.data)
    } catch {
      setSubs(null)
    } finally {
      setSubsLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadSubs(subPage)
  }, [subPage, loadSubs])

  const addComment = async (submissionId: string) => {
    const text = (drafts[submissionId] || '').trim()
    if (!text || commentBusy) return
    setCommentBusy(submissionId)
    try {
      const r = await fetch(`/api/review-social/submissions/${submissionId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment: text }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Could not add comment')
      setDrafts((d) => ({ ...d, [submissionId]: '' }))
      await loadSubs(subPage)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add comment')
    } finally {
      setCommentBusy(null)
    }
  }

  const applyCustom = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      setError('Pick a valid From and To date')
      return
    }
    if (from > to) {
      setError('From date must be before To date')
      return
    }
    setCustom(true)
  }

  const totals = useMemo(() => data?.totals ?? {}, [data])
  const taps = useMemo(
    () =>
      ['review_click', 'social_click', 'call_click', 'share', 'save_contact', 'install'].reduce(
        (n, k) => n + (totals[k] ?? 0),
        0,
      ),
    [totals],
  )
  const maxDay = useMemo(
    () => Math.max(1, ...(data?.daily.map((d) => Math.max(d.views, d.clicks)) ?? [1])),
    [data],
  )
  const maxPlatform = useMemo(
    () => Math.max(1, ...(data?.platforms.map((p) => p.count) ?? [1])),
    [data],
  )
  const maxDevice = useMemo(
    () => Math.max(1, ...(data?.devices.map((d) => d.count) ?? [1])),
    [data],
  )
  const rangeLabel = data ? `${data.from} → ${data.to}` : ''

  const kpis = [
    { key: 'view', value: totals.view ?? 0, sub: `all-time ${(data?.allTime.view ?? 0).toLocaleString()}` },
    { key: 'review_click', value: totals.review_click ?? 0, sub: `all-time ${(data?.allTime.review_click ?? 0).toLocaleString()}` },
    { key: 'social_click', value: totals.social_click ?? 0, sub: `all-time ${(data?.allTime.social_click ?? 0).toLocaleString()}` },
    { key: 'call_click', value: totals.call_click ?? 0, sub: `all-time ${(data?.allTime.call_click ?? 0).toLocaleString()}` },
    { key: 'share', value: totals.share ?? 0, sub: `all-time ${(data?.allTime.share ?? 0).toLocaleString()}` },
    { key: 'save_contact', value: totals.save_contact ?? 0, sub: `all-time ${(data?.allTime.save_contact ?? 0).toLocaleString()}` },
    { key: 'install', value: totals.install ?? 0, sub: `all-time ${(data?.allTime.install ?? 0).toLocaleString()}` },
    { key: 'fab_click', value: totals.fab_click ?? 0, sub: `all-time ${(data?.allTime.fab_click ?? 0).toLocaleString()}` },
  ]

  // Gradient theme per KPI card — icon tile + animated top accent.
  const CARD_THEMES: Record<string, string> = {
    view: 'from-teal-500 to-emerald-500',
    taps: 'from-amber-500 to-orange-500',
    visitors: 'from-sky-500 to-indigo-500',
    review_click: 'from-amber-400 to-rose-500',
    social_click: 'from-fuchsia-500 to-violet-500',
    call_click: 'from-emerald-500 to-cyan-500',
    share: 'from-blue-500 to-indigo-500',
    save_contact: 'from-rose-500 to-pink-500',
    install: 'from-violet-500 to-purple-500',
    fab_click: 'from-cyan-500 to-teal-500',
  }

  const kpiCards = [
    {
      key: 'view',
      label: `Views · ${data?.days ?? days}d`,
      value: totals.view ?? 0,
      sub: `all-time ${(data?.allTime.view ?? 0).toLocaleString()}`,
      icon: Eye,
    },
    {
      key: 'taps',
      label: `Taps · ${data?.days ?? days}d`,
      value: taps,
      sub: totals.view
        ? `${Math.round((taps / Math.max(1, totals.view)) * 100)}% tap-through`
        : 'no views yet',
      icon: MousePointerClick,
    },
    {
      key: 'visitors',
      label: 'Visitors ≈',
      value: data?.visitors ?? 0,
      sub: 'distinct IPs in range',
      icon: Users,
    },
    ...kpis.slice(1).map((k) => ({
      key: k.key,
      label: EVENT_META[k.key]?.label ?? k.key,
      value: k.value,
      sub: k.sub,
      icon: EVENT_META[k.key]?.icon ?? MousePointerClick,
    })),
  ]

  return (
    <div className="space-y-5">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-teal-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-emerald-500/30" style={{ animationDelay: '-3s' }} />
        </div>
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 via-emerald-500 to-cyan-400 shadow-lg">
              <MousePointerClick className="h-7 w-7 text-white" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.28em] text-teal-300">Review and Social</p>
              <h1 className="mt-1.5 truncate text-2xl font-black tracking-tight sm:text-[28px]">Profile analytics</h1>
              <p className="mt-1 max-w-xl truncate text-[13px] text-slate-300">
                {hospitalName} · <span className="font-mono text-teal-200">/v/{publicSlug}</span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                onClick={() => { setDays(d); setCustom(false) }}
                className={`rounded-xl px-3.5 py-2 text-xs font-black uppercase tracking-wider transition ${
                  days === d && !custom
                    ? 'bg-gradient-to-r from-teal-500 to-emerald-400 text-white shadow'
                    : 'border border-white/10 bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]'
                }`}
              >
                {d}D
              </button>
            ))}
            <span className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-1.5">
              <CalendarDays className="h-4 w-4 shrink-0 text-teal-300" />
              <input
                type="date"
                value={from}
                max={today}
                onChange={(e) => setFrom(e.target.value)}
                className="bg-transparent text-xs font-bold text-white outline-none [color-scheme:dark]"
                aria-label="From date"
              />
              <span className="text-xs text-slate-400">→</span>
              <input
                type="date"
                value={to}
                max={today}
                onChange={(e) => setTo(e.target.value)}
                className="bg-transparent text-xs font-bold text-white outline-none [color-scheme:dark]"
                aria-label="To date"
              />
              <button
                onClick={applyCustom}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-black uppercase tracking-wider transition ${
                  custom
                    ? 'bg-gradient-to-r from-teal-500 to-emerald-400 text-white shadow'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                Go
              </button>
            </span>
            <Link
              href="/review-social"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-2 text-xs font-black uppercase tracking-wider text-white transition hover:bg-white/[0.12]"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </Link>
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
        </div>
      ) : null}

      <style>{`
        @keyframes kpiRise {
          from { opacity: 0; transform: translateY(10px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes kpiShimmer {
          0% { background-position: 0% 50%; }
          100% { background-position: 200% 50%; }
        }
        @keyframes kpiSheen {
          0% { transform: translateX(-130%) skewX(-12deg); }
          100% { transform: translateX(260%) skewX(-12deg); }
        }
        .kpi-card { animation: kpiRise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .kpi-accent {
          background-size: 200% 100%;
          animation: kpiShimmer 4s linear infinite;
        }
        .kpi-sheen {
          position: absolute;
          inset: 0 auto 0 0;
          width: 45%;
          pointer-events: none;
          background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.65), transparent);
          transform: translateX(-130%) skewX(-12deg);
          opacity: 0;
        }
        .kpi-card:hover .kpi-sheen { opacity: 1; animation: kpiSheen 0.9s ease; }
        .kpi-card:hover .kpi-icon { transform: scale(1.12) rotate(-6deg); }
        .kpi-card:hover .kpi-value { transform: translateY(-1px); }
        @media (prefers-reduced-motion: reduce) {
          .kpi-card, .kpi-accent, .kpi-card:hover .kpi-sheen { animation: none !important; }
        }
      `}</style>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {kpiCards.map((c, i) => {
          const Icon = c.icon
          const gradient = CARD_THEMES[c.key] ?? 'from-teal-500 to-emerald-500'
          return (
            <div
              key={c.key}
              className="kpi-card group relative overflow-hidden rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-slate-300 hover:shadow-lg"
              style={{ animationDelay: `${i * 45}ms` }}
            >
              <span aria-hidden className={`kpi-accent absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${gradient}`} />
              <span aria-hidden className="kpi-sheen" />
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <span className="line-clamp-2">{c.label}</span>
                </p>
                <span className={`kpi-icon flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${gradient} text-white shadow-sm transition-transform duration-300`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="kpi-value mt-1 text-xl font-black tabular-nums text-slate-800 transition-transform duration-300">
                {loading ? <span className="inline-block h-6 w-12 animate-pulse rounded bg-slate-100 align-middle" /> : c.value.toLocaleString()}
              </p>
              <p className="mt-0.5 truncate text-[10px] text-slate-400">{c.sub}</p>
            </div>
          )
        })}
      </div>

      {/* Review submissions report */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700">
          <Star className="h-4 w-4 text-amber-500" /> Review submissions
          {subs ? (
            <span className="ml-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-700">{subs.total}</span>
          ) : null}
        </h2>
        {subsLoading && !subs ? (
          <div className="mt-3 h-24 animate-pulse rounded-xl bg-slate-100" />
        ) : !subs || subs.total === 0 ? (
          <p className="mt-3 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-400">
            No reviews submitted yet — they appear here when visitors use the Review button.
          </p>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 px-3 py-2 text-center">
                <p className="text-xl font-black tabular-nums text-slate-800">{subs.summary.total}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total</p>
              </div>
              <div className="rounded-xl bg-amber-50 px-3 py-2 text-center">
                <p className="text-xl font-black tabular-nums text-amber-600">{subs.summary.avg.toFixed(1)} ★</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-500">Average</p>
              </div>
              <div className="rounded-xl bg-emerald-50 px-3 py-2 text-center">
                <p className="text-xl font-black tabular-nums text-emerald-600">{subs.summary.promoters}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-500">4–5 ★ · Google</p>
              </div>
              <div className="rounded-xl bg-red-50 px-3 py-2 text-center">
                <p className="text-xl font-black tabular-nums text-red-500">{subs.summary.critics}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-red-400">1–3 ★ · Internal</p>
              </div>
            </div>
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-slate-50 text-[11px] font-black uppercase tracking-wider text-slate-500">
                    <th className="px-3 py-2.5">Rating</th>
                    <th className="px-3 py-2.5">Visitor review</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Date</th>
                    <th className="px-3 py-2.5">Admin comments</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {subs.data.map((s) => (
                    <tr key={s.id} className="align-top transition-colors hover:bg-slate-50/60">
                      <td className="px-3 py-3 whitespace-nowrap">
                        <p className="text-sm font-black text-amber-500">
                          {'★'.repeat(Math.max(0, Math.min(5, s.rating)))}
                          <span className="text-slate-300">{'★'.repeat(Math.max(0, 5 - Math.min(5, s.rating)))}</span>
                        </p>
                        <p className="mt-0.5 text-[11px] font-bold text-slate-400 tabular-nums">{s.rating}/5</p>
                      </td>
                      <td className="max-w-xs px-3 py-3">
                        {s.review ? <p className="leading-relaxed text-slate-700">“{s.review}”</p> : null}
                        <p className="mt-1 text-xs font-bold text-slate-600">— {s.name}</p>
                        <p className="text-[11px] font-semibold text-slate-400">
                          {[s.phone, s.email].filter(Boolean).join(' · ') || 'no contact given'}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-xs whitespace-nowrap text-slate-400 tabular-nums">
                        {new Date(s.at).toLocaleString()}
                      </td>
                      <td className="min-w-56 px-3 py-3">
                        {s.comments.length > 0 ? (
                          <ul className="space-y-1.5">
                            {s.comments.map((c) => (
                              <li key={c.id} className="rounded-lg bg-teal-50/70 px-2.5 py-1.5">
                                <p className="text-xs leading-relaxed text-slate-700">{c.comment}</p>
                                <p className="mt-0.5 text-[10px] font-bold text-teal-700">
                                  {c.author} · <span className="font-semibold text-slate-400 tabular-nums">{new Date(c.at).toLocaleString()}</span>
                                </p>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-[11px] text-slate-400">No comments yet.</p>
                        )}
                        <div className="mt-2 flex gap-1.5">
                          <input
                            value={drafts[s.id] ?? ''}
                            onChange={(e) => setDrafts((d) => ({ ...d, [s.id]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void addComment(s.id)
                            }}
                            maxLength={1000}
                            placeholder="Add a comment… (Enter)"
                            className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                          />
                          <button
                            onClick={() => void addComment(s.id)}
                            disabled={commentBusy === s.id || !(drafts[s.id] || '').trim()}
                            className="shrink-0 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-500 px-3 py-1.5 text-xs font-black text-white shadow transition hover:brightness-110 disabled:opacity-40"
                          >
                            {commentBusy === s.id ? '…' : 'Add'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {subs.pages > 1 ? (
              <div className="mt-3 flex items-center justify-between">
                <button
                  onClick={() => setSubPage((p) => Math.max(1, p - 1))}
                  disabled={subPage <= 1}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
                >
                  ← Prev
                </button>
                <p className="text-xs font-bold text-slate-400 tabular-nums">Page {subPage} of {subs.pages}</p>
                <button
                  onClick={() => setSubPage((p) => Math.min(subs.pages, p + 1))}
                  disabled={subPage >= subs.pages}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
                >
                  Next →
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>

      {/* Daily chart */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700">
          <CalendarDays className="h-4 w-4 text-teal-600" /> Daily activity · {rangeLabel || `last ${data?.days ?? days} days`}
        </h2>
        <div className="mt-1 flex items-center gap-4 text-[11px] font-bold text-slate-500">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-teal-500" /> Views</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Taps</span>
        </div>
        {loading ? (
          <div className="mt-4 h-40 animate-pulse rounded-xl bg-slate-100" />
        ) : (data?.daily.length ?? 0) === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-400">
            No activity yet — share the public URL or QR to get the first views.
          </p>
        ) : (
          <div className="mt-4">
            <div className="flex h-40 items-end gap-[3px]">
              {data!.daily.map((d) => (
                <div key={d.date} title={`${d.date}: ${d.views} views, ${d.clicks} taps`} className="flex min-w-0 flex-1 items-end justify-center gap-[2px]">
                  <div
                    className="w-full max-w-3 rounded-t bg-teal-500/90"
                    style={{ height: `${Math.max(2, Math.round((d.views / maxDay) * 100))}%`, opacity: d.views ? 1 : 0.15 }}
                  />
                  <div
                    className="w-full max-w-3 rounded-t bg-amber-400"
                    style={{ height: `${Math.max(2, Math.round((d.clicks / maxDay) * 100))}%`, opacity: d.clicks ? 1 : 0.15 }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] font-bold text-slate-400 tabular-nums">
              <span>{data!.daily[0]?.date.slice(5)}</span>
              <span>{data!.daily[data!.daily.length - 1]?.date.slice(5)}</span>
            </div>
          </div>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Platform breakdown */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-700">Social taps by platform</h2>
          {loading ? (
            <div className="mt-3 h-24 animate-pulse rounded-xl bg-slate-100" />
          ) : (data?.platforms.length ?? 0) === 0 ? (
            <p className="mt-3 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-400">No social taps in this range.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {data!.platforms.map((p) => (
                <li key={p.platform}>
                  <div className="flex items-center justify-between text-[13px] font-bold text-slate-700">
                    <span className="flex items-center gap-2 capitalize">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: platformColor(p.platform) }} />
                      {p.platform}
                    </span>
                    <span className="tabular-nums">{p.count.toLocaleString()}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.round((p.count / maxPlatform) * 100)}%`, backgroundColor: platformColor(p.platform) }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent activity */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700">
            <History className="h-4 w-4 text-teal-600" /> Recent activity
          </h2>
          {loading ? (
            <div className="mt-3 h-24 animate-pulse rounded-xl bg-slate-100" />
          ) : (data?.recent.length ?? 0) === 0 ? (
            <p className="mt-3 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-400">Nothing recorded yet.</p>
          ) : (
            <ul className="mt-3 max-h-72 divide-y divide-slate-100 overflow-y-auto">
              {data!.recent.map((r, i) => (
                <li key={`${r.at}-${i}`} className="flex items-center justify-between gap-2 py-2 text-[13px]">
                  <span className="min-w-0 font-bold text-slate-700">
                    {EVENT_META[r.event]?.label ?? r.event}
                    {r.platform ? <span className="ml-1.5 font-semibold capitalize text-slate-400">· {r.platform}</span> : null}
                    <span className="ml-1.5 hidden font-semibold text-slate-400 sm:inline">
                      {r.device ? `· ${r.device}` : ''}{r.browser ? ` · ${r.browser}` : ''}
                    </span>
                    {r.ip ? <span className="ml-1.5 font-mono text-[11px] font-semibold text-slate-400">· {r.ip}</span> : null}
                  </span>
                  <span className="shrink-0 text-xs text-slate-400 tabular-nums">
                    {new Date(r.at).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Devices */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700">
            <MonitorSmartphone className="h-4 w-4 text-teal-600" /> Devices
          </h2>
          {loading ? (
            <div className="mt-3 h-24 animate-pulse rounded-xl bg-slate-100" />
          ) : (data?.devices.length ?? 0) === 0 ? (
            <p className="mt-3 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-400">No data in this range.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {data!.devices.map((d) => (
                <li key={d.device}>
                  <div className="flex items-center justify-between text-[13px] font-bold text-slate-700">
                    <span className="flex items-center gap-2">
                      <Smartphone className="h-3.5 w-3.5 text-teal-600" />
                      {d.device}
                    </span>
                    <span className="tabular-nums">{d.count.toLocaleString()}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-400"
                      style={{ width: `${Math.round((d.count / maxDevice) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Browsers + systems */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-700">Browsers</h2>
          {loading ? (
            <div className="mt-3 h-24 animate-pulse rounded-xl bg-slate-100" />
          ) : (data?.browsers.length ?? 0) === 0 ? (
            <p className="mt-3 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-400">No data in this range.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data!.browsers.map((b) => (
                <li key={b.name} className="flex items-center justify-between text-[13px] font-bold text-slate-700">
                  <span>{b.name}</span>
                  <span className="tabular-nums">{b.count.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
          <h2 className="mt-5 text-xs font-black uppercase tracking-wider text-slate-700">Systems</h2>
          {loading ? null : (data?.systems.length ?? 0) === 0 ? (
            <p className="mt-3 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-400">No data in this range.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data!.systems.map((s) => (
                <li key={s.name} className="flex items-center justify-between text-[13px] font-bold text-slate-700">
                  <span>{s.name}</span>
                  <span className="tabular-nums">{s.count.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Referrers */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700">
            <Globe className="h-4 w-4 text-teal-600" /> Top referrers
          </h2>
          {loading ? (
            <div className="mt-3 h-24 animate-pulse rounded-xl bg-slate-100" />
          ) : (data?.referrers.length ?? 0) === 0 ? (
            <p className="mt-3 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-400">
              No referrers yet — most visits come direct (QR scans, typed links).
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data!.referrers.map((r) => (
                <li key={r.referrer} className="flex items-center justify-between gap-2 text-[13px] font-bold text-slate-700">
                  <span className="min-w-0 truncate font-mono text-xs">{r.referrer}</span>
                  <span className="shrink-0 tabular-nums">{r.count.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-400">
            City-level location needs an IP-geolocation service — currently the card records IP,
            device, browser, OS, referrer and language only.
          </p>
        </section>
      </div>
    </div>
  )
}
