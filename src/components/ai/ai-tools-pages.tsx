'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coins,
  Database,
  FileSearch,
  FileText,
  ListChecks,
  Minus,
  Monitor,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Upload,
  UserCog,
  UserRound,
  UserShield,
  Users,
  Warehouse,
  XCircle,
} from 'lucide-react'
import { mockAuditLog, mockDatabaseQueryResults, mockRoleAccess } from '@/lib/ai-data'
import { AiHero, AiPanel, AiPatientBanner, AiPill, AiStats } from './ai-ui'
import { fmtLiveDate, isCancelledTest, isImagingTest, toBannerPatient, useLivePatient, LivePatientToolbar } from './ai-patient-pages'

type AnyRecord = Record<string, unknown>

function modalityOf(name: string): string {
  const text = ` ${name.toUpperCase()} `
  if (text.includes('MAMMO')) return 'Mammography'
  if (text.includes('CT')) return 'CT'
  if (text.includes('MRI')) return 'MRI'
  if (text.includes('PET')) return 'PET'
  if (text.includes('USG') || text.includes('ULTRASOUND') || text.includes('ULTRA SOUND') || text.includes('DOPPLER')) return 'Ultrasound'
  if (text.includes('ECHO')) return 'Echo'
  if (text.includes('ECG') || text.includes('TMT') || text.includes('HOLTER')) return 'ECG'
  if (text.includes('EEG') || text.includes('EMG') || text.includes('NCV')) return 'Neuro'
  if (text.includes('OPG') || text.includes('CEPH')) return 'Dental'
  if (text.includes('BMD') || text.includes('DEXA')) return 'DEXA'
  if (text.includes('X-RAY') || text.includes('XRAY') || text.includes('X RAY') || text.includes('VIEW') || text.includes('AP/LAT') || text.includes('DIGITAL')) return 'X-Ray'
  if (text.includes('ANGIO') || text.includes('FLUOROSCOPY') || text.includes('IVP') || text.includes('BARIUM') || text.includes('HSG')) return 'Contrast'
  return 'Other Imaging'
}

