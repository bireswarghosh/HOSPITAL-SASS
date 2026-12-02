'use client'

import { useState } from 'react'
import { BedDouble, Hospital, UserRound } from 'lucide-react'
import NurseMaster from '../NurseMaster/page'
import NurseStationMaster from '../NurseStationMaster/page'
import NurseStationDetailMaster from '../NurseStationDetailMaster/page'

type Tab = 'nurse' | 'station' | 'detail'

const TABS: Array<{ key: Tab; label: string; icon: React.ElementType; activeClass: string }> = [
  { key: 'nurse', label: 'Nurse Master', icon: UserRound, activeClass: 'bg-fuchsia-600 text-white shadow-md shadow-fuchsia-500/30' },
  { key: 'station', label: 'Nurse Station Master', icon: Hospital, activeClass: 'bg-emerald-600 text-white shadow-md shadow-emerald-500/30' },
  { key: 'detail', label: 'Nurse Station Detail Master', icon: BedDouble, activeClass: 'bg-teal-600 text-white shadow-md shadow-teal-500/30' },
]

export default function NurseStationPage() {
  const [activeTab, setActiveTab] = useState<Tab>('nurse')

  return (
    <div className="flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col gap-3" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      <div className="relative flex flex-wrap items-center gap-3 overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-r from-fuchsia-600 via-purple-600 to-teal-600 p-3 text-white shadow-lg">
        <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl" />
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 shadow-inner backdrop-blur"><StethoscopeStar className="h-5 w-5" /></div>
          <div>
            <h1 className="text-lg font-black tracking-tight leading-tight">🧑‍⚕️ Nurse Station</h1>
            <p className="text-[11px] leading-tight text-white/70">{TABS.find(t=>t.key===activeTab)?.label} · nurses, stations &amp; bed assignments</p>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap gap-1.5">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={()=>setActiveTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all ${activeTab===t.key ? t.activeClass : 'bg-white/10 text-white/80 backdrop-blur hover:bg-white/20'}`}
            >
              <t.icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        {activeTab==='nurse' && <NurseMaster embedded />}
        {activeTab==='station' && <NurseStationMaster embedded />}
        {activeTab==='detail' && <NurseStationDetailMaster embedded />}
      </div>
    </div>
  )
}

function StethoscopeStar({ className = '' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
      <path d="M8 15v1a6 6 0 0 0 6 6a6 6 0 0 0 6-6v-4" />
      <circle cx="20" cy="10" r="2" />
    </svg>
  )
}