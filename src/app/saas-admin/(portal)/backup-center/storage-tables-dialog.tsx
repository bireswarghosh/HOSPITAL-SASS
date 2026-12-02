'use client'

import { useState } from 'react'
import { Database, Table2, X } from 'lucide-react'

export type StorageTableRow = {
  schema: string
  table: string
  bytes: number
  rows: number
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`
}

export default function StorageTablesDialog({
  tables,
  databaseBytes,
}: {
  tables: StorageTableRow[]
  databaseBytes: number
}) {
  const [open, setOpen] = useState(false)
  const total = tables.reduce((sum, table) => sum + table.bytes, 0)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-amber-200 hover:shadow-md"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md">
          <Table2 className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-black uppercase tracking-wide text-slate-400">Tables</span>
          <span className="block text-2xl font-black text-slate-800">{tables.length}</span>
          <span className="block text-[10px] font-semibold text-slate-400">{formatBytes(total)} used by tables over 5 MB · click to view</span>
        </span>
        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-black text-amber-700 ring-1 ring-amber-100">&gt; 5 MB</span>
      </button>

      {open ? (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20"><Database className="h-4 w-4" /></span>
                <div>
                  <h2 className="text-sm font-black">Tables using more than 5 MB</h2>
                  <p className="text-[10px] text-slate-300">{formatBytes(databaseBytes)} database · {tables.length} table{tables.length === 1 ? '' : 's'} over 5 MB</p>
                </div>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"><X className="h-4 w-4" /></button>
            </div>
            <div className="overflow-auto p-4">
              {tables.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
                  <p className="text-xs font-black text-slate-600">No tables are over 5 MB yet.</p>
                  <p className="mt-1 text-[10px] text-slate-400">The database is still small enough that no individual table crosses the threshold.</p>
                </div>
              ) : (
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-white text-[10px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">#</th>
                    <th className="px-3 py-2 font-medium">Table</th>
                    <th className="px-3 py-2 font-medium">Rows</th>
                    <th className="px-3 py-2 text-right font-medium">Size</th>
                    <th className="px-3 py-2 font-medium">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tables.map((table, index) => {
                    const pct = databaseBytes ? Math.min(100, Math.round((table.bytes / databaseBytes) * 100)) : 0
                    return (
                      <tr key={`${table.schema}.${table.table}`} className="hover:bg-amber-50/40">
                        <td className="px-3 py-2 font-mono text-[10px] font-bold text-slate-400">{index + 1}</td>
                        <td className="px-3 py-2 font-semibold text-slate-800">{table.table}</td>
                        <td className="px-3 py-2 tabular-nums text-slate-600">{table.rows.toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums text-slate-700">{formatBytes(table.bytes)}</td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-600" style={{ width: `${Math.max(3, pct)}%` }} /></div>
                            <span className="text-[10px] font-bold text-slate-400">{pct}%</span>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
