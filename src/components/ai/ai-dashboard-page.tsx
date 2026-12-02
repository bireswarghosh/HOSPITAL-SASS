'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BedDouble,
  Bot,
  Brain,
  Building2,
  ClipboardList,
  FileText,
  FlaskConical,
  HeartPulse,
  IndianRupee,
  LayoutDashboard,
  Microscope,
  Package,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Stethoscope,
  Users,
  Zap,
} from 'lucide-react'
import { AiHero, AiPanel, AiPill } from './ai-ui'

const modules = [
  { label: 'Patient AI', icon: Stethoscope, href: '/ai/patient-analysis', category: 'patient', detail: 'Complete patient analysis, history, allergies and trends' },
  { label: 'Lab AI', icon: FlaskConical, href: '/ai/lab-analysis', category: 'patient', detail: 'Lab report analysis, trends and abnormal values' },
  { label: 'Radiology AI', icon: Microscope, href: '/ai/radiology', category: 'patient', detail: 'ECG, X-ray, CT and echo finding explanation' },
  { label: 'Nursing AI', icon: ClipboardList, href: '/ai/nursing-summary', category: 'clinical', detail: 'Shift handover, pending medicines, critical patients' },
  { label: 'Doctor AI', icon: Stethoscope, href: '/ai/doctor-round', category: 'clinical', detail: 'Round summary, pending investigations, discussion points' },
  { label: 'OT AI', icon: Activity, href: '/ai/ot-analysis', category: 'operations', detail: 'OT utilization, scheduling and turnover' },
  { label: 'ICU AI', icon: HeartPulse, href: '/ai/icu-analysis', category: 'clinical', detail: 'ICU monitoring, ventilator status, deterioration' },
  { label: 'IPD AI', icon: BedDouble, href: '/ai/ipd-analysis', category: 'operations', detail: 'In-patient analytics and bed management' },
  { label: 'OPD AI', icon: Users, href: '/ai/opd-analysis', category: 'operations', detail: 'Out-patient flow, queues and no-show prediction' },
  { label: 'Emergency AI', icon: AlertTriangle, href: '/ai/emergency-analysis', category: 'operations', detail: 'Triage, critical cases and ambulance flow' },
  { label: 'Hospital AI Copilot', icon: Brain, href: '/ai/chat', category: 'hospital', detail: 'Ask anything about hospital data' },
  { label: 'Operations AI', icon: Building2, href: '/ai/operations', category: 'hospital', detail: 'Hospital operations management' },
  { label: 'Billing AI', icon: IndianRupee, href: '/ai/billing', category: 'finance', detail: 'Bill explanation, pending payments, claims' },
  { label: 'Inventory AI', icon: Package, href: '/ai/inventory-analysis', category: 'inventory', detail: 'Dead stock, consumption and reorder' },
  { label: 'HR AI', icon: Users, href: '/ai/hr-analysis', category: 'hr', detail: 'Staff analytics, attendance and scheduling' },
  { label: 'Purchase AI', icon: ShoppingCart, href: '/ai/purchase-analysis', category: 'inventory', detail: 'Purchase trends and vendor analysis' },
  { label: 'Finance AI', icon: BarChart3, href: '/ai/finance', category: 'finance', detail: 'Revenue analysis, expenses and profitability' },
  { label: 'Analytics AI', icon: Microscope, href: '/ai/analytics', category: 'analytics', detail: 'Hospital-wide KPIs and forecasting' },
  { label: 'Dashboard AI', icon: LayoutDashboard, href: '/ai/dashboard-analytics', category: 'analytics', detail: 'Real-time dashboard with AI insights' },
  { label: 'Knowledge AI', icon: FileText, href: '/ai/knowledge', category: 'clinical', detail: 'Medical knowledge base and protocols' },
  { label: 'Voice AI', icon: Zap, href: '/ai/voice', category: 'hospital', detail: 'Voice commands and speech-to-text' },
]

const categories = ['all', 'clinical', 'operations', 'finance', 'inventory', 'analytics', 'hr', 'hospital', 'patient']

