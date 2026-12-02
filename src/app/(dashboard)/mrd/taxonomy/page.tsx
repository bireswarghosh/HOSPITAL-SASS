'use client'

import { useState } from 'react'
import { FolderHeart, Layers, SlidersHorizontal, Tag, FolderTree } from 'lucide-react'
import MrdTaxonomyPage from '@/components/mrd/mrd-taxonomy-page'

type Kind = 'folders' | 'categories' | 'subcategories' | 'tags' | 'stages'

const TABS: Array<{
  key: Kind
  label: string
  hint: string
  icon: typeof Layers
  activeClass: string
}> = [
  { key: 'folders', label: 'Folders', hint: 'Organise documents into a folder tree', icon: FolderHeart, activeClass: 'bg-gradient-to-r from-indigo-500 to-blue-600 text-white shadow-md' },
  { key: 'categories', label: 'Categories', hint: 'Group records by type', icon: Layers, activeClass: 'bg-gradient-to-r from-violet-500 to-purple-600 text-white shadow-md' },
  { key: 'subcategories', label: 'Subcategories', hint: 'Second level inside each category', icon: FolderTree, activeClass: 'bg-gradient-to-r from-sky-500 to-cyan-600 text-white shadow-md' },
  { key: 'tags', label: 'Tags', hint: 'Reusable cross-cutting labels', icon: Tag, activeClass: 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md' },
  { key: 'stages', label: 'Stages', hint: 'Workflow states such as Draft or Approved', icon: SlidersHorizontal, activeClass: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-md' },
]

/**
 * One workspace for the MRD taxonomy masters (folders, categories,
 * subcategories, tags and stages). Each tab renders the same editor component
 * with a different `kind`, so the five sidebar entries collapse into this page.
 */
export default function MrdTaxonomyTabsPage() {
  const [tab, setTab] = useState<Kind>('folders')
  const active = TABS.find((t) => t.key === tab) ?? TABS[0]

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-3xl bg-[#0b1026] px-5 py-4 text-white shadow-xl shadow-indigo-950/25">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="absolute right-[-4rem] top-[-5rem] h-56 w-56 rounded-full bg-indigo-500/30 blur-3xl" />
          <div className="absolute bottom-[-6rem] left-[30%] h-48 w-48 rounded-full bg-cyan-500/20 blur-3xl" />
        </div>

        <div className="relative flex flex-wrap items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-blue-600 to-cyan-400 shadow-lg shadow-indigo-500/40">
            <Layers className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-[0.26em] text-cyan-300">MRD Documents</p>
            <h1 className="mt-0.5 text-xl font-black tracking-tight">Taxonomy</h1>
            <p className="mt-0.5 text-[11.5px] font-medium text-slate-300">
              Folders, categories, subcategories, tags and workflow stages for every medical record.
            </p>
          </div>
        </div>

        <div className="relative mt-3 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TABS.map((t) => {
            const Icon = t.icon
            const isActive = tab === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                title={t.hint}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-black transition-all duration-150 ${
                  isActive ? t.activeClass : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 px-1">
        <p className="text-[11px] font-semibold text-slate-500">{active.hint}</p>
      </div>

      {/* Keyed so switching tabs resets the editor's local state. */}
      <MrdTaxonomyPage key={tab} kind={tab} embedded />
    </div>
  )
}
