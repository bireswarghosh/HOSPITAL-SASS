'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, FileText, HardDrive, Loader2, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react'
import { jsPDF } from 'jspdf'

type Audit = { id: number; action: string; description: string | null; actor_name: string | null; created_at: string }
type Data = {
  stats: { active: number; archived: number; trashed: number; held: number; files: number; storageBytes: number; auditCount: number }
  integrity: { checked: number; ok: boolean; brokenAt: number | null; reason: string | null; head: string | null }
  expiring: { id: number; document_no: string; name: string; expires_at: string; category: string | null }[]
  recentAudit: Audit[]
}

function formatBytes(bytes: number) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index += 1 }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`
}

export default function MrdReportsPage() {
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/mrd/reports', { cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not load reports')
      setData(json.data)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load reports') } finally { setLoading(false); setRefreshing(false) }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const exportCsv = () => {
    if (!data) return
    const lines = [
      'Metric,Value',
      `Active documents,${data.stats.active}`,
      `Archived,${data.stats.archived}`,
      `Trash,${data.stats.trashed}`,
      `Legal hold,${data.stats.held}`,
      `Files,${data.stats.files}`,
      `Storage bytes,${data.stats.storageBytes}`,
      `Audit entries,${data.stats.auditCount}`,
      `Audit chain intact,${data.integrity.ok ? 'yes' : 'no'}`,
      '',
      'Expiring documents',
      'Document number,Name,Category,Expiry',
      ...data.expiring.map((doc) => `${doc.document_no},"${doc.name.replace(/"/g, '""')}",${doc.category ?? ''},${doc.expires_at}`),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `mrd-compliance-report-${new Date().toISOString().slice(0, 10)}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const exportPdf = () => {
    if (!data) return
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
    const width = pdf.internal.pageSize.getWidth() - 36
    let y = 18
    const write = (text: string, size: number, bold = false) => {
      pdf.setFontSize(size)
      pdf.setFont('helvetica', bold ? 'bold' : 'normal')
      const lines = pdf.splitTextToSize(text, width) as string[]
      for (const line of lines) {
        if (y > 280) { pdf.addPage(); y = 18 }
        pdf.text(line, 18, y)
        y += size * 0.5
      }
      y += 3
    }
    write('MRD Compliance Report', 18, true)
    write(`Generated: ${new Date().toLocaleString('en-IN')}`, 9)
    write(`Active: ${data.stats.active} | Archived: ${data.stats.archived} | Trash: ${data.stats.trashed} | Legal hold: ${data.stats.held}`, 10)
    write(`Files: ${data.stats.files} | Storage: ${formatBytes(data.stats.storageBytes)} | Audit entries: ${data.stats.auditCount}`, 10)
    write(`Audit chain: ${data.integrity.ok ? `INTACT (${data.integrity.checked} entries)` : `BROKEN at #${data.integrity.brokenAt}: ${data.integrity.reason}`}`, 11, true)
    write('Expiring documents', 12, true)
    data.expiring.forEach((doc) => write(`${doc.document_no} — ${doc.name} — ${doc.category ?? '—'} — ${new Date(doc.expires_at).toLocaleDateString('en-IN')}`, 9))
    write('Recent audit trail', 12, true)
    data.recentAudit.forEach((entry) => write(`${new Date(entry.created_at).toLocaleString('en-IN')} — ${entry.action} — ${entry.actor_name ?? '—'} — ${entry.description ?? ''}`, 8))
    pdf.save(`mrd-compliance-report-${new Date().toISOString().slice(0, 10)}.pdf`)
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 p-4 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20"><FileText className="h-5 w-5" /></span><div><h1 className="text-lg font-black">MRD Reports & Integrity</h1><p className="text-xs text-slate-300">Compliance statistics, expiry alerts and tamper-evident audit verification.</p></div></div>
          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => void load(true)} disabled={refreshing} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh</button><button type="button" onClick={exportCsv} disabled={!data} className="rounded-xl bg-white px-3 py-2 text-xs font-black text-indigo-900 shadow disabled:opacity-50">CSV</button><button type="button" onClick={exportPdf} disabled={!data} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-black text-indigo-900 shadow disabled:opacity-50"><Download className="h-4 w-4" /> PDF</button></div>
        </div>
      </div>
      {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div> : null}
      {loading ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading reports…</div> : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Active Documents', data.stats.active, FileText],
              ['Legal Hold', data.stats.held, ShieldAlert],
              ['Files Stored', data.stats.files, HardDrive],
              ['Storage Used', formatBytes(data.stats.storageBytes), HardDrive],
            ].map(([label, value, Icon]) => { const I = Icon as typeof FileText; return <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"><div className="flex items-center justify-between"><span className="text-[10px] font-bold text-slate-500">{String(label)}</span><I className="h-4 w-4 text-indigo-500" /></div><p className="mt-1 text-2xl font-black text-slate-900">{String(value)}</p></div> })}
          </div>
          <div className={`rounded-xl border p-3 shadow-sm ${data.integrity.ok ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50'}`}>
            <div className="flex items-start gap-2">{data.integrity.ok ? <ShieldCheck className="mt-0.5 h-5 w-5 text-emerald-600" /> : <ShieldAlert className="mt-0.5 h-5 w-5 text-rose-600" />}<div><h2 className={`text-sm font-black ${data.integrity.ok ? 'text-emerald-900' : 'text-rose-900'}`}>Audit Chain {data.integrity.ok ? 'Intact' : 'Broken'}</h2><p className={`mt-1 text-[11px] ${data.integrity.ok ? 'text-emerald-800' : 'text-rose-800'}`}>{data.integrity.ok ? `${data.integrity.checked} entries verified. No removed, reordered or modified audit entries detected.` : `Break at entry #${data.integrity.brokenAt}: ${data.integrity.reason}`}</p>{data.integrity.head ? <p className="mt-1 font-mono text-[9px] text-slate-500">Head: {data.integrity.head.slice(0, 24)}…</p> : null}</div></div>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"><h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><AlertTriangle className="h-4 w-4 text-rose-500" /> Expiring in 30 Days</h2>{data.expiring.length ? <div className="mt-2 space-y-1">{data.expiring.map((doc) => <a key={doc.id} href={`/mrd/documents/${doc.id}`} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px] hover:bg-rose-50"><span className="font-bold text-slate-700">{doc.name} · {doc.document_no}</span><span className="text-rose-600">{new Date(doc.expires_at).toLocaleDateString('en-IN')}</span></a>)}</div> : <p className="py-6 text-center text-xs text-slate-400">No documents expire in the next 30 days.</p>}</div>
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"><h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><CheckCircle2 className="h-4 w-4 text-emerald-500" /> Audit Totals</h2><div className="mt-2 grid grid-cols-2 gap-2"><div className="rounded-lg bg-slate-50 p-2.5"><p className="text-[9px] text-slate-500">Total Entries</p><p className="text-lg font-black text-slate-900">{data.stats.auditCount}</p></div><div className="rounded-lg bg-slate-50 p-2.5"><p className="text-[9px] text-slate-500">Archived</p><p className="text-lg font-black text-slate-900">{data.stats.archived}</p></div><div className="rounded-lg bg-slate-50 p-2.5"><p className="text-[9px] text-slate-500">Trash</p><p className="text-lg font-black text-slate-900">{data.stats.trashed}</p></div><div className="rounded-lg bg-slate-50 p-2.5"><p className="text-[9px] text-slate-500">Legal Hold</p><p className="text-lg font-black text-slate-900">{data.stats.held}</p></div></div></div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"><h2 className="text-sm font-black text-slate-900">Recent Audit Trail</h2><div className="mt-2 space-y-1.5">{data.recentAudit.map((entry) => <div key={entry.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px]"><span className="font-mono text-slate-400">#{entry.id}</span><span className="font-bold text-slate-700">{entry.action}</span><span className="text-slate-500">{entry.description ?? '—'}</span><span className="ml-auto text-slate-400">{entry.actor_name ?? '—'} · {new Date(entry.created_at).toLocaleString('en-IN')}</span></div>)}</div></div>
        </>
      ) : null}
    </div>
  )
}