const moduleThemes: Record<string, { gradient: string; soft: string; ring: string; text: string; dot: string }> = {
  patient: { gradient: 'from-blue-500 to-indigo-600', soft: 'from-blue-50 via-white to-indigo-50', ring: 'hover:border-blue-200 hover:ring-blue-100', text: 'text-blue-700', dot: 'bg-blue-500' },
  clinical: { gradient: 'from-rose-500 to-pink-600', soft: 'from-rose-50 via-white to-pink-50', ring: 'hover:border-rose-200 hover:ring-rose-100', text: 'text-rose-700', dot: 'bg-rose-500' },
  operations: { gradient: 'from-cyan-500 to-sky-600', soft: 'from-cyan-50 via-white to-sky-50', ring: 'hover:border-cyan-200 hover:ring-cyan-100', text: 'text-cyan-700', dot: 'bg-cyan-500' },
  hospital: { gradient: 'from-violet-500 to-purple-600', soft: 'from-violet-50 via-white to-purple-50', ring: 'hover:border-violet-200 hover:ring-violet-100', text: 'text-violet-700', dot: 'bg-violet-500' },
  finance: { gradient: 'from-amber-400 to-orange-500', soft: 'from-amber-50 via-white to-orange-50', ring: 'hover:border-amber-200 hover:ring-amber-100', text: 'text-amber-700', dot: 'bg-amber-500' },
  inventory: { gradient: 'from-emerald-500 to-teal-600', soft: 'from-emerald-50 via-white to-teal-50', ring: 'hover:border-emerald-200 hover:ring-emerald-100', text: 'text-emerald-700', dot: 'bg-emerald-500' },
  hr: { gradient: 'from-fuchsia-500 to-pink-600', soft: 'from-fuchsia-50 via-white to-pink-50', ring: 'hover:border-fuchsia-200 hover:ring-fuchsia-100', text: 'text-fuchsia-700', dot: 'bg-fuchsia-500' },
  analytics: { gradient: 'from-indigo-500 to-blue-600', soft: 'from-indigo-50 via-white to-blue-50', ring: 'hover:border-indigo-200 hover:ring-indigo-100', text: 'text-indigo-700', dot: 'bg-indigo-500' },
}

const commands = [
  "Show today's admissions",
  'Which patient is most critical?',
  'Show ICU occupancy',
  'Find low stock medicines',
  'Compare revenue with last month',
  'Show patients waiting > 2 hours',
]

const activity = [
  { time: '2 min ago', user: 'Dr. Sarah', query: 'Cardiac risk assessment', status: 'Completed', agent: 'Clinical AI' },
  { time: '8 min ago', user: 'Nurse Ali', query: 'Lab result interpretation', status: 'Completed', agent: 'Lab AI' },
  { time: '15 min ago', user: 'Dr. Ahmed', query: 'Drug interaction check', status: 'Processing', agent: 'Pharmacy AI' },
  { time: '22 min ago', user: 'Admin Raj', query: 'Revenue analysis - June vs July', status: 'Completed', agent: 'Finance AI' },
  { time: '31 min ago', user: 'Nurse Sara', query: 'ICU ventilator status', status: 'Completed', agent: 'ICU AI' },
]

const system = [
  { label: 'AI Model', value: 'Hospital AI v2.0', status: 'Online' },
  { label: 'Database', value: 'Connected (Read-Only)', status: 'Healthy' },
  { label: 'Active Agents', value: '18/18', status: 'All Active' },
  { label: 'Avg Response', value: '0.8s' },
  { label: 'Uptime', value: '99.8%' },
  { label: 'Queries Today', value: '147' },
]

