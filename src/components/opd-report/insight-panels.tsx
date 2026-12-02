'use client'

import { useState, type CSSProperties, type ReactNode } from 'react'
import {
  Activity,
  Award,
  Banknote,
  CalendarRange,
  ChevronDown,
  CreditCard,
  Globe2,
  Percent,
  Smartphone,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import type { Bucket, PaymentSlice, RankItem, TrendPoint } from './insights'

export type Tone = 'indigo' | 'emerald' | 'sky' | 'amber' | 'rose' | 'violet' | 'slate'

const RUPEE = '\u20b9'

/** Accent per payment mode, shared by the stacked bar, dots and cards. */
const MIX_COLORS: Record<string, string> = {
  cash: '#059669',
  cheque: '#7e22ce',
  card: '#d97706',
  upi: '#4f46e5',
  online: '#0284c7',
}

function inr(n: number, decimals = 0): string {
  return `${RUPEE}${n.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`
}

function compact(n: number): string {
  if (Math.abs(n) >= 1e7) return `${(n / 1e7).toFixed(2)}Cr`
  if (Math.abs(n) >= 1e5) return `${(n / 1e5).toFixed(2)}L`
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(1)}K`
  return n.toLocaleString('en-IN', { maximumFractionDigits: 0 })
}

function pctText(n: number, decimals = 1): string {
  return `${n.toFixed(decimals)}%`
}

function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.min(100, Math.max(0, n))
}

/* ------------------------------------------------------------------ */
/* Panel shell                                                         */
/* ------------------------------------------------------------------ */

export function Panel({
  title,
  subtitle,
  icon,
  action,
  className,
  collapsible = false,
  defaultOpen = true,
  compact = false,
  children,
}: {
  title: string
  subtitle?: string
  icon?: ReactNode
  action?: ReactNode
  className?: string
  /** Show a chevron and let the body fold away. */
  collapsible?: boolean
  /** Starting state for a collapsible panel. */
  defaultOpen?: boolean
  /** Tighter padding/typography for dense grids. */
  compact?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const expanded = collapsible ? open : true

  return (
    <section
      className={`ins-panel${compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}`}
    >
      <header className="ins-panel-head">
        <div className="ins-panel-head-main">
          {icon ? <span className="ins-panel-icon">{icon}</span> : null}
          <div>
            <h3 className="ins-panel-title">{title}</h3>
            {subtitle ? <p className="ins-panel-sub">{subtitle}</p> : null}
          </div>
        </div>
        {action || collapsible ? (
          <div className="ins-panel-action">
            {action}
            {collapsible ? (
              <button
                type="button"
                className="ins-panel-toggle"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                aria-label={open ? `Collapse ${title}` : `Expand ${title}`}
                title={open ? 'Collapse' : 'Expand'}
              >
                <ChevronDown size={15} aria-hidden />
              </button>
            ) : null}
          </div>
        ) : null}
      </header>
      {expanded ? <div className="ins-panel-body">{children}</div> : null}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* KPI cards                                                           */
/* ------------------------------------------------------------------ */

export function KpiCard({
  label,
  value,
  sub,
  icon,
  tone = 'indigo',
  share,
  shareLabel,
  spark,
  sparkLabels,
}: {
  label: string
  value: string
  sub?: ReactNode
  icon?: ReactNode
  tone?: Tone
  /** 0-100; renders a proportional bar so the tile shows its weight, not just a number. */
  share?: number
  shareLabel?: string
  /** Daily series rendered as a histogram inside the tile. */
  spark?: number[]
  /** Date labels for `spark`, shown under the bars. */
  sparkLabels?: string[]
}) {
  return (
    <div className={`ins-kpi tone-${tone}`}>
      <div className="ins-kpi-top">
        {icon ? <span className="ins-kpi-icon">{icon}</span> : null}
        <span className="ins-kpi-label">{label}</span>
      </div>
      <div className="ins-kpi-value">{value}</div>
      {sub ? <div className="ins-kpi-sub">{sub}</div> : null}
      {spark && spark.length > 1 ? <Histogram values={spark} labels={sparkLabels} /> : null}
      {share !== undefined ? (
        <div className="ins-kpi-share">
          <div className="ins-kpi-share-track">
            <div className="ins-kpi-share-fill" style={{ width: `${clampPct(share)}%` }} />
          </div>
          <span className="ins-kpi-share-text">
            {shareLabel ? `${shareLabel} ` : ''}
            {pctText(share)}
          </span>
        </div>
      ) : null}
    </div>
  )
}

/**
 * Compact histogram for a KPI tile: one column per day, scaled to the busiest
 * day. Uses `var(--tone)` so it inherits the tile accent, and keeps a faint
 * baseline so empty days still read as part of the series.
 */
function Histogram({ values, labels }: { values: number[]; labels?: string[] }) {
  const width = 120
  const height = 30
  const max = Math.max(...values, 1)
  const gap = 1.5
  const slot = width / values.length
  const barWidth = Math.max(1, slot - gap)

  // Up to four date ticks: first, last, busiest and one middle slot.
  const ticks = (() => {
    if (!labels || labels.length !== values.length) return [] as { index: number; label: string }[]
    const indexes = new Set<number>([0, values.length - 1])
    let peak = 0
    values.forEach((v, i) => {
      if (v > values[peak]) peak = i
    })
    indexes.add(peak)
    if (values.length >= 6) indexes.add(Math.round((values.length - 1) / 2))
    return [...indexes]
      .sort((a, b) => a - b)
      .slice(0, 4)
      .map((index) => ({ index, label: labels[index] }))
  })()

  return (
    <div className="ins-kpi-hist-wrap">
      <svg
        className="ins-kpi-hist"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Daily histogram across ${values.length} points`}
      >
        <line
          x1="0"
          y1={height - 0.5}
          x2={width}
          y2={height - 0.5}
          stroke="var(--tone)"
          strokeOpacity="0.18"
          strokeWidth="0.8"
        />
        {values.map((v, i) => {
          const ratio = Math.max(0, Math.min(1, v / max))
          const barHeight = ratio * (height - 4)
          const x = i * slot + gap / 2
          const y = height - 1 - barHeight
          return (
            <rect
              key={i}
              x={x}
              y={y}
              width={barWidth}
              height={Math.max(barHeight, v > 0 ? 1.6 : 0.6)}
              rx={Math.min(1.6, barWidth / 2)}
              fill="var(--tone)"
              fillOpacity={v === max ? 0.95 : 0.5}
            >
              <title>{`${labels?.[i] ? `${labels[i]}: ` : ''}${v.toLocaleString('en-IN')}`}</title>
            </rect>
          )
        })}
      </svg>

      {ticks.length > 1 && (
        <div className="ins-kpi-hist-labels">
          {ticks.map((t, idx) => {
            const pct = values.length > 1 ? (t.index / (values.length - 1)) * 100 : 0
            const transform = idx === 0 ? 'none' : idx === ticks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)'
            return (
              <span key={t.index} style={{ left: `${pct}%`, transform }}>
                {t.label}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function MiniStat({ label, value, tone = 'slate' }: { label: string; value: string; tone?: Tone }) {
  return (
    <div className={`ins-mini tone-${tone}`}>
      <span className="ins-mini-label">{label}</span>
      <span className="ins-mini-value">{value}</span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Daily trend                                                         */
/* ------------------------------------------------------------------ */

export function TrendChart({
  data,
  amountLabel = 'Revenue',
  emptyText = 'No dated rows in this selection.',
}: {
  data: TrendPoint[]
  amountLabel?: string
  emptyText?: string
}) {
  if (data.length === 0) {
    return <p className="ins-empty">{emptyText}</p>
  }

  const maxCount = Math.max(...data.map((d) => d.count), 1)
  const maxAmount = Math.max(...data.map((d) => d.amount), 1)
  const totalCount = data.reduce((s, d) => s + d.count, 0)
  const totalAmount = data.reduce((s, d) => s + d.amount, 0)
  const avgCount = totalCount / data.length
  const peak = data.reduce((b, d) => (d.count > b.count ? d : b), data[0])
  // Keep the axis readable: show at most 7 labels, always including the peak.
  const step = Math.max(1, Math.ceil(data.length / 7))
  const avgPctOfMax = (avgCount / maxCount) * 100

  return (
    <div className="ins-trend">
      <div className="ins-trend-legend">
        <span className="ins-trend-stat">
          <b>{totalCount.toLocaleString('en-IN')}</b> records
        </span>
        <span className="ins-trend-stat">
          <b>{inr(totalAmount)}</b> {amountLabel.toLowerCase()}
        </span>
        <span className="ins-trend-stat">
          <b>{data.length}</b> day{data.length === 1 ? '' : 's'}
        </span>
        <span className="ins-trend-stat">
          avg <b>{avgCount.toFixed(1)}</b>/day
        </span>
        {peak.count > 0 ? (
          <span className="ins-trend-stat ins-trend-stat-peak">
            peak <b>{peak.label}</b> ({peak.count})
          </span>
        ) : null}
      </div>

      <div className="ins-trend-plot">
        {avgCount > 0 ? (
          <div
            className="ins-trend-avg"
            style={{ bottom: `${clampPct(avgPctOfMax)}%` }}
            title={`Average ${avgCount.toFixed(1)} records/day`}
          >
            <span>avg</span>
          </div>
        ) : null}
        {data.map((d, i) => {
          const hPct = (d.count / maxCount) * 100
          const isPeak = d.key === peak.key && d.count > 0
          return (
            <div
              key={d.key}
              className={`ins-trend-col${isPeak ? ' is-peak' : ''}`}
              title={`${d.label} — ${d.count} record${d.count === 1 ? '' : 's'}, ${inr(d.amount)}`}
            >
              <div className="ins-trend-bars">
                <div
                  className="ins-trend-bar ins-trend-bar-rev"
                  style={{ height: `${clampPct((d.amount / maxAmount) * 100)}%` }}
                />
                <div className="ins-trend-bar ins-trend-bar-count" style={{ height: `${clampPct(hPct)}%` }} />
              </div>
              <span className="ins-trend-xlabel">{i % step === 0 || isPeak ? d.label : ''}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Rankings                                                            */
/* ------------------------------------------------------------------ */

export function RankList({
  items,
  metric = 'amount',
  amountLabel = 'Revenue',
  emptyText = 'Nothing to rank yet.',
  rankIcon,
}: {
  items: RankItem[]
  metric?: 'amount' | 'count'
  amountLabel?: string
  emptyText?: string
  rankIcon?: ReactNode
}) {
  if (items.length === 0) return <p className="ins-empty">{emptyText}</p>
  const max = Math.max(...items.map((i) => (metric === 'amount' ? i.amount : i.count)), 1)

  return (
    <ol className="ins-rank">
      {items.map((it, idx) => {
        const v = metric === 'amount' ? it.amount : it.count
        return (
          <li key={it.label} className="ins-rank-item">
            <span className={`ins-rank-pos${idx === 0 ? ' is-first' : ''}`}>{idx + 1}</span>
            <div className="ins-rank-main">
              <div className="ins-rank-line">
                <span className="ins-rank-label" title={it.label}>
                  {rankIcon}
                  {it.label}
                </span>
                <span className="ins-rank-value">
                  {metric === 'amount' ? inr(v) : v.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="ins-rank-track">
                <div className="ins-rank-fill" style={{ width: `${clampPct((v / max) * 100)}%` }} />
              </div>
              <span className="ins-rank-meta">
                {it.count.toLocaleString('en-IN')} record{it.count === 1 ? '' : 's'}
                {metric === 'amount' ? ` · ${inr(it.amount)}` : ` · ${amountLabel.toLowerCase()}`}
              </span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/* ------------------------------------------------------------------ */
/* Payment mix                                                         */
/* ------------------------------------------------------------------ */

const PAYMENT_ICON: Record<PaymentSlice['key'], ReactNode> = {
  cash: <Banknote size={13} aria-hidden />,
  upi: <Smartphone size={13} aria-hidden />,
  card: <CreditCard size={13} aria-hidden />,
  online: <Globe2 size={13} aria-hidden />,
  cheque: <Wallet size={13} aria-hidden />,
}

export function PaymentMix({
  slices,
  total,
  emptyText = 'No collections in this selection.',
}: {
  slices: PaymentSlice[]
  total: number
  emptyText?: string
}) {
  if (slices.length === 0 || total <= 0) return <p className="ins-empty">{emptyText}</p>
  const active = slices.filter((s) => s.amount > 0)

  return (
    <div className="ins-mix">
      <div className="ins-mix-total">
        <span className="ins-mix-total-label">Total collected</span>
        <span className="ins-mix-total-value">{inr(total, 2)}</span>
      </div>

      <div className="ins-mix-bar" role="img" aria-label="Payment mode distribution">
        {active.map((s) => (
          <div
            key={s.key}
            className={`ins-mix-seg mix-${s.key}`}
            style={{ width: `${clampPct(s.share)}%` }}
            title={`${s.label}: ${inr(s.amount, 2)} (${pctText(s.share)})`}
          />
        ))}
      </div>

      <div className="ins-mix-cards">
        {slices.map((s) => (
          <div
            key={s.key}
            className={`ins-mix-card${s.amount > 0 ? '' : ' is-zero'}`}
            style={{ '--mix': MIX_COLORS[s.key] ?? '#64748b' } as CSSProperties}
            title={`${s.label}: ${inr(s.amount, 2)} (${pctText(s.share)})`}
          >
            <div className="ins-mix-card-head">
              <span className="ins-mix-card-icon">{PAYMENT_ICON[s.key]}</span>
              <span className="ins-mix-card-name">{s.label}</span>
              <span className="ins-mix-card-share">{pctText(s.share)}</span>
            </div>
            <div className="ins-mix-card-amt">{inr(s.amount, 2)}</div>
            <div className="ins-mix-card-track">
              <span style={{ width: `${clampPct(s.share)}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Accordion panel                                                     */
/* ------------------------------------------------------------------ */

export type AccordionItem = {
  key: string
  title: string
  subtitle?: string
  icon?: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}

/** One card holding several foldable sections. */
export function AccordionPanel({
  title,
  subtitle,
  icon,
  className,
  items,
}: {
  title: string
  subtitle?: string
  icon?: ReactNode
  className?: string
  items: AccordionItem[]
}) {
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(items.map((i) => [i.key, Boolean(i.defaultOpen)]))
  )

  return (
    <section className={`ins-panel${className ? ` ${className}` : ''}`}>
      <header className="ins-panel-head">
        <div className="ins-panel-head-main">
          {icon ? <span className="ins-panel-icon">{icon}</span> : null}
          <div>
            <h3 className="ins-panel-title">{title}</h3>
            {subtitle ? <p className="ins-panel-sub">{subtitle}</p> : null}
          </div>
        </div>
      </header>

      <div className="ins-acc">
        {items.map((item) => {
          const isOpen = Boolean(open[item.key])
          return (
            <div key={item.key} className={`ins-acc-item${isOpen ? ' is-open' : ''}`}>
              <button
                type="button"
                className="ins-acc-head"
                onClick={() => setOpen((prev) => ({ ...prev, [item.key]: !isOpen }))}
                aria-expanded={isOpen}
              >
                {item.icon ? <span className="ins-acc-icon">{item.icon}</span> : null}
                <span className="ins-acc-title-wrap">
                  <span className="ins-acc-title">{item.title}</span>
                  {item.subtitle ? <span className="ins-acc-sub">{item.subtitle}</span> : null}
                </span>
                <ChevronDown size={15} className="ins-acc-chev" aria-hidden />
              </button>
              {isOpen ? <div className="ins-acc-body">{item.children}</div> : null}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Bucket bars (age / gender)                                          */
/* ------------------------------------------------------------------ */

export function BucketBars({
  buckets,
  tone = 'indigo',
  suffix = '',
}: {
  buckets: Bucket[]
  tone?: Tone
  suffix?: string
}) {
  const max = Math.max(...buckets.map((b) => b.count), 1)
  return (
    <ul className="ins-buckets">
      {buckets.map((b) => (
        <li key={b.label} className={`ins-bucket tone-${tone}`}>
          <span className="ins-bucket-label">{b.label}</span>
          <span className="ins-bucket-track">
            <span className="ins-bucket-fill" style={{ width: `${clampPct((b.count / max) * 100)}%` }} />
          </span>
          <span className="ins-bucket-value">
            {b.count.toLocaleString('en-IN')}
            {suffix}
          </span>
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------------------------------------------ */
/* Convenience icon set                                                */
/* ------------------------------------------------------------------ */

export const INS_ICONS = {
  activity: <Activity size={15} aria-hidden />,
  award: <Award size={15} aria-hidden />,
  calendar: <CalendarRange size={15} aria-hidden />,
  percent: <Percent size={15} aria-hidden />,
  trending: <TrendingUp size={15} aria-hidden />,
  users: <Users size={15} aria-hidden />,
  wallet: <Wallet size={15} aria-hidden />,
}

export { compact as compactNum, inr as formatInr, pctText as formatPct }
