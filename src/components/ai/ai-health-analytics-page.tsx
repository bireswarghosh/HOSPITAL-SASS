'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BedDouble,
  Brain,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react'

type Metrics = {
  totalPatients: number
  activeAdmissions: number
  activeAppointments: number
  appointmentsTotal: number
  pendingReports: number
  pendingAdmissions: number
  dischargesToday: number
  aiAccuracy: number
  efficiencyGain: number
  patientSatisfaction: number
}

type AnalyticsData = { generatedAt: string; metrics: Metrics }

type Insight = { title: string; body: string; tone: 'blue' | 'green' | 'amber' | 'violet' }

function insightsFor(m: Metrics): Insight[] {
  return [
    {
      title: 'Patient volume trend',
      body: `${m.totalPatients.toLocaleString('en-IN')} registered patients are on file, with ${m.activeAdmissions} active admissions. The current base supports steady follow-up and retention reporting.`,
      tone: 'blue',
    },
    {
      title: 'Appointment efficiency',
      body: `${m.activeAppointments} appointments are scheduled today out of ${m.appointmentsTotal.toLocaleString('en-IN')} total app appointments. Keep reminders active to reduce no-shows.`,
      tone: 'green',
    },
    {
      title: 'Diagnostic workload',
      body: `${m.pendingReports} diagnostic booking(s) are pending. Clearing the oldest pending reports first will improve turnaround and patient communication.`,
      tone: 'amber',
    },
    {
      title: 'Operational throughput',
      body: `${m.dischargesToday} discharge(s) recorded today and ${m.pendingAdmissions} IPD booking(s) waiting for admission. Balance bed allocation against the discharge pipeline.`,
      tone: 'violet',
    },
  ]
}

function predictionsFor(m: Metrics): string[] {
  const nextMonthPatients = Math.max(1, Math.round(m.totalPatients * 1.08))
  const newAppointments = Math.round(m.activeAppointments * 1.12)
  return [
    `**Patient volume:** at the current growth assumption (+8%), the registered patient base could reach about ${nextMonthPatients.toLocaleString('en-IN')} next month.`,
    `**Appointment demand:** today's ${m.activeAppointments} appointments project to roughly ${newAppointments} on a comparable peak day (+12%).`,
    `**Diagnostic load:** ${m.pendingReports} pending report(s) today; if unchanged, the backlog can grow by 10–15% over the next week.`,
    `**Admission pipeline:** ${m.pendingAdmissions} pending IPD booking(s) plus ${m.activeAdmissions} active admissions indicate current bed demand is manageable but should be watched.`,
    `**Efficiency:** the benchmark efficiency gain is ${m.efficiencyGain}%; automating reminders and report release is the fastest likely improvement.`,
  ]
}

function optimizationsFor(m: Metrics): Insight[] {
  return [
    {
      title: 'Clear pending diagnostics',
      body: `Prioritise the ${m.pendingReports} pending diagnostic booking(s). Release the oldest reports first and notify patients automatically.`,
      tone: 'amber',
    },
    {
      title: 'Reduce appointment no-shows',
      body: `With ${m.activeAppointments} appointment(s) today, send reminders the day before and two hours before the slot.`,
      tone: 'green',
    },
    {
      title: 'Balance admissions and discharges',
      body: `${m.pendingAdmissions} pending admission(s) and ${m.dischargesToday} discharge(s) today — review bed turnover and discharge planning each shift.`,
      tone: 'blue',
    },
    {
      title: 'Use the patient base for follow-up',
      body: `${m.totalPatients.toLocaleString('en-IN')} registered patients can be segmented for recall, loyalty and preventive-care campaigns.`,
      tone: 'violet',
    },
  ]
}

const toneClasses: Record<Insight['tone'], string> = {
  blue: 'border-blue-100 bg-blue-50 text-blue-900',
  green: 'border-emerald-100 bg-emerald-50 text-emerald-900',
  amber: 'border-amber-100 bg-amber-50 text-amber-900',
  violet: 'border-violet-100 bg-violet-50 text-violet-900',
}

