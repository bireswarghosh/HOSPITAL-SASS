'use client'

export type ChartData = {
  title?: string
  labels: string[]
  values: number[]
}

/** Lightweight bar visualisation for voice/chat query results. No chart lib needed. */
export default function ChartBars({ chart }: { chart: ChartData }) {
  const max = Math.max(...chart.values, 1)
  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-3">
      {chart.title ? (
        <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-slate-500">{chart.title}</p>
      ) : null}
      <div className="space-y-1.5">
        {chart.labels.map((label, i) => {
          const value = chart.values[i] ?? 0
          const pct = Math.max(2, Math.round((value / max) * 100))
          return (
            <div key={`${label}-${i}`} className="flex items-center gap-2">
              <span className="w-28 shrink-0 truncate text-[10px] font-bold text-slate-600" title={label}>
                {label}
              </span>
              <div className="h-4 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100 ring-1 ring-inset ring-slate-200">
                <div
                  className="flex h-full items-center justify-end rounded-full bg-gradient-to-r from-cyan-500 to-blue-600 pr-1"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="w-14 shrink-0 text-right font-mono text-[10px] font-black text-slate-800">
                {value.toLocaleString('en-IN')}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
