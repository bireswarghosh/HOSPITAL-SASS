'use client'

import { useState } from 'react'
import {
  Archive,
  Bell,
  BellRing,
  ClipboardList,
  PenLine,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import MrdRemindersPage from '@/components/mrd/mrd-reminders-page'
import MrdAlertsPage from '@/components/mrd/mrd-alerts-page'
import MrdApprovalsPage from '@/components/mrd/mrd-approvals-page'
import MrdSigningPage from '@/components/mrd/mrd-signing-page'
import MrdRequestsPage from '@/components/mrd/mrd-requests-page'
import MrdDocumentsPage from '@/components/mrd/mrd-documents-page'

type TabKey =
  | 'reminders'
  | 'alerts'
  | 'approvals'
  | 'signatures'
  | 'requests'
  | 'archive'
  | 'trash'

const TABS: Array<{
  key: TabKey
  label: string
  icon: typeof Bell
  activeClass: string
}> = [
  { key: 'reminders', label: 'Reminders', icon: Bell, activeClass: 'bg-gradient-to-r from-rose-500 to-red-600 text-white shadow' },
  { key: 'alerts', label: 'Alerts', icon: BellRing, activeClass: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow' },
  { key: 'approvals', label: 'Approvals', icon: ShieldCheck, activeClass: 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow' },
  { key: 'signatures', label: 'Signatures', icon: PenLine, activeClass: 'bg-gradient-to-r from-violet-500 to-purple-600 text-white shadow' },
  { key: 'requests', label: 'Document Requests', icon: ClipboardList, activeClass: 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow' },
  { key: 'archive', label: 'Archive', icon: Archive, activeClass: 'bg-gradient-to-r from-slate-600 to-slate-800 text-white shadow' },
  { key: 'trash', label: 'Trash', icon: Trash2, activeClass: 'bg-gradient-to-r from-red-500 to-rose-700 text-white shadow' },
]

/**
 * Single workspace for the MRD follow-up queues: reminders, alerts, approvals,
 * signature requests, document requests, archive and trash. Each tab mounts the
 * existing page component, so the seven sidebar entries collapse into one.
 */
export default function MrdWorkflowPage() {
  const [tab, setTab] = useState<TabKey>('reminders')

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white/80 p-2 shadow-sm backdrop-blur [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map((item) => {
          const Icon = item.icon
          const isActive = tab === item.key
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-black transition-all duration-150 ${
                isActive
                  ? item.activeClass
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {item.label}
            </button>
          )
        })}
      </div>

      {/* Keyed so switching tabs resets the section's local state. */}
      <div key={tab} className="min-w-0">
        {tab === 'reminders' ? <MrdRemindersPage /> : null}
        {tab === 'alerts' ? <MrdAlertsPage /> : null}
        {tab === 'approvals' ? <MrdApprovalsPage /> : null}
        {tab === 'signatures' ? <MrdSigningPage /> : null}
        {tab === 'requests' ? <MrdRequestsPage /> : null}
        {tab === 'archive' ? <MrdDocumentsPage mode="archive" /> : null}
        {tab === 'trash' ? <MrdDocumentsPage mode="trash" /> : null}
      </div>
    </div>
  )
}
