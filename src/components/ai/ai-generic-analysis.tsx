'use client'

import { useMemo, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Brain, Download, RefreshCw, Search, Sparkles } from 'lucide-react'
import {
  AiBars,
  AiHero,
  AiInsights,
  AiPanel,
  AiPill,
  AiStats,
  AiTable,
  type AiColumn,
  type AiStat,
} from './ai-ui'

export type AiSection =
  | { type: 'table'; title: string; icon?: LucideIcon; columns: AiColumn[]; rows: Record<string, unknown>[]; span?: 1 | 2 }
  | { type: 'insights'; title: string; icon?: LucideIcon; items: { title: string; detail: string; tone?: string }[]; span?: 1 | 2 }
  | { type: 'bars'; title: string; icon?: LucideIcon; items: { label: string; value: number; max?: number; color?: string }[]; span?: 1 | 2 }
  | { type: 'list'; title: string; icon?: LucideIcon; items: { title: string; detail: string; status?: string }[]; span?: 1 | 2 }
  | { type: 'cards'; title: string; icon?: LucideIcon; items: { label: string; value: string; hint?: string; tone?: string }[]; span?: 1 | 2 }
  | { type: 'text'; title: string; icon?: LucideIcon; body: string; span?: 1 | 2 }

export type AiAnalysisConfig = {
  title: string
  subtitle: string
  eyebrow?: string
  icon?: LucideIcon
  tone?: string
  badges?: string[]
  stats: AiStat[]
  sections: AiSection[]
}

export default function AiGenericAnalysis({ config }: { config: AiAnalysisConfig }) {
  const [query, setQuery] = useState('')
  const [refreshedAt, setRefreshedAt] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const q = query.trim().toLowerCase()

  const sections = useMemo(() => {
    if (!q) return config.sections
    return config.sections.map((section) => {
      if (section.type === 'table') {
        return {
          ...section,
          rows: section.rows.filter((row) =>
            Object.values(row).some((value) => String(value ?? '').toLowerCase().includes(q))
          ),
        }
      }
      if (section.type === 'insights') {
        return {
          ...section,
          items: section.items.filter((item) => `${item.title} ${item.detail}`.toLowerCase().includes(q)),
        }
      }
      if (section.type === 'list') {
        return {
          ...section,
          items: section.items.filter((item) => `${item.title} ${item.detail}`.toLowerCase().includes(q)),
        }
      }
      return section
    })
  }, [config.sections, q])

  const refresh = () => {
    setBusy(true)
    window.setTimeout(() => {
      setBusy(false)
      setRefreshedAt(new Date().toLocaleTimeString())
    }, 500)
  }

  const exportCsv = () => {
    const tables = config.sections.filter((section): section is Extract<AiSection, { type: 'table' }> => section.type === 'table')
    if (!tables.length) return
    const lines: string[] = []
    for (const table of tables) {
      lines.push(`"${table.title}"`)
      lines.push(table.columns.map((column) => `"${column.header}"`).join(','))
      for (const row of table.rows) {
        lines.push(table.columns.map((column) => `"${String(row[column.accessor] ?? '').replace(/"/g, '""')}"`).join(','))
      }
      lines.push('')
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${config.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      <AiHero
        icon={config.icon ?? Brain}
        eyebrow={config.eyebrow}
        title={config.title}
        subtitle={config.subtitle}
        badges={config.badges ?? ['Read-only AI', 'Mock intelligence layer', 'Explainable insights']}
        tone={config.tone}
        actions={
          <>
            <button type="button" onClick={refresh} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20 disabled:opacity-50">
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-black text-indigo-800 shadow transition hover:bg-indigo-50">
              <Download className="h-3.5 w-3.5" /> Export
            </button>
          </>
        }
      />

      <AiStats items={config.stats} columns={config.stats.length > 4 ? 6 : 4} />

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${config.title.toLowerCase()} data, insights and tables...`}
            className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1.5 text-[10px] font-black text-indigo-700 ring-1 ring-indigo-100">
          <Sparkles className="h-3.5 w-3.5" /> AI analysis ready
        </span>
        {refreshedAt ? <span className="text-[10px] text-slate-400">Refreshed {refreshedAt}</span> : null}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {sections.map((section, index) => {
          const span = section.span === 2 || section.type === 'table' ? 'xl:col-span-2' : ''
          if (section.type === 'table') {
            return (
              <AiPanel key={`${section.title}-${index}`} title={section.title} icon={section.icon} className={span} subtitle={`${section.rows.length} rows`}>
                <AiTable columns={section.columns} rows={section.rows} />
              </AiPanel>
            )
          }
          if (section.type === 'insights') {
            return (
              <AiPanel key={`${section.title}-${index}`} title={section.title} icon={section.icon} className={span}>
                <AiInsights items={section.items} />
              </AiPanel>
            )
          }
          if (section.type === 'bars') {
            return (
              <AiPanel key={`${section.title}-${index}`} title={section.title} icon={section.icon} className={span}>
                <AiBars items={section.items} />
              </AiPanel>
            )
          }
          if (section.type === 'list') {
            return (
              <AiPanel key={`${section.title}-${index}`} title={section.title} icon={section.icon} className={span}>
                <div className="space-y-2">
                  {section.items.map((item, itemIndex) => (
                    <div key={`${item.title}-${itemIndex}`} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2">
                      <div>
                        <p className="text-xs font-bold text-slate-800">{item.title}</p>
                        <p className="mt-0.5 text-[10px] text-slate-500">{item.detail}</p>
                      </div>
                      {item.status ? <AiPill value={item.status} /> : null}
                    </div>
                  ))}
                </div>
              </AiPanel>
            )
          }
          if (section.type === 'cards') {
            return (
              <AiPanel key={`${section.title}-${index}`} title={section.title} icon={section.icon} className={span}>
                <div className="grid gap-2 sm:grid-cols-2">
                  {section.items.map((item) => (
                    <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2">
                      <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{item.label}</p>
                      <p className="mt-0.5 text-lg font-black text-slate-900">{item.value}</p>
                      {item.hint ? <p className="text-[10px] text-slate-400">{item.hint}</p> : null}
                    </div>
                  ))}
                </div>
              </AiPanel>
            )
          }
          return (
            <AiPanel key={`${section.title}-${index}`} title={section.title} icon={section.icon} className={span}>
              <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600">{section.body}</p>
            </AiPanel>
          )
        })}
      </div>
    </div>
  )
}
