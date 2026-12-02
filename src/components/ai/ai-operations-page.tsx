'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  BedDouble,
  Building2,
  CheckCircle2,
  Clock,
  DoorOpen,
  RefreshCw,
  RotateCcw,
  Syringe,
} from 'lucide-react'
import { AiBars, AiHero, AiPanel, AiPill, AiStats } from './ai-ui'

type OpsData = {
  generatedAt: string
  stats: {
    bedUtilization: number
    otUtilization: number
    dischargeRate: number
    dischargeBasis: string
    readmissionRate: number
    totalBeds: number
    occupiedBeds: number
    vacantBeds: number
    dischargesToday: number
    discharges7: number
    readmits: number
    readmitTotal: number
    otBillsToday: number
    otRoomsToday: number
    otCapacity: number
  }
  departments: {
    departmentId: number
    department: string
    beds: number
    occupied: number
    vacant: number
    utilization: number
    status: string
    alerts: number
  }[]
  alerts: { time: string; type: string; message: string; department: string }[]
}

export default function AiOperationsPage() {
  const [data, setData] = useState<OpsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true)
    else setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/ai/operations', { cache: 'no-store' }).then((res) => res.json())
      if (!response.success) throw new Error(response.message ?? 'Failed to load operations data')
      setData(response.data as OpsData)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load operations data')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const stats = data?.stats

  return (
    <div className="space-y-4">
      <AiHero
        icon={Building2}
        title="Hospital Operations AI"
        subtitle="AI-powered operations management and resource optimization, computed from the live hospital database."
        tone="from-cyan-950 via-sky-950 to-slate-950"
        badges={['Live database', 'Read-only', 'Tenant scoped']}
        actions={
          <>
            <button type="button" onClick={() => void load(true)} disabled={refreshing} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20 disabled:opacity-50">
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <Link href="/ai/dashboard" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20">
              <ArrowLeft className="h-3.5 w-3.5" /> AI Dashboard
            </Link>
          </>
        }
      />

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" /> {error}</span>
          <button type="button" onClick={() => void load(true)} className="rounded-full bg-rose-600 px-3 py-1.5 text-xs font-black text-white">Retry</button>
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => <div key={item} className="h-28 animate-pulse rounded-2xl bg-slate-100" />)}
        </div>
      ) : stats ? (
        <>
          <AiStats
            items={[
              { label: 'Bed Utilization', value: `${stats.bedUtilization}%`, hint: `${stats.occupiedBeds}/${stats.totalBeds} beds · ${stats.vacantBeds} free`, icon: BedDouble, tone: 'from-cyan-500 to-sky-600' },
              { label: 'OT Utilization', value: `${stats.otUtilization}%`, hint: `${stats.otRoomsToday}/${stats.otCapacity} OT rooms today`, icon: Syringe, tone: 'from-indigo-500 to-blue-600' },
              { label: 'Discharge Rate', value: `${stats.dischargeRate}/day`, hint: `Based on ${stats.dischargeBasis}`, icon: DoorOpen, tone: 'from-emerald-500 to-teal-600' },
              { label: 'Readmission Rate', value: `${stats.readmissionRate}%`, hint: `${stats.readmits}/${stats.readmitTotal} in 90 days`, icon: RotateCcw, tone: 'from-rose-500 to-red-600' },
            ]}
          />

          <div className="grid gap-4 xl:grid-cols-3">
            <div className="space-y-4 xl:col-span-2">
              <AiPanel title="Department Status" icon={Building2} subtitle={`${data?.departments.length ?? 0} departments · live bed occupancy`}>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">
                        {['Department', 'Beds', 'Occupied', 'Vacant', 'Utilization', 'Status', 'Alerts'].map((column) => (
                          <th key={column} className="whitespace-nowrap px-3 py-2.5 font-black">{column}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data?.departments.map((dept) => (
                        <tr key={dept.departmentId} className="border-b border-slate-50 last:border-0 hover:bg-cyan-50/30">
                          <td className="px-3 py-2.5 font-bold text-slate-800">{dept.department}</td>
                          <td className="px-3 py-2.5 text-slate-600">{dept.beds}</td>
                          <td className="px-3 py-2.5 text-slate-600">{dept.occupied}</td>
                          <td className="px-3 py-2.5 text-slate-600">{dept.vacant}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-700">{dept.utilization}%</span>
                              <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                                <span className={`block h-full rounded-full ${dept.utilization >= 90 ? 'bg-rose-500' : dept.utilization >= 85 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, dept.utilization)}%` }} />
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5"><AiPill value={dept.status} /></td>
                          <td className="px-3 py-2.5">
                            {dept.alerts > 0 ? <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[9px] font-black text-rose-700 ring-1 ring-inset ring-rose-200">{dept.alerts}</span> : <span className="text-slate-300">—</span>}
                          </td>
                        </tr>
                      ))}
                      {(data?.departments.length ?? 0) === 0 ? (
                        <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">No bed/occupancy records found for this hospital.</td></tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </AiPanel>

              <AiPanel title="Capacity Snapshot" icon={BedDouble}>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2">
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Total Beds</p>
                    <p className="text-xl font-black text-slate-900">{stats.totalBeds}</p>
                  </div>
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2">
                    <p className="text-[9px] font-black uppercase tracking-widest text-emerald-600">Occupied</p>
                    <p className="text-xl font-black text-emerald-700">{stats.occupiedBeds}</p>
                  </div>
                  <div className="rounded-xl border border-cyan-100 bg-cyan-50/60 px-3 py-2">
                    <p className="text-[9px] font-black uppercase tracking-widest text-cyan-600">Vacant</p>
                    <p className="text-xl font-black text-cyan-700">{stats.vacantBeds}</p>
                  </div>
                </div>
                <div className="mt-3">
                  <AiBars
                    items={[
                      { label: 'Bed occupancy', value: stats.bedUtilization, color: 'bg-gradient-to-r from-cyan-500 to-sky-500' },
                      { label: 'OT utilization', value: stats.otUtilization, color: 'bg-gradient-to-r from-indigo-500 to-violet-500' },
                    ]}
                  />
                </div>
              </AiPanel>
            </div>

            <AiPanel title="Operational Alerts" icon={AlertTriangle} subtitle={`${data?.alerts.length ?? 0} live signals`}>
              <div className="space-y-2">
                {data?.alerts.map((alert, index) => (
                  <div
                    key={`${alert.type}-${index}`}
                    className={`rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 ${
                      alert.type === 'Critical' ? 'border-l-4 border-l-rose-500' : alert.type === 'Warning' ? 'border-l-4 border-l-amber-400' : 'border-l-4 border-l-sky-500'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <AiPill value={alert.type} />
                        <span className="text-[9px] text-slate-400">{alert.department}</span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[9px] text-slate-400"><Clock className="h-2.5 w-2.5" /> {alert.time}</span>
                    </div>
                    <p className="mt-1.5 text-[10px] leading-relaxed text-slate-600">{alert.message}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-1.5 rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2 text-[9px] text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Calculated from live bed, OT, discharge and readmission tables.
              </div>
            </AiPanel>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-[10px] text-slate-500">
            Data source: live hospital database · generated {data ? new Date(data.generatedAt).toLocaleString() : '—'} · refresh to recalculate.
          </div>
        </>
      ) : null}
    </div>
  )
}
