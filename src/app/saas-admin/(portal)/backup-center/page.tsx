import { redirect } from 'next/navigation'
import { AlertTriangle, CheckCircle2, Database, Download, HardDrive, ShieldCheck, Terminal } from 'lucide-react'
import { getSuperAdminAccount } from '@/lib/superadmin'
import { getStorageOverview, formatStorage } from '@/lib/platform-storage'
import { prisma } from '@/lib/prisma'
import { PageHeader, Card, StatCard } from '@/components/saas-admin/ui'
import StorageTablesDialog from './storage-tables-dialog'

export const metadata = { title: 'Backup Center · Platform Administration' }

export default async function BackupCenterPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  const [storage, lastCycle] = await Promise.all([
    getStorageOverview(),
    prisma.monitoring_execution_log.findFirst({ orderBy: { id: 'desc' }, select: { result: true, started_at: true } }),
  ])

  const checklist = [
    { label: 'Database reachable', ok: true, note: `${storage.databaseName} · ${formatStorage(storage.databaseBytes)}` },
    { label: 'MRD storage driver', ok: true, note: storage.mrd.driver === 's3' ? `S3 bucket ${storage.mrd.bucket ?? ''}` : 'Local private-uploads' },
    { label: 'MRD encryption', ok: storage.mrd.encryption !== 'none', note: storage.mrd.encryption ?? 'not configured' },
    { label: 'Monitoring collector', ok: Boolean(lastCycle), note: lastCycle ? `${lastCycle.result} · ${lastCycle.started_at.toLocaleString('en-IN')}` : 'No cycle recorded' },
  ]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Backup Center"
        subtitle="Backup readiness, database footprint and recovery commands"
        icon={<Download className="h-5 w-5" />}
        gradient="linear-gradient(135deg,#10b981,#047857)"
      />

      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11px] font-semibold text-amber-800">
        <span className="flex items-center gap-1.5 font-black"><AlertTriangle className="h-4 w-4" /> No automated backup job is configured in this deployment.</span>
        <p className="mt-1 font-medium text-amber-700">This screen reports readiness and gives operators the exact commands. Schedule a real backup job on the server or storage provider before relying on it.</p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard label="Database size" value={formatStorage(storage.databaseBytes)} hint={storage.databaseName} icon={<Database className="h-5 w-5" />} gradient="linear-gradient(135deg,#0ea5e9,#0369a1)" />
        <StatCard label="Tables" value={storage.tableCount} hint="to include in dumps" icon={<HardDrive className="h-5 w-5" />} gradient="linear-gradient(135deg,#8b5cf6,#6d28d9)" />
        <StatCard label="MRD driver" value={storage.mrd.driver.toUpperCase()} hint={storage.mrd.bucket ?? 'local files'} icon={<ShieldCheck className="h-5 w-5" />} gradient="linear-gradient(135deg,#10b981,#047857)" />
        <StatCard label="Last monitoring cycle" value={lastCycle?.result ?? '—'} hint={lastCycle ? lastCycle.started_at.toLocaleDateString('en-IN') : 'none'} icon={<Download className="h-5 w-5" />} gradient="linear-gradient(135deg,#f59e0b,#b45309)" />
      </div>

      <StorageTablesDialog tables={storage.largeTables} databaseBytes={storage.databaseBytes} />

      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Backup readiness" icon={<CheckCircle2 className="h-4 w-4" />}>
          <ul className="space-y-2">
            {checklist.map((item) => (
              <li key={item.label} className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2">
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${item.ok ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                  {item.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-black text-slate-800">{item.label}</p>
                  <p className="text-[9px] font-semibold text-slate-500">{item.note}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Recovery commands" icon={<Terminal className="h-4 w-4" />}>
          <p className="mb-2 text-[10px] font-semibold text-slate-500">Run from the deployment host. Store the output in your encrypted backup bucket.</p>
          <div className="space-y-2 font-mono text-[10px]">
            <div className="rounded-xl bg-slate-900 px-3 py-2 text-slate-100">
              <p className="mb-1 text-[8px] font-black uppercase tracking-wide text-cyan-300">PostgreSQL dump</p>
              pg_dump -Fc --no-owner --no-acl "$DATABASE_URL" &gt; lords-$(date +%F).dump
            </div>
            <div className="rounded-xl bg-slate-900 px-3 py-2 text-slate-100">
              <p className="mb-1 text-[8px] font-black uppercase tracking-wide text-cyan-300">MRD files</p>
              tar -czf mrd-private-$(date +%F).tar.gz private-uploads/mrd
            </div>
            <div className="rounded-xl bg-slate-900 px-3 py-2 text-slate-100">
              <p className="mb-1 text-[8px] font-black uppercase tracking-wide text-cyan-300">Restore</p>
              pg_restore -d "$DATABASE_URL" --no-owner --clean lords-YYYY-MM-DD.dump
            </div>
          </div>
          <p className="mt-2 text-[9px] font-semibold text-slate-400">If MRD storage uses S3/R2, enable bucket versioning and cross-region replication instead of the tar command.</p>
        </Card>
      </div>
    </div>
  )
}