export function AiRadiologyPage() {
  const live = useLivePatient()
  const { summary, summaryLoading, error } = live
  const [modality, setModality] = useState('All')
  const [preview, setPreview] = useState<string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysis, setAnalysis] = useState('')
  const [reportKey, setReportKey] = useState('')
  const [reportHtml, setReportHtml] = useState<string | null>(null)
  const [reportLoading, setReportLoading] = useState(false)
  const [reportError, setReportError] = useState<string | null>(null)

  const banner = summary ? toBannerPatient(summary) : null

  const studies = useMemo(() => {
    const rows: AnyRecord[] = []
    for (const test of summary?.tests ?? []) {
      const name = String(test.test_name ?? '')
      if (!isImagingTest(name)) continue
      const cancelled = isCancelledTest(test.cancelled)
      rows.push({
        key: `${String(test.CaseNo)}-${String(test.RowTestId ?? name)}`,
        caseNo: String(test.CaseNo ?? ''),
        test: name || 'Imaging study',
        reported: test.ReportDate ? fmtLiveDate(test.ReportDate) : '—',
        status: cancelled ? 'Cancelled' : test.ReportDate ? 'Reported' : 'Pending',
        modality: modalityOf(name),
        caseId: test.CaseId != null ? String(test.CaseId) : (test.RowCaseId != null ? String(test.RowCaseId) : null),
        testId: test.RowTestId != null ? String(test.RowTestId) : null,
      })
    }
    return rows
  }, [summary])

  const modalities = useMemo(() => ['All', ...Array.from(new Set(studies.map((study) => String(study.modality))))], [studies])
  const filtered = modality === 'All' ? studies : studies.filter((study) => study.modality === modality)
  const reported = studies.filter((study) => study.status === 'Reported').length
  const pending = studies.filter((study) => study.status === 'Pending').length

  const openReport = (row: AnyRecord) => {
    const caseId = row.caseId != null ? String(row.caseId) : ''
    const testId = row.testId != null ? String(row.testId) : ''
    if (!caseId || !testId) return
    setReportKey(`${caseId}:${testId}`)
    setReportHtml(null)
    setReportError(null)
    setReportLoading(true)
    fetch(`/api/case-test-data?caseId=${encodeURIComponent(caseId)}&testId=${encodeURIComponent(testId)}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (!response.success) throw new Error(response.message || 'No report saved for this study yet')
        const html = String(response.data?.html_content ?? '').trim()
        if (!html) throw new Error('No report saved for this study yet')
        setReportHtml(html)
      })
      .catch((err) => setReportError(err instanceof Error ? err.message : 'Could not load report'))
      .finally(() => setReportLoading(false))
  }

  const analyze = () => {
    setAnalyzing(true)
    setAnalysis('')
    window.setTimeout(() => {
      setAnalyzing(false)
      setAnalysis(
        studies.length
          ? `AI impression for ${banner?.name ?? 'this patient'}: ${studies.length} imaging ${studies.length === 1 ? 'study' : 'studies'} on record (${reported} reported${pending ? `, ${pending} pending` : ''}). Open a study to read the pathologist report, then confirm findings with the treating doctor.`
          : 'No imaging studies are on record for this patient. Upload an image or select another patient.'
      )
    }, 600)
  }

  return (
    <div className="space-y-4">
      <AiHero icon={FileSearch} title="Radiology AI" subtitle="Live X-ray, CT, MRI, ultrasound and ECG orders across IPD, OPD and App records — with printable pathologist reports." tone="from-violet-950 via-indigo-950 to-slate-950" badges={['Report explanation', 'Live hospital data', 'Finding comparison']} />
      <LivePatientToolbar {...live} />
      {summaryLoading && !summary ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !summary ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {summary && banner ? (
        <>
          <AiPatientBanner patient={banner as never} />
          <AiStats
            items={[
              { label: 'Imaging Studies', value: studies.length, hint: 'X-ray / CT / MRI / USG / ECG', icon: FileSearch, tone: 'from-violet-500 to-indigo-600' },
              { label: 'Reported', value: reported, hint: 'Results available', icon: CheckCircle2, tone: 'from-emerald-500 to-teal-600' },
              { label: 'Pending', value: pending, hint: 'Awaiting results', icon: Clock, tone: 'from-amber-400 to-orange-500' },
              { label: 'Modalities', value: Math.max(0, modalities.length - 1), hint: 'Across orders', icon: Monitor, tone: 'from-cyan-500 to-sky-600' },
            ]}
          />
          {reportKey ? (
            <AiPanel
              title="Imaging Report"
              icon={FileText}
              subtitle={reportKey.replace(':', ' · Test ')}
              action={<button type="button" onClick={() => { setReportKey(''); setReportHtml(null); setReportError(null) }} className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10px] font-black text-slate-600 hover:bg-slate-200">Close</button>}
            >
              {reportLoading ? <p className="py-6 text-center text-xs font-semibold text-slate-400">Loading report…</p> : null}
              {reportError && !reportLoading ? <p className="py-6 text-center text-xs font-bold text-amber-600">{reportError}</p> : null}
              {reportHtml && !reportLoading ? (
                <div className="max-h-[480px] overflow-auto rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-800" dangerouslySetInnerHTML={{ __html: reportHtml }} />
              ) : null}
            </AiPanel>
          ) : null}
          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <label className="block">
              <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Modality</span>
              <select value={modality} onChange={(e) => setModality(e.target.value)} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold">
                {modalities.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5" /> Upload image
              <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                const file = e.target.files?.[0]
                if (!file) return
                const reader = new FileReader()
                reader.onload = () => setPreview(String(reader.result))
                reader.readAsDataURL(file)
              }} />
            </label>
            <button type="button" onClick={analyze} disabled={analyzing} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-4 text-xs font-black text-white shadow disabled:opacity-60">
              <Sparkles className={`h-3.5 w-3.5 ${analyzing ? 'animate-spin' : ''}`} /> {analyzing ? 'Analysing…' : 'Analyse'}
            </button>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <AiPanel title="Study preview" icon={Upload} tone="from-violet-500 to-indigo-600" tint="bg-violet-50/60">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {preview ? <img src={preview} alt="Uploaded study" className="max-h-72 w-full rounded-xl object-contain ring-1 ring-slate-200" /> : <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-center"><Upload className="h-8 w-8 text-slate-300" /><p className="mt-2 text-xs font-bold text-slate-500">Upload an X-ray, CT, MRI, ECG or echo image</p><p className="text-[10px] text-slate-400">Preview only · no image is uploaded</p></div>}
              {analysis ? <p className="mt-2 rounded-xl bg-violet-50 px-3 py-2 text-[10px] leading-relaxed text-violet-700 ring-1 ring-inset ring-violet-100">{analysis}</p> : null}
            </AiPanel>
            <div className="space-y-3 xl:col-span-2">
              {filtered.map((row) => (
                <div key={String(row.key)} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-xs font-black text-slate-900">{String(row.test)}</h3>
                      <p className="text-[10px] text-slate-400">{String(row.caseNo)} · {String(row.modality)}</p>
                    </div>
                    <AiPill value={String(row.status)} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold text-slate-500">Reported: {String(row.reported)}</span>
                    {row.caseId && row.testId ? (
                      <button type="button" onClick={() => openReport(row)} className="rounded-lg bg-violet-50 px-2.5 py-1 text-[10px] font-black text-violet-700 ring-1 ring-inset ring-violet-200 transition hover:bg-violet-100">
                        Open report
                      </button>
                    ) : (
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-400">No printable report</span>
                    )}
                  </div>
                </div>
              ))}
              {filtered.length === 0 ? <AiPanel title="Imaging studies" icon={FileSearch} tone="from-violet-500 to-indigo-600" tint="bg-violet-50/60"><p className="py-8 text-center text-xs text-slate-400">No imaging studies for this patient/modality.</p></AiPanel> : null}
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}

export function AiDatabaseQueryPage() {
  const queries = Object.keys(mockDatabaseQueryResults as Record<string, unknown>)
  const [selected, setSelected] = useState(queries[0] ?? '')
  const [custom, setCustom] = useState('')
  const [result, setResult] = useState<{ columns: string[]; rows: string[][] } | null>(null)
  const [busy, setBusy] = useState(false)

  const run = (query: string) => {
    setBusy(true)
    setResult(null)
    window.setTimeout(() => {
      const data = (mockDatabaseQueryResults as Record<string, { columns: string[]; rows: string[][] }>)[query]
      setResult(data ?? { columns: ['message'], rows: [['No mock result for this query. Try a predefined query.']] })
      setBusy(false)
    }, 600)
  }

  return (
    <div className="space-y-4">
      <AiHero icon={Database} title="Database Query AI" subtitle="Ask read-only operational questions and get structured results from the hospital database." tone="from-slate-900 via-cyan-950 to-slate-950" badges={['Read-only SQL', 'Predefined queries', 'Result tables']} />
      <div className="grid gap-4 xl:grid-cols-3">
        <AiPanel title="Predefined queries" icon={ClipboardList}>
          <div className="grid gap-2">
            {queries.map((query) => (
              <button key={query} type="button" onClick={() => { setSelected(query); run(query) }} className={`rounded-xl border px-3 py-2 text-left text-[10px] font-semibold transition ${selected === query ? 'border-cyan-300 bg-cyan-50 text-cyan-700' : 'border-slate-200 bg-slate-50/60 text-slate-600 hover:bg-cyan-50'}`}>
                {query}
              </button>
            ))}
          </div>
        </AiPanel>
        <div className="space-y-4 xl:col-span-2">
          <AiPanel title="Ask a question" icon={Sparkles} action={<span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-black text-emerald-700 ring-1 ring-emerald-200">Read-only</span>}>
            <textarea value={custom} onChange={(e) => setCustom(e.target.value)} rows={3} placeholder="e.g. Show pending admissions" className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs outline-none focus:border-cyan-400 focus:bg-white" />
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => run(custom || selected)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 px-4 py-2 text-xs font-black text-white shadow disabled:opacity-60"><Search className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /> {busy ? 'Running…' : 'Run query'}</button>
              <button type="button" onClick={() => { setCustom(''); setResult(null) }} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600">Clear</button>
            </div>
          </AiPanel>
          <AiPanel title="Result" icon={Database}>
            {result ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-[11px]">
                  <thead><tr className="border-b border-slate-200 bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">{result.columns.map((column) => <th key={column} className="px-3 py-2 font-black">{column}</th>)}</tr></thead>
                  <tbody>{result.rows.map((row, index) => <tr key={index} className="border-b border-slate-50 last:border-0">{row.map((cell, cellIndex) => <td key={cellIndex} className="px-3 py-2 text-slate-600">{cell}</td>)}</tr>)}</tbody>
                </table>
              </div>
            ) : <p className="py-8 text-center text-xs text-slate-400">Choose a predefined query or type a question, then run it.</p>}
          </AiPanel>
        </div>
      </div>
    </div>
  )
}

export function AiSqlValidatorPage() {
  const [sql, setSql] = useState('SELECT PatientName, Department FROM admissions LIMIT 20;')
  const checks = useMemo(() => {
    const text = sql.trim()
    const upper = text.toUpperCase()
    return [
      { label: 'Starts with SELECT', ok: upper.startsWith('SELECT'), detail: 'Only read-only SELECT statements are allowed.' },
      { label: 'Has LIMIT', ok: /\bLIMIT\s+\d+/i.test(text) || /\bTOP\s+\d+/i.test(text), detail: 'Add LIMIT to protect the database from large scans.' },
      { label: 'No destructive keywords', ok: !/\b(DROP|DELETE|UPDATE|INSERT|ALTER|TRUNCATE|GRANT|REVOKE)\b/i.test(text), detail: 'Destructive statements are blocked.' },
      { label: 'No wildcard SELECT *', ok: !/\bSELECT\s+\*/i.test(text), detail: 'Select explicit columns for performance and PHI safety.' },
      { label: 'Tenant filter present', ok: /hospital_id/i.test(text), detail: 'Add a hospital_id filter for tenant isolation.' },
    ]
  }, [sql])
  const passed = checks.filter((check) => check.ok).length

  return (
    <div className="space-y-4">
      <AiHero icon={ShieldCheck} title="SQL Validator" subtitle="Validate read-only SQL before running it in the AI console. Enforces safety, performance and tenant-isolation rules." tone="from-emerald-950 via-teal-950 to-slate-950" badges={['Read-only', 'Safety rules', 'Tenant isolation']} />
      <div className="grid gap-4 xl:grid-cols-3">
        <AiPanel title="SQL input" icon={Database} className="xl:col-span-2">
          <textarea value={sql} onChange={(e) => setSql(e.target.value)} rows={10} className="w-full rounded-xl border border-slate-300 bg-slate-900 p-3 font-mono text-xs text-emerald-300 outline-none focus:border-emerald-400" spellCheck={false} />
          <div className="mt-2 flex items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-black ${passed === checks.length ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'}`}>{passed}/{checks.length} checks passed</span>
            <button type="button" onClick={() => navigator.clipboard.writeText(sql)} className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[10px] font-bold text-slate-600">Copy SQL</button>
          </div>
        </AiPanel>
        <AiPanel title="Validation" icon={ShieldAlert}>
          <div className="space-y-2">
            {checks.map((check) => (
              <div key={check.label} className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2">
                {check.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" /> : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />}
                <div><p className="text-[10px] font-bold text-slate-700">{check.label}</p><p className="text-[9px] text-slate-400">{check.detail}</p></div>
              </div>
            ))}
          </div>
        </AiPanel>
      </div>
    </div>
  )
}