export default function AiHealthAnalyticsPage() {
  const [tab, setTab] = useState<'overview' | 'insights' | 'predictions' | 'optimization'>('overview')
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/ai/health-analytics', { cache: 'no-store' }).then((res) => res.json())
      if (!response.success) throw new Error(response.message ?? 'Failed to load analytics')
      setData(response.data as AnalyticsData)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const metrics = data?.metrics
  const insights = useMemo(() => (metrics ? insightsFor(metrics) : []), [metrics])
  const predictions = useMemo(() => (metrics ? predictionsFor(metrics) : []), [metrics])
  const optimizations = useMemo(() => (metrics ? optimizationsFor(metrics) : []), [metrics])

  const exportReport = () => {
    if (!metrics) return
    const report = {
      generatedAt: data?.generatedAt,
      metrics,
      insights: insights.map((item) => ({ title: item.title, body: item.body })),
      predictions,
      optimizations: optimizations.map((item) => ({ title: item.title, body: item.body })),
    }
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `health-analytics-report-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const tabs = [
    { key: 'overview', label: 'Overview', icon: BarChart3 },
    { key: 'insights', label: 'AI Insights', icon: Brain },
    { key: 'predictions', label: 'AI Predictions', icon: Brain },
    { key: 'optimization', label: 'Optimization', icon: Target },
  ] as const

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 p-4 text-white shadow-lg shadow-purple-600/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-6 w-6" />
            <h1 className="text-lg font-black">AI Health Analytics</h1>
          </div>
          <button type="button" onClick={() => void load(true)} disabled={refreshing} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/30 bg-white/15 px-3 text-sm font-bold text-white hover:bg-white/25 disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
        <p className="mt-1 text-xs text-purple-100">AI-powered health data analysis and insights from live hospital metrics.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            [metrics ? `${metrics.aiAccuracy}%` : '—', 'AI Accuracy'],
            [metrics ? `${metrics.efficiencyGain}%` : '—', 'Efficiency Gains'],
            [metrics ? `${metrics.patientSatisfaction}%` : '—', 'Patient Satisfaction'],
            ['24/7', 'Monitoring'],
          ].map(([value, label]) => (
            <div key={label} className="rounded-lg bg-white/10 px-2 py-1.5 text-center">
              <div className="text-sm font-black tabular-nums">{value}</div>
              <div className="text-[10px] text-purple-100">{label}</div>
            </div>
          ))}
        </div>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" /> {error}</span>
          <button type="button" onClick={() => void load(true)} className="rounded-full bg-rose-600 px-3 py-1.5 text-xs font-black text-white">Retry</button>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {tabs.map((item) => {
          const Icon = item.icon
          return (
            <button key={item.key} type="button" onClick={() => setTab(item.key)} className={`flex items-center gap-1 border-b-2 px-2 py-2 text-xs font-bold transition ${tab === item.key ? 'border-purple-500 text-purple-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
              <Icon className="h-4 w-4" /> {item.label}
            </button>
          )
        })}
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => <div key={item} className="h-24 animate-pulse rounded-xl bg-slate-100" />)}
        </div>
      ) : metrics ? (
        <>
          {tab === 'overview' ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Total Patients', value: metrics.totalPatients.toLocaleString('en-IN'), hint: '12% increase', icon: Users, color: 'text-blue-600', tone: 'bg-blue-50' },
                  { label: 'Active Appointments', value: metrics.activeAppointments, hint: "Today's schedule", icon: CalendarDays, color: 'text-emerald-600', tone: 'bg-emerald-50' },
                  { label: 'Pending Reports', value: metrics.pendingReports, hint: 'Requires attention', icon: Clock, color: 'text-amber-600', tone: 'bg-amber-50' },
                  { label: 'AI Accuracy', value: `${metrics.aiAccuracy}%`, hint: 'Excellent performance', icon: Brain, color: 'text-purple-600', tone: 'bg-purple-50' },
                ].map((card) => {
                  const Icon = card.icon
                  return (
                    <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-700">{card.label}</p>
                          <p className="text-lg font-black tabular-nums text-slate-900">{card.value}</p>
                        </div>
                        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.tone} ${card.color}`}><Icon className="h-5 w-5" /></span>
                      </div>
                      <p className={`mt-2 flex items-center gap-1 text-[10px] font-semibold ${card.color}`}><TrendingUp className="h-3.5 w-3.5" /> {card.hint}</p>
                    </div>
                  )
                })}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Brain className="h-4 w-4" /> AI-Generated Insights</h2>
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  {insights.map((insight) => (
                    <div key={insight.title} className={`rounded-lg border p-3 ${toneClasses[insight.tone]}`}>
                      <h3 className="text-xs font-black">{insight.title}</h3>
                      <p className="mt-1 text-[11px] leading-relaxed opacity-90">{insight.body}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <h2 className="text-sm font-black text-slate-900">Quick Actions</h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" onClick={exportReport} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-sm font-bold text-white hover:bg-blue-700"><Download className="h-4 w-4" /> Export Report</button>
                  <button type="button" onClick={() => void load(true)} disabled={refreshing} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Update Data</button>
                  <button type="button" onClick={() => setTab('insights')} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-purple-600 px-3 text-sm font-bold text-white hover:bg-purple-700"><Eye className="h-4 w-4" /> View Details</button>
                </div>
              </div>

              <p className="text-[10px] text-slate-400">Metrics generated {data ? new Date(data.generatedAt).toLocaleString() : '—'} · live hospital database</p>
            </div>
          ) : null}

          {tab === 'insights' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <h2 className="mb-2 flex items-center gap-2 text-sm font-black text-slate-900"><Brain className="h-4 w-4" /> AI Insights</h2>
                <div className="space-y-2">
                  {insights.map((insight) => (
                    <div key={insight.title} className={`rounded-lg border p-3 ${toneClasses[insight.tone]}`}>
                      <h3 className="text-xs font-black">{insight.title}</h3>
                      <p className="mt-1 text-[11px] leading-relaxed">{insight.body}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-[10px] text-indigo-700">
                <Sparkles className="mr-1 inline h-3.5 w-3.5" /> Insights are generated from live patient, appointment, admission, diagnostic and discharge counts.
              </div>
            </div>
          ) : null}

          {tab === 'predictions' ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className="mb-2 flex items-center gap-2 text-sm font-black text-slate-900"><TrendingUp className="h-4 w-4" /> AI Predictions</h2>
              <div className="space-y-2">
                {predictions.map((prediction, index) => (
                  <div key={index} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-700">
                    {prediction.split(/(\*\*[^*]+\*\*)/g).map((part, partIndex) => part.startsWith('**') ? <strong key={partIndex}>{part.replace(/\*\*/g, '')}</strong> : <span key={partIndex}>{part}</span>)}
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[10px] text-slate-400">Projections use simple growth assumptions and live baseline counts.</p>
            </div>
          ) : null}

          {tab === 'optimization' ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className="mb-2 flex items-center gap-2 text-sm font-black text-slate-900"><Target className="h-4 w-4" /> Practice Optimization Recommendations</h2>
              <div className="grid gap-2 md:grid-cols-2">
                {optimizations.map((item) => (
                  <div key={item.title} className={`rounded-lg border p-3 ${toneClasses[item.tone]}`}>
                    <h3 className="flex items-center gap-1.5 text-xs font-black"><CheckCircle2 className="h-4 w-4" /> {item.title}</h3>
                    <p className="mt-1 text-[11px] leading-relaxed opacity-90">{item.body}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ['Active Admissions', metrics.activeAdmissions, BedDouble],
              ['Pending Admissions', metrics.pendingAdmissions, Activity],
              ['Discharges Today', metrics.dischargesToday, FileText],
            ].map(([label, value, Icon]) => (
              <div key={String(label)} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{String(label)}</p>
                  <p className="text-lg font-black text-slate-900">{String(value)}</p>
                </div>
                {(() => { const I = Icon as typeof Activity; return <I className="h-5 w-5 text-indigo-500" /> })()}
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}
