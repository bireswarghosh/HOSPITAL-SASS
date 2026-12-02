'use client'

import { useState } from 'react'
import { Clock, FolderOpen, Settings2, Syringe, Wrench, Sparkles } from 'lucide-react'
import OTMaster from '../OTMaster/page'
import OTSlotMaster from '../OTSlotMaster/page'
import OTType from '../OTType/page'
import OTCategory from '../OTCategory/page'
import OTItemMaster from '../OTItemMaster/page'

type Tab = 'master' | 'slot' | 'type' | 'category' | 'item'

const TABS: Array<{ key: Tab; label: string; hint: string; icon: React.ElementType; activeClass: string }> = [
  { key: 'master', label: 'O.T. Master', hint: 'Theatres, rates & status', icon: Syringe, activeClass: 'bg-gradient-to-r from-rose-500 to-red-500 text-white shadow-lg shadow-rose-500/40' },
  { key: 'slot', label: 'O.T. Slot Master', hint: 'Time slots & department mapping', icon: Clock, activeClass: 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-lg shadow-sky-500/40' },
  { key: 'type', label: 'OT Type', hint: 'OT type catalogue', icon: Wrench, activeClass: 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-500/40' },
  { key: 'category', label: 'OT Category', hint: 'OT category catalogue', icon: FolderOpen, activeClass: 'bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/40' },
  { key: 'item', label: 'OT Item', hint: 'Chargeable items & service flags', icon: Settings2, activeClass: 'bg-gradient-to-r from-cyan-500 to-teal-500 text-white shadow-lg shadow-cyan-500/40' },
]

export default function OTAllPage() {
  const [activeTab, setActiveTab] = useState<Tab>('master')
  const active = TABS.find(t => t.key === activeTab)

  return (
    <div className="flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col gap-3" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#140607] px-5 py-4 text-white shadow-xl shadow-rose-950/30">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="orb right-[6%] top-[-110%] h-[13rem] w-[13rem] bg-rose-600/35" />
          <div className="orb bottom-[-120%] left-[38%] h-[12rem] w-[12rem] bg-orange-500/25" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-2%] top-[-60%] h-[9rem] w-[9rem] bg-cyan-500/20" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-rose-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-lg shadow-rose-500/40">
            <Syringe className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-black tracking-tight">
              OT Management{' '}
              <span className="bg-gradient-to-r from-rose-300 via-orange-300 to-cyan-300 bg-clip-text text-transparent">
                Suite
              </span>
            </h1>
            <p className="flex items-center gap-1.5 truncate text-[11px] font-semibold text-rose-100/70">
              <Sparkles className="h-3 w-3 shrink-0" />
              {active?.label} · {active?.hint}
            </p>
          </div>
          <div className="ml-auto flex flex-wrap gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] p-1.5 backdrop-blur">
            {TABS.map(t => {
              const Icon = t.icon
              const isActive = activeTab === t.key
              return (
                <button
                  key={t.key}
                  onClick={() => setActiveTab(t.key)}
                  title={t.hint}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black transition-all duration-200 ${isActive ? t.activeClass : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}
                >
                  <Icon className="h-3.5 w-3.5" /> {t.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        {activeTab === 'master' && <OTMaster embedded />}
        {activeTab === 'slot' && <OTSlotMaster embedded />}
        {activeTab === 'type' && <OTType embedded />}
        {activeTab === 'category' && <OTCategory embedded />}
        {activeTab === 'item' && <OTItemMaster embedded />}
      </div>
    </div>
  )
}