export default function AiDashboardPage() {
  const [category, setCategory] = useState('all')
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return modules.filter(
      (module) =>
        (category === 'all' || module.category === category) &&
        (!q || `${module.label} ${module.detail}`.toLowerCase().includes(q))
    )
  }, [category, query])

  return (
    <div className="space-y-4">
      <style>{`
        @keyframes aiRise {
          from { opacity: 0; transform: translateY(14px) scale(.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes aiFloat {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          50% { transform: translateY(-3px) rotate(2deg); }
        }
        @keyframes aiPulseRing {
          0% { box-shadow: 0 0 0 0 rgba(99,102,241,.35); }
          70% { box-shadow: 0 0 0 6px rgba(99,102,241,0); }
          100% { box-shadow: 0 0 0 0 rgba(99,102,241,0); }
        }
        .ai-agent-card {
          animation: aiRise .55s cubic-bezier(.22,1,.36,1) both;
        }
        .ai-agent-card .ai-agent-icon {
          animation: aiFloat 3.4s ease-in-out infinite;
        }
        .ai-agent-card::after {
          content: '';
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: linear-gradient(110deg, transparent 30%, rgba(255,255,255,.55) 50%, transparent 70%);
          transform: translateX(-130%);
          transition: transform .7s ease;
        }
        .ai-agent-card:hover::after {
          transform: translateX(130%);
        }
        .ai-agent-card:hover .ai-agent-icon {
          animation-play-state: paused;
        }
        .ai-agent-live {
          animation: aiPulseRing 2.4s ease-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .ai-agent-card, .ai-agent-card .ai-agent-icon, .ai-agent-live { animation: none; }
          .ai-agent-card::after { display: none; }
        }
      `}</style>
      <AiHero
        icon={Brain}
        title="Hospital AI Operating System"
        subtitle="Enterprise-grade AI Intelligence Platform for Healthcare — patient, clinical, operations, finance, inventory and analytics agents in one place."
        badges={['18 AI agents active', 'Read-only safe', 'Real-time analysis', 'Natural language']}
        actions={
          <Link href="/ai/chat" className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-black text-indigo-800 shadow transition hover:bg-indigo-50">
            <Sparkles className="h-4 w-4" /> Open Copilot
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {[
          ['AI Queries Today', '147', Bot, 'from-blue-500 to-indigo-600'],
          ['Active AI Agents', '18', Activity, 'from-emerald-500 to-teal-600'],
          ['Critical Alerts', '8', AlertTriangle, 'from-rose-500 to-red-600'],
          ['Reports Generated', '23', FileText, 'from-amber-400 to-orange-500'],
          ['Data Sources', '12', Microscope, 'from-cyan-500 to-sky-600'],
          ['System Uptime', '99.8%', ShieldCheck, 'from-violet-500 to-purple-600'],
        ].map(([label, value, Icon, tone], index) => (
          <div
            key={String(label)}
            className="ai-agent-card group relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-white to-indigo-50/40 p-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:ring-2 hover:ring-indigo-100"
            style={{ animationDelay: `${index * 60}ms` }}
          >
            <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${String(tone)}`} />
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wide text-slate-400">{String(label)}</p>
                <h3 className="mt-1 text-2xl font-black text-slate-900">{String(value)}</h3>
              </div>
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${String(tone)} text-white shadow-lg transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3`}>
                {(() => { const I = Icon as typeof Bot; return <I className="h-5 w-5" /> })()}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search AI modules and capabilities..." className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100" />
        </div>
        <div className="flex flex-wrap gap-1">
          {categories.map((item) => (
            <button key={item} type="button" onClick={() => setCategory(item)} className={`rounded-full px-3 py-1.5 text-[10px] font-black capitalize transition ${category === item ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
              {item === 'all' ? 'All Modules' : item}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {filtered.map((module, index) => {
          const Icon = module.icon
          const theme = moduleThemes[module.category] ?? moduleThemes.analytics
          return (
            <Link
              key={module.label}
              href={module.href}
              className={`ai-agent-card group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br ${theme.soft} p-3 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:ring-2 ${theme.ring}`}
              style={{ animationDelay: `${120 + index * 35}ms` }}
            >
              <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${theme.gradient}`} />
              <div className="flex items-start justify-between gap-1.5">
                <span className={`ai-agent-icon flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${theme.gradient} text-white shadow-lg`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="flex items-center gap-1">
                  <span className={`ai-agent-live h-1.5 w-1.5 rounded-full ${theme.dot}`} />
                  <span className="text-[8px] font-black uppercase tracking-wide text-slate-400">live</span>
                </span>
              </div>
              <h3 className="mt-2.5 line-clamp-1 text-[11px] font-black text-slate-900 transition-colors group-hover:text-slate-950">
                {module.label}
              </h3>
              <p className="mt-0.5 line-clamp-2 min-h-[24px] text-[9px] leading-relaxed text-slate-500">{module.detail}</p>
              <div className="mt-2 flex items-center justify-between gap-1">
                <span className={`rounded-full bg-white/80 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide ${theme.text} ring-1 ring-inset ring-white`}>
                  {module.category}
                </span>
                <ArrowRight className={`h-3 w-3 ${theme.text} transition-transform duration-300 group-hover:translate-x-1`} />
              </div>
            </Link>
          )
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <AiPanel title="Smart Commands" icon={Zap} className="xl:col-span-1">
          <div className="grid gap-2">
            {commands.map((command) => (
              <Link key={command} href={`/ai/chat?q=${encodeURIComponent(command)}`} className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-[11px] font-semibold text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700">
                {command}
              </Link>
            ))}
          </div>
        </AiPanel>
        <AiPanel title="Recent AI Activity" icon={Activity} className="xl:col-span-2">
          <div className="divide-y divide-slate-50">
            {activity.map((item) => (
              <div key={`${item.time}-${item.query}`} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Bot className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-slate-800">{item.query}</p>
                  <p className="text-[10px] text-slate-400">{item.user} · {item.agent}</p>
                </div>
                <AiPill value={item.status} />
                <span className="text-[10px] text-slate-400">{item.time}</span>
              </div>
            ))}
          </div>
        </AiPanel>
      </div>

      <AiPanel title="System Status" icon={ShieldCheck}>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {system.map((item) => (
            <div key={item.label} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2">
              <div>
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{item.label}</p>
                <p className="text-[11px] font-bold text-slate-700">{item.value}</p>
              </div>
              {item.status ? <AiPill value={item.status} /> : null}
            </div>
          ))}
        </div>
      </AiPanel>
    </div>
  )
}
