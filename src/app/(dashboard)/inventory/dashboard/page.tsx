'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  IndianRupee,
  Package,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  TrendingUp,
  Truck,
  Zap,
} from 'lucide-react'

const cards = [
  { title: 'Total Products', desc: 'Active products in inventory', value: '1,250', icon: Boxes, href: '/inventory/products', from: 'from-blue-500', to: 'to-indigo-600', bar: 88, btn: 'View Products' },
  { title: 'Low Stock Alerts', desc: 'Below minimum reorder level', value: '23', icon: AlertTriangle, href: '/inventory/reports', from: 'from-amber-400', to: 'to-orange-500', bar: 45, btn: 'View Alerts' },
  { title: 'Near Expiry Items', desc: 'Expiring within 30 days', value: '15', icon: Clock, href: '/inventory/reports', from: 'from-rose-500', to: 'to-red-600', bar: 30, btn: 'View Items' },
  { title: 'Pending Purchase Orders', desc: 'Awaiting approval or delivery', value: '8', icon: ShoppingCart, href: '/inventory/purchase-orders', from: 'from-cyan-400', to: 'to-sky-600', bar: 60, btn: 'View Orders' },
  { title: 'Pending Requests', desc: 'Department requisitions pending', value: '12', icon: FileText, href: '/inventory/dept-requisitions', from: 'from-violet-500', to: 'to-purple-600', bar: 72, btn: 'View Requests' },
  { title: 'Open Requisitions', desc: 'Internal department requests', value: '6', icon: ClipboardList, href: '/inventory/dept-requisitions', from: 'from-fuchsia-500', to: 'to-pink-600', bar: 38, btn: 'View Requisitions' },
  { title: 'Total Stock Value', desc: 'Current inventory valuation', value: '₹1,45,00,000', icon: IndianRupee, href: '/inventory/reports', from: 'from-emerald-400', to: 'to-teal-600', bar: 88, btn: 'View Valuation' },
  { title: 'Monthly Consumption', desc: 'Last 30 days usage value', value: '₹18,50,000', icon: TrendingUp, href: '/inventory/reports', from: 'from-sky-400', to: 'to-blue-600', bar: 68, btn: 'View Report' },
]

