import { redirect } from 'next/navigation'
import { Database, HardDrive, Server, Table2 } from 'lucide-react'
import { getSuperAdminAccount } from '@/lib/superadmin'
import { getStorageOverview, formatStorage } from '@/lib/platform-storage'
import { PageHeader, Card, StatCard } from '@/components/saas-admin/ui'

export const metadata = { title: 'Storage Center · Platform Administration' }

export default async function StoragePage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')
  const storage = await getStorageOverview()
  const totalTableBytes = storage.tables.reduce((sum, table) => sum + table.bytes, 0)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Storage Center"
        subtitle="Database size, largest tables and private MRD file storage"
        icon={<HardDrive className="h-5 w-5" />}
        gradient="linear-gradient(135deg,#f59e0b,#d97706)"
      />

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard label="Database size" value={formatStorage(storage.databaseBytes)} hint={storage.databaseName} icon={<Database className="h-5 w-5" />} gradient="linear-gradient(135deg,#0ea5e9,#0369a1)" />
        <StatCard label="Tables" value={storage.tableCount} hint="public schema tables" icon={<Table2 className="h-5 w-5" />} gradient="linear-gradient(135deg,#8b5cf6,#6d28d9)" />
        <StatCard label="Top 20 tables" value={formatStorage(totalTableBytes)} hint="combined relation size" icon={<Server className="h-5 w-5" />} gradient="linear-gradient(135deg,#10b981,#047857)" />
        <StatCard label="MRD driver" value={storage.mrd.driver.toUpperCase()} hint={storage.mrd.encryption ?? 'local private files'} icon={<HardDrive className="h-5 w-5" />} gradient="linear-gradient(135deg,#ec4899,#be185d)" />
      </div>

      <Card title="Largest tables" icon={<Table2 className="h-4 w-4" />} badge="Top 20">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">Table</th>
                <th className="px-3 py-2 font-medium">Rows</th>
                <th className="px-3 py-2 text-right font-medium">Size</th>
                <th className="px-3 py-2 font-medium">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {storage.tables.map((table) => {
                const pct = storage.databaseBytes ? Math.min(100, Math.round((table.bytes / storage.databaseBytes) * 100)) : 0
                return (
                  <tr key={`${table.schema}.${table.table}`} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-semibold text-slate-800">{table.table}</td>
                    <td className="px-3 py-2 tabular-nums text-slate-600">{table.rows.toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums text-slate-700">{formatStorage(table.bytes)}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-600" style={{ width: `${Math.max(3, pct)}%` }} /></div>
                        <span className="text-[10px] font-bold text-slate-400">{pct}%</span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="MRD private storage" icon={<HardDrive className="h-4 w-4" />}>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3"><p className="text-[9px] font-black uppercase tracking-wide text-slate-400">Driver</p><p className="mt-1 text-sm font-black uppercase text-slate-800">{storage.mrd.driver}</p></div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3"><p className="text-[9px] font-black uppercase tracking-wide text-slate-400">Bucket</p><p className="mt-1 truncate text-sm font-black text-slate-800">{storage.mrd.bucket ?? 'Local private-uploads'}</p></div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3"><p className="text-[9px] font-black uppercase tracking-wide text-slate-400">Encryption</p><p className="mt-1 text-sm font-black text-slate-800">{storage.mrd.encryption ?? 'none'}</p></div>
        </div>
      </Card>
    </div>
  )
}