export function AiAuditLogPage() {
  const [userFilter, setUserFilter] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const allLogs = mockAuditLog as AnyRecord[]
  const uniqueUsers = Array.from(new Set(allLogs.map((log) => String(log.user))))

  const filtered = useMemo(
    () =>
      allLogs.filter((log) => {
        if (userFilter !== 'all' && log.user !== userFilter) return false
        if (dateFrom && String(log.time) < dateFrom) return false
        if (dateTo && String(log.time) > `${dateTo} 23:59`) return false
        return true
      }),
    [allLogs, userFilter, dateFrom, dateTo]
  )

  const totalTokens = filtered.reduce((sum, log) => sum + Number(log.tokens ?? 0), 0)
  const avgDuration =
    filtered.length > 0
      ? (filtered.reduce((sum, log) => sum + parseFloat(String(log.duration ?? '0')), 0) / filtered.length).toFixed(1)
      : '0.0'
  const uniqueUserCount = new Set(filtered.map((log) => log.user)).size

  return (
    <div className="space-y-4">
      <AiHero
        icon={ShieldCheck}
        title="AI Audit Log"
        subtitle="Monitor and review all AI interactions for compliance, traceability and governance."
        tone="from-slate-900 via-indigo-950 to-slate-950"
        badges={['Compliance', 'Immutable log', 'Token tracking']}
        actions={
          <Link href="/ai/dashboard" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20">
            <ArrowLeft className="h-3.5 w-3.5" /> AI Dashboard
          </Link>
        }
      />

      <div className="flex items-start gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/70 px-4 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <div>
          <p className="text-xs font-black text-slate-800">Security &amp; Compliance Notice</p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">
            All AI interactions are logged for compliance and audit purposes. Logs are retained for regulatory compliance and cannot be modified or deleted.
          </p>
        </div>
      </div>

      <AiStats
        items={[
          { label: 'Total Queries', value: filtered.length, hint: 'Matching filters', icon: Database, tone: 'from-indigo-500 to-violet-600' },
          { label: 'Unique Users', value: uniqueUserCount, hint: 'Distinct users', icon: Users, tone: 'from-emerald-500 to-teal-600' },
          { label: 'Avg Duration', value: `${avgDuration}s`, hint: 'Average response', icon: Clock, tone: 'from-amber-400 to-orange-500' },
          { label: 'Total Tokens', value: totalTokens.toLocaleString('en-IN'), hint: 'Tokens consumed', icon: Coins, tone: 'from-violet-500 to-purple-600' },
        ]}
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-slate-500"><UserRound className="h-3 w-3 text-indigo-500" /> Filter by User</span>
            <select value={userFilter} onChange={(e) => setUserFilter(e.target.value)} className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100">
              <option value="all">All Users</option>
              {uniqueUsers.map((user) => <option key={user} value={user}>{user}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-slate-500"><CalendarDays className="h-3 w-3 text-emerald-500" /> Date From</span>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100" />
          </label>
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-slate-500"><CalendarDays className="h-3 w-3 text-rose-500" /> Date To</span>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100" />
          </label>
          <div className="flex items-end">
            <button type="button" onClick={() => { setUserFilter('all'); setDateFrom(''); setDateTo('') }} className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-600 transition hover:bg-slate-100">
              <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900">
            <ListChecks className="h-4 w-4 text-violet-600" /> AI Interaction Log
          </h2>
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-black text-indigo-700 ring-1 ring-indigo-100">{filtered.length} records</span>
        </div>

        {filtered.length === 0 ? (
          <div className="px-4 py-14 text-center">
            <Search className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-bold text-slate-600">No audit log entries match the current filters.</p>
            <p className="text-[10px] text-slate-400">Reset the filters to see the complete interaction log.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                  {['#', 'User', 'Time', 'Patient', 'Question', 'Duration', 'Model', 'Tokens'].map((column) => (
                    <th key={column} className="whitespace-nowrap px-3 py-3 font-black">{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((log, index) => (
                  <tr key={String(log.id ?? index)} className="border-b border-slate-50 last:border-0 hover:bg-indigo-50/30">
                    <td className="px-3 py-2.5 font-bold text-slate-400">{index + 1}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-bold text-slate-800">{String(log.user)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">{String(log.time)}</td>
                    <td className="px-3 py-2.5 text-slate-600">{log.patient ? String(log.patient) : <span className="text-slate-300">N/A</span>}</td>
                    <td className="max-w-[240px] px-3 py-2.5 text-slate-600">{String(log.question)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-bold text-amber-600">{String(log.duration)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5"><span className="rounded bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700 ring-1 ring-violet-100">{String(log.model)}</span></td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-bold text-slate-700">{Number(log.tokens ?? 0).toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

const roleColors: Record<string, string> = {
  Doctor: '#4e73df',
  Nurse: '#1cc88a',
  Reception: '#f6c23e',
  Billing: '#e74a3b',
  Administrator: '#8956d6',
  Inventory: '#36b9cc',
}

const roleIcons: Record<string, typeof Stethoscope> = {
  Doctor: Stethoscope,
  Nurse: UserRound,
  Reception: Monitor,
  Billing: FileText,
  Administrator: UserCog,
  Inventory: Warehouse,
}

export function AiRoleAccessPage() {
  const roles = mockRoleAccess as AnyRecord[]
  const allModules = Array.from(
    new Set(roles.flatMap((role) => [...((role.access as string[]) ?? []), ...((role.restrictions as string[]) ?? [])]))
  )

  return (
    <div className="space-y-4">
      <AiHero
        icon={UserShield}
        title="AI Role Access Control"
        subtitle="Manage role-based access permissions for AI modules, clinical data, billing and inventory."
        tone="from-slate-900 via-indigo-950 to-slate-950"
        badges={['RBAC', 'Least privilege', 'Read-only by default']}
        actions={
          <Link href="/ai/dashboard" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20">
            <ArrowLeft className="h-3.5 w-3.5" /> AI Dashboard
          </Link>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {roles.map((role) => {
          const name = String(role.role)
          const color = roleColors[name] ?? '#4e73df'
          const Icon = roleIcons[name] ?? UserShield
          const access = (role.access as string[]) ?? []
          const restrictions = (role.restrictions as string[]) ?? []
          return (
            <div key={name} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md">
              <div className="p-4" style={{ background: `linear-gradient(135deg, ${color}20, ${color}08)`, borderBottom: `1px solid ${color}22` }}>
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: `${color}22`, color }}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-black" style={{ color }}>{name}</h3>
                    <p className="text-[10px] text-slate-500">{access.length} modules permitted</p>
                  </div>
                </div>
              </div>
              <div className="p-4">
                <p className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Permitted Modules
                </p>
                <div className="mt-2 space-y-1">
                  {access.map((module) => (
                    <div key={module} className="flex items-start gap-1.5 text-[11px] text-slate-600">
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                      <span>{module}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400">
                  <XCircle className="h-3.5 w-3.5 text-rose-500" /> Restrictions
                </p>
                <div className="mt-2 space-y-1">
                  {restrictions.map((restriction) => (
                    <div key={restriction} className="flex items-start gap-1.5 text-[11px] text-slate-500">
                      <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-rose-500" />
                      <span>{restriction}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900">
            <ListChecks className="h-4 w-4 text-violet-600" /> Role Comparison Matrix
          </h2>
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-black text-indigo-700 ring-1 ring-indigo-100">{allModules.length} modules</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">
                <th className="px-3 py-3 font-black">Module</th>
                {roles.map((role) => (
                  <th key={String(role.role)} className="whitespace-nowrap px-3 py-3 text-center font-black" style={{ color: roleColors[String(role.role)] ?? '#4e73df' }}>
                    {String(role.role)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {allModules.map((module) => (
                <tr key={module} className="border-b border-slate-50 last:border-0 hover:bg-indigo-50/20">
                  <td className="px-3 py-2.5 font-semibold text-slate-700">{module}</td>
                  {roles.map((role) => {
                    const access = (role.access as string[]) ?? []
                    const restrictions = (role.restrictions as string[]) ?? []
                    const hasAccess = access.includes(module)
                    const isRestricted = restrictions.some((restriction) =>
                      restriction.toLowerCase().includes(module.toLowerCase().split(' ')[0])
                    )
                    return (
                      <td key={`${String(role.role)}-${module}`} className="px-3 py-2.5 text-center">
                        {hasAccess ? (
                          <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-500" aria-label="Allowed" />
                        ) : isRestricted ? (
                          <XCircle className="mx-auto h-4 w-4 text-rose-500" aria-label="Restricted" />
                        ) : (
                          <Minus className="mx-auto h-4 w-4 text-slate-300" aria-label="Not specified" />
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