const activities = [
  { date: '2026-07-24', time: '14:30', action: 'GRN-2026-001 received', detail: '20 items from MedSupply Co.', icon: Truck, tone: 'bg-emerald-50 text-emerald-600' },
  { date: '2026-07-24', time: '11:00', action: 'Stock Transfer approved', detail: 'TRF-2026-001: Ward A → Ward B', icon: ArrowLeftRight, tone: 'bg-sky-50 text-sky-600' },
  { date: '2026-07-23', time: '16:45', action: 'Damage Reported', detail: 'DMG-2026-001: 5 units expired Paracetamol', icon: AlertTriangle, tone: 'bg-rose-50 text-rose-600' },
  { date: '2026-07-23', time: '10:00', action: 'PO-2026-002 Completed', detail: 'Full delivery received & verified', icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-600' },
  { date: '2026-07-22', time: '09:15', action: 'Physical Verification Done', detail: 'VER-2026-001: Ward A stock count', icon: ClipboardCheck, tone: 'bg-cyan-50 text-cyan-600' },
  { date: '2026-07-22', time: '08:00', action: 'Low Stock Alert', detail: 'Paracetamol 500mg below minimum level', icon: AlertTriangle, tone: 'bg-amber-50 text-amber-600' },
]

const quickLinks = [
  { title: 'Product Master', icon: Boxes, href: '/inventory/products', tone: 'from-blue-500 to-indigo-600' },
  { title: 'Purchase Request', icon: FileText, href: '/inventory/purchase-requests', tone: 'from-emerald-500 to-teal-600' },
  { title: 'Purchase Orders', icon: ShoppingCart, href: '/inventory/purchase-orders', tone: 'from-cyan-500 to-sky-600' },
  { title: 'Goods Receipt', icon: Truck, href: '/inventory/goods-receipt', tone: 'from-amber-400 to-orange-500' },
  { title: 'Stock Transfer', icon: ArrowLeftRight, href: '/inventory/stock-transfers', tone: 'from-violet-500 to-purple-600' },
  { title: 'Stock Adjustment', icon: SlidersHorizontal, href: '/inventory/stock-adjustments', tone: 'from-rose-500 to-red-600' },
  { title: 'Damages & Returns', icon: AlertTriangle, href: '/inventory/damage', tone: 'from-pink-500 to-fuchsia-600' },
  { title: 'Reports & Audit', icon: BarChart3, href: '/inventory/reports', tone: 'from-slate-700 to-slate-900' },
]

export default function InventoryDashboardPage() {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const visibleCards = useMemo(() => cards.filter((c) => !q || c.title.toLowerCase().includes(q)), [q])
  const visibleLinks = useMemo(() => quickLinks.filter((l) => !q || l.title.toLowerCase().includes(q)), [q])

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-cyan-950 to-indigo-950 p-6 text-white shadow-xl shadow-cyan-950/25">
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-indigo-400/10 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
              <Package className="h-7 w-7 text-cyan-200" />
            </span>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-cyan-200">Inventory &amp; Store</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight">Inventory Dashboard</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-300">
                Store management overview — stock health, procurement, distribution and audit in one place.
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                <span className="rounded-full bg-emerald-400/15 px-3 py-1 font-bold text-emerald-200 ring-1 ring-emerald-300/20">1,250 products</span>
                <span className="rounded-full bg-amber-400/15 px-3 py-1 font-bold text-amber-200 ring-1 ring-amber-300/20">23 low stock</span>
                <span className="rounded-full bg-rose-400/15 px-3 py-1 font-bold text-rose-200 ring-1 ring-rose-300/20">15 near expiry</span>
              </div>
            </div>
          </div>
          <div className="relative min-w-[240px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search cards and quick actions..."
              className="h-10 w-full rounded-xl border border-white/15 bg-white/10 pl-9 pr-3 text-sm text-white placeholder:text-slate-400 outline-none backdrop-blur focus:border-cyan-300/60 focus:ring-2 focus:ring-cyan-400/20"
            />
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {visibleCards.map((card) => {
          const Icon = card.icon
          return (
            <Link key={card.title} href={card.href} className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:ring-2 hover:ring-cyan-100">
              <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${card.from} ${card.to}`} />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-wide text-slate-400">{card.title}</p>
                  <h3 className="mt-1 text-2xl font-black text-slate-900">{card.value}</h3>
                  <p className="mt-0.5 text-[10px] text-slate-400">{card.desc}</p>
                </div>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${card.from} ${card.to} text-white shadow-lg transition-transform duration-300 group-hover:scale-110`}>
                  <Icon className="h-5 w-5" />
                </span>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full bg-gradient-to-r ${card.from} ${card.to}`} style={{ width: `${card.bar}%` }} />
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-[10px] font-black text-cyan-700">
                {card.btn} <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          )
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900">
              <Clock className="h-4 w-4 text-cyan-600" /> Recent Activities
            </h2>
            <Link href="/inventory/reports" className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[10px] font-black text-cyan-700 ring-1 ring-slate-200 hover:bg-cyan-50">
              View All <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="divide-y divide-slate-50">
            {activities.map((activity) => {
              const Icon = activity.icon
              return (
                <div key={`${activity.date}-${activity.time}-${activity.action}`} className="flex flex-wrap items-center gap-3 px-4 py-3 transition hover:bg-cyan-50/30">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${activity.tone}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-800">{activity.action}</p>
                    <p className="text-[10px] text-slate-400">{activity.detail}</p>
                  </div>
                  <div className="text-right text-[10px] text-slate-400">
                    <p className="font-bold text-slate-500">{activity.time}</p>
                    <p>{activity.date}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900">
            <Zap className="h-4 w-4 text-amber-500" /> Quick Actions
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {visibleLinks.map((link) => {
              const Icon = link.icon
              return (
                <Link
                  key={link.title}
                  href={link.href}
                  className="group flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/60 px-2 py-3 text-center transition-all duration-300 hover:-translate-y-0.5 hover:border-cyan-200 hover:bg-white hover:shadow-md"
                >
                  <span className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${link.tone} text-white shadow transition-transform group-hover:scale-110`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-[10px] font-bold text-slate-600">{link.title}</span>
                </Link>
              )
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-100 bg-cyan-50/60 px-4 py-3 text-[11px] text-slate-600">
        <p className="flex items-center gap-2">
          <ArrowDownUp className="h-4 w-4 text-cyan-600" />
          Inventory data is demo-backed in this module. Add, edit and delete actions on each screen are live in-session.
        </p>
        <Link href="/inventory/reports" className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 font-black text-cyan-700 ring-1 ring-cyan-200">
          Open Reports <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  )
}
