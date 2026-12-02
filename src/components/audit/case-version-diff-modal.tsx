'use client'

/**
 * "Full Lifecycle Version Control & Field Variance Audit" modal.
 *
 * Port of `FRONTEND/src/components/audit/CaseVersionDiffModal.jsx`: the same
 * lifecycle chain, baseline/target comparison, financial-variance banner,
 * field diff table, single-snapshot view, raw JSON inspector and printable
 * audit report - restyled with Tailwind so it matches the Next app.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  FileJson,
  History,
  Loader2,
  Printer,
  ShieldCheck,
  User,
  X,
} from 'lucide-react'
import { computeDeepAllFieldsDiff, formatINR } from '@/lib/audit-diff'

export type AuditLogInput = {
  id: number | string
  userId?: number | null
  patientId?: string | null
  patientName?: string | null
  username?: string | null
  action?: string | null
  page?: string | null
  details?: string | null
  reason?: string | null
  createdAt?: string | null
  ipAddress?: string | null
  fieldChanges?: unknown
}

type LifecycleLog = AuditLogInput & {
  username?: string | null
  action?: string | null
  page?: string | null
  details?: string | null
  reason?: string | null
  createdAt?: string | null
  ipAddress?: string | null
}

type Version = {
  versionIndex: number
  versionLabel: string
  actionType: 'CREATION' | 'UPDATE' | 'DELETION' | 'UNLOCK'
  logItem: LifecycleLog
  snapshot: Record<string, unknown> | null
  username: string
  createdAt: string | null
  reason: string
  details: string
  ipAddress: string
}

const EMPTY_LOGS: LifecycleLog[] = []

function formatDateIST(value: string | null | undefined): string {
  if (!value) return '-'
  try {
    return (
      new Date(value).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }) + ' IST'
    )
  } catch {
    return String(value)
  }
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Snapshot carried by a log item: a diff object's `after`, or the payload itself. */
function extractSnapshot(item: LifecycleLog | null | undefined): Record<string, unknown> | null {
  if (!item) return null
  let fc = item.fieldChanges
  if (typeof fc === 'string') {
    try {
      fc = JSON.parse(fc)
    } catch {
      fc = null
    }
  }
  if (!fc || typeof fc !== 'object') return null
  const obj = fc as Record<string, unknown>
  if (obj.after && typeof obj.after === 'object') return obj.after as Record<string, unknown>
  if (obj.afterSnapshot && typeof obj.afterSnapshot === 'object') {
    return obj.afterSnapshot as Record<string, unknown>
  }
  return obj
}

function parseObject(value: unknown): Record<string, unknown> {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
    } catch {
      return {}
    }
  }
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

export default function CaseVersionDiffModal({
  log,
  allLogs = EMPTY_LOGS,
  onClose,
}: {
  log: AuditLogInput | null
  allLogs?: LifecycleLog[]
  onClose: () => void
}) {
  const [showRawJson, setShowRawJson] = useState(false)
  const [lifecycleLogs, setLifecycleLogs] = useState<LifecycleLog[]>([])
  const [fetchingLifecycle, setFetchingLifecycle] = useState(false)
  const [baselineIndex, setBaselineIndex] = useState(0)
  const [targetIndex, setTargetIndex] = useState(0)
  const [printing, setPrinting] = useState(false)
  const attemptedFetchRef = useRef(new Set<string>())

  const identifiers = useMemo(() => {
    const fc = parseObject(log?.fieldChanges)
    const details = log?.details ?? ''
    const patientName =
      (fc.PatientName as string | undefined) ||
      details.match(/for\s+([^(]+)/i)?.[1]?.trim() ||
      details.match(/Patient:\s*([^)]+)/i)?.[1]?.trim() ||
      log?.patientName ||
      ''
    const regId =
      (fc.RegistrationId as string | undefined) ||
      details.match(/Reg:\s*([^,)]+)/i)?.[1]?.trim() ||
      details.match(/#([^ (]+)/i)?.[1]?.trim() ||
      log?.patientId ||
      ''
    return { patientName, regId, page: log?.page ?? '' }
  }, [log])

  useEffect(() => {
    if (!log) return
    const { patientName, regId, page } = identifiers
    const fetchKey = `${regId || 'no_reg'}_${patientName || 'no_name'}_${page}`

    // 1. In-memory chain first (instant when the parent already holds the rows).
    const inMemory: LifecycleLog[] = []
    for (const item of allLogs) {
      const fc = parseObject(item.fieldChanges)
      const lName =
        (fc.PatientName as string | undefined) ||
        item.details?.match(/for\s+([^(]+)/i)?.[1]?.trim() ||
        item.patientId ||
        ''
      const lReg =
        (fc.RegistrationId as string | undefined) ||
        item.details?.match(/Reg:\s*([^,)]+)/i)?.[1]?.trim() ||
        item.details?.match(/#([^ (]+)/i)?.[1]?.trim() ||
        item.patientId ||
        ''
      const nameMatch = Boolean(patientName) && lName.toLowerCase() === patientName.toLowerCase()
      const regMatch = Boolean(regId) && lReg === regId
      const idMatch = String(item.id) === String(log.id)
      if (nameMatch || regMatch || idMatch) inMemory.push(item)
    }
    if (inMemory.length > 1) {
      const sorted = [...inMemory].sort(
        (a, b) => new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime()
      )
      const unique = Array.from(new Map(sorted.map((m) => [String(m.id), m])).values())
      // In-memory chain assembly is a one-off synchronous fast path.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLifecycleLogs(unique)
      setBaselineIndex(0)
      setTargetIndex(unique.length - 1)
      return
    }

    // 2. Otherwise ask the audit chain endpoint once per record.
    if (attemptedFetchRef.current.has(fetchKey)) return
    attemptedFetchRef.current.add(fetchKey)

    let mounted = true
    setFetchingLifecycle(true)
    const params = new URLSearchParams()
    if (patientName) params.set('patientName', patientName)
    if (regId) params.set('regId', regId)
    if (log.patientId) params.set('patientId', String(log.patientId))
    if (page) params.set('page', page)

    fetch(`/api/activity-log/record-lifecycle?${params.toString()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((res) => {
        if (!mounted) return
        if (res?.success && Array.isArray(res.lifecycle) && res.lifecycle.length > 0) {
          const chain = res.lifecycle as LifecycleLog[]
          setLifecycleLogs(chain)
          setBaselineIndex(0)
          setTargetIndex(chain.length > 1 ? chain.length - 1 : 0)
        } else {
          setLifecycleLogs([log as LifecycleLog])
          setBaselineIndex(0)
          setTargetIndex(0)
        }
      })
      .catch(() => {
        if (!mounted) return
        setLifecycleLogs([log as LifecycleLog])
        setBaselineIndex(0)
        setTargetIndex(0)
      })
      .finally(() => {
        if (mounted) setFetchingLifecycle(false)
      })

    return () => {
      mounted = false
    }
  }, [identifiers, log, allLogs])

  const versions: Version[] = useMemo(() => {
    if (!lifecycleLogs.length) {
      if (!log) return []
      return [
        {
          versionIndex: 0,
          versionLabel: 'v1.0 (Initial Creation)',
          actionType: 'CREATION',
          logItem: log as LifecycleLog,
          snapshot: extractSnapshot(log as LifecycleLog),
          username: log.username || 'Staff',
          createdAt: log.createdAt ?? null,
          reason: log.reason || '',
          details: log.details || '',
          ipAddress: log.ipAddress || '',
        },
      ]
    }

    return lifecycleLogs.map((item, idx) => {
      const act = (item.action || '').toLowerCase()
      let versionLabel = `v${idx + 1}.0`
      let actionType: Version['actionType'] = 'UPDATE'

      if (idx === 0 || act.includes('create')) {
        versionLabel = 'v1.0 (Creation)'
        actionType = 'CREATION'
      } else if (act.includes('delete')) {
        versionLabel = `v${idx + 1}.0 (Deletion)`
        actionType = 'DELETION'
      } else if (act.includes('unlock')) {
        versionLabel = `v${idx + 1}.0 (Unlock)`
        actionType = 'UNLOCK'
      } else {
        versionLabel = `v${idx + 1}.0 (Revision ${idx})`
        actionType = 'UPDATE'
      }

      return {
        versionIndex: idx,
        versionLabel,
        actionType,
        logItem: item,
        snapshot: extractSnapshot(item),
        username: item.username || 'Staff',
        createdAt: item.createdAt ?? null,
        reason: item.reason || '',
        details: item.details || '',
        ipAddress: item.ipAddress || '',
      }
    })
  }, [lifecycleLogs, log])

  const baselineVersion = versions[baselineIndex] || versions[0]
  const targetVersion = versions[targetIndex] || versions[versions.length - 1]

  const diffResult = useMemo(() => {
    if (!baselineVersion || !targetVersion) {
      return {
        changedFields: [],
        totalChangedCount: 0,
        summaryText: '',
        isVarianceAlert: false,
        before: null as Record<string, unknown> | null,
        after: null as Record<string, unknown> | null,
      }
    }

    if (baselineIndex === targetIndex) {
      return {
        changedFields: [],
        totalChangedCount: 0,
        summaryText: `Viewing single snapshot of ${baselineVersion.versionLabel} as recorded by ${baselineVersion.username} on ${formatDateIST(baselineVersion.createdAt)}.`,
        isVarianceAlert: false,
        before: baselineVersion.snapshot,
        after: targetVersion.snapshot,
      }
    }

    const targetFc = parseObject(targetVersion.logItem.fieldChanges)
    if (
      targetFc.before &&
      targetFc.after &&
      typeof targetFc.before === 'object' &&
      typeof targetFc.after === 'object' &&
      baselineIndex === targetIndex - 1
    ) {
      const computed = computeDeepAllFieldsDiff(targetFc.before, targetFc.after)
      return {
        changedFields: computed.changedFields,
        totalChangedCount: computed.totalChangedCount,
        summaryText:
          (targetFc.summary as string | undefined) ||
          (targetFc.summaryText as string | undefined) ||
          computed.summaryText,
        isVarianceAlert: computed.isVarianceAlert || Boolean(targetFc.isTheftRisk),
        before: targetFc.before as Record<string, unknown>,
        after: targetFc.after as Record<string, unknown>,
      }
    }

    const oldObj = baselineVersion.snapshot || {}
    const newObj = targetVersion.snapshot || {}
    const computed = computeDeepAllFieldsDiff(oldObj, newObj)
    return {
      changedFields: computed.changedFields,
      totalChangedCount: computed.totalChangedCount,
      summaryText: computed.summaryText,
      isVarianceAlert: computed.isVarianceAlert,
      before: oldObj,
      after: newObj,
    }
  }, [baselineVersion, targetVersion, baselineIndex, targetIndex])

  const { changedFields, totalChangedCount, summaryText, isVarianceAlert, before, after } = diffResult

  const feeVariance = useMemo(() => {
    if (!before || !after) return null
    const oldFee = Number(
      (before.TotAmount ?? before.Rate ?? before.GrossAmt ?? before.Amount ?? 0) as number
    )
    const newFee = Number(
      (after.TotAmount ?? after.Rate ?? after.GrossAmt ?? after.Amount ?? 0) as number
    )
    const diff = newFee - oldFee
    return { oldFee, newFee, diff, isReduction: diff < 0, isIncrease: diff > 0 }
  }, [before, after])

  const singleSnapshotFields = useMemo(() => {
    if (baselineIndex !== targetIndex || !baselineVersion) return []
    const source = baselineVersion.snapshot || {}
    const items: { label: string; val: string }[] = []
    const addIf = (label: string, val: unknown, prefix = '') => {
      if (val !== undefined && val !== null && val !== '') items.push({ label, val: `${prefix}${String(val)}` })
    }

    addIf('Registration ID', source.RegistrationId || identifiers.regId)
    addIf('Patient Name', source.PatientName || identifiers.patientName)
    addIf(
      'Consulting Doctor',
      source.DoctorName || (source.DoctorId ? `Doctor #${String(source.DoctorId)}` : 'None')
    )
    addIf(
      'Speciality / Department',
      source.SpecialityName ||
        (source.SpecialityId ? `Speciality #${String(source.SpecialityId)}` : 'General')
    )
    addIf(
      'Visit Type',
      source.VisitTypeName || (source.VisitTypeId ? `Type #${String(source.VisitTypeId)}` : 'General')
    )
    addIf('Registration Charge', source.RegCh, '₹')
    addIf('Doctor Consultation Fee', source.Rate, '₹')
    addIf('Total Gross Amount', source.TotAmount || source.GrossAmt || source.Amount, '₹')
    addIf('Received / Paid Amount', source.RecAmt || source.FinalRecAmt || source.Advance, '₹')
    addIf(
      'Payment Mode',
      source.PaymentType ||
        (Array.isArray(source.paymentMethods) &&
          (source.paymentMethods[0] as Record<string, unknown> | undefined)?.type)
    )
    addIf('Staff In-Charge', baselineVersion.username)
    addIf('Action Timestamp', formatDateIST(baselineVersion.createdAt))
    return items
  }, [baselineVersion, baselineIndex, targetIndex, identifiers])

  const handlePrintLifecycleReport = async () => {
    if (!baselineVersion || !targetVersion) return
    setPrinting(true)
    try {
      // Letterhead: same source as the Activity Log report.
      let hospital = {
        name: 'LORDS HEALTH CARE',
        address: '',
        contact: '',
      }
      let logo = '/assets/lords.png'
      try {
        const res = await fetch('/api/hospital-settings', { cache: 'no-store' }).then((r) => r.json())
        if (res?.success && res.data) {
          hospital = {
            name: res.data.hospitalName || hospital.name,
            address: String(res.data.address || '').replace(/\s*\n\s*/g, ', '),
            contact: [res.data.phone, res.data.email, res.data.website].filter(Boolean).join('  |  '),
          }
        }
        const { loadLogoDataUrl } = await import('@/components/opd-report/print-header')
        logo = (await loadLogoDataUrl()) || logo
      } catch {
        // Defaults are fine.
      }

      const win = window.open('', '_blank', 'width=1000,height=900')
      if (!win) {
        alert('Please allow pop-ups to print the verification report.')
        return
      }

      const lifecycleRowsHtml = versions
        .map(
          (v, i) => `
        <tr style="background:${i % 2 === 0 ? '#ffffff' : '#f8fafc'}">
          <td style="padding:8px 10px;border:1px solid #cbd5e1;font-weight:700;color:#1e293b">${escapeHtml(v.versionLabel)}</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;color:#475569">${escapeHtml(formatDateIST(v.createdAt))}</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;font-weight:700;color:#0f172a">${escapeHtml(v.username.toUpperCase())}</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;color:#1e293b">${escapeHtml(v.actionType)}</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;font-size:11px;color:#64748b">${escapeHtml(v.reason ? `"${v.reason}"` : v.details || '-')}</td>
        </tr>`
        )
        .join('')

      const changedRowsHtml =
        changedFields.length > 0
          ? changedFields
              .map(
                (f, i) => `
        <tr style="background:${f.isReduction ? '#fff1f2' : i % 2 === 0 ? '#ffffff' : '#f8fafc'}">
          <td style="padding:8px 10px;border:1px solid #cbd5e1;font-family:monospace;font-weight:700;color:#1e293b">${escapeHtml(f.field)}</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;color:#64748b">${escapeHtml(f.oldVal)}</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;font-weight:700;color:#0f172a">${escapeHtml(f.newVal)}</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;font-weight:bold;${f.isReduction ? 'color:#e11d48' : f.isIncrease ? 'color:#059669' : 'color:#4338ca'}">${escapeHtml(f.diff || (f.oldVal !== f.newVal ? 'Updated' : '-'))}</td>
        </tr>`
              )
              .join('')
          : `<tr><td colspan="4" style="text-align:center;padding:15px;color:#64748b">No field variances detected between selected versions.</td></tr>`

      win.document.write(`<!doctype html><html><head><meta charset="utf-8" />
        <title>Record Lifecycle Audit Report - ${escapeHtml(identifiers.patientName || identifiers.regId)}</title>
        <style>
          body { font-family: "Segoe UI", Arial, sans-serif; margin: 26px; color: #0f172a; line-height: 1.4; font-size: 11px; }
          .head { display:flex; align-items:center; gap:14px; border-bottom:3px solid #1e1b4b; padding-bottom:10px; margin-bottom:14px; }
          .logo { height:52px; width:52px; object-fit:contain; }
          .hosp { flex:1; min-width:0; }
          .hosp-title { font-size:19px; font-weight:800; color:#1e1b4b; }
          .hosp-sub { font-size:9px; color:#64748b; margin-top:2px; }
          .doc-title { font-size:11px; font-weight:700; color:#4338ca; text-transform:uppercase; margin-top:2px; }
          .badge { background:#1e1b4b; color:#fff; padding:4px 9px; font-size:8.5px; font-weight:700; border-radius:4px; text-transform:uppercase; }
          .meta-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; padding:10px 12px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; margin-bottom:14px; }
          .meta-label { font-size:8.5px; font-weight:700; color:#64748b; text-transform:uppercase; }
          .meta-val { font-size:11px; font-weight:700; color:#0f172a; }
          .section-title { font-size:11.5px; font-weight:800; color:#1e1b4b; margin:14px 0 6px; text-transform:uppercase; border-left:3px solid #4338ca; padding-left:6px; }
          table { width:100%; border-collapse:collapse; margin-bottom:14px; }
          th { background:#1e293b; color:#fff; padding:8px 10px; font-size:9.5px; text-transform:uppercase; text-align:left; }
          .summary-box { background:#f1f5f9; border-left:4px solid #4338ca; padding:10px 14px; border-radius:4px; margin-bottom:14px; }
          .summary-title { font-size:9.5px; font-weight:700; color:#312e81; text-transform:uppercase; }
          .sign-grid { display:flex; justify-content:space-between; margin-top:36px; padding-top:14px; border-top:1px solid #cbd5e1; }
          .sign-box { text-align:center; width:210px; }
          .sign-line { border-top:1px solid #334155; margin-top:32px; padding-top:4px; font-size:9.5px; font-weight:700; color:#334155; }
          @media print { .no-print { display:none !important; } }
        </style></head><body>
        <div class="no-print" style="text-align:right;margin-bottom:10px">
          <button onclick="window.print()" style="background:#1e1b4b;color:#fff;border:none;padding:6px 16px;font-weight:700;border-radius:4px;cursor:pointer">Print / Save PDF</button>
        </div>
        <div class="head">
          <img class="logo" src="${escapeHtml(logo)}" alt="" />
          <div class="hosp">
            <div class="hosp-title">${escapeHtml(hospital.name)}</div>
            ${hospital.address ? `<div class="hosp-sub">${escapeHtml(hospital.address)}</div>` : ''}
            ${hospital.contact ? `<div class="hosp-sub">${escapeHtml(hospital.contact)}</div>` : ''}
            <div class="doc-title">Record Lifecycle Revision &amp; Audit Verification Report</div>
            <div class="hosp-sub">Fingerprint Ref: #${escapeHtml(identifiers.regId || log?.id || '')} &nbsp;|&nbsp; Generated: ${escapeHtml(formatDateIST(new Date().toISOString()))}</div>
          </div>
          <span class="badge">Official Audit Document</span>
        </div>

        <div class="meta-grid">
          <div><div class="meta-label">Patient Name</div><div class="meta-val">${escapeHtml(identifiers.patientName || 'N/A')}</div></div>
          <div><div class="meta-label">Registration / Case Ref</div><div class="meta-val">${escapeHtml(identifiers.regId || 'N/A')}</div></div>
          <div><div class="meta-label">Total Lifecycle Events</div><div class="meta-val">${versions.length} event(s)</div></div>
          <div><div class="meta-label">Net Financial Impact</div><div class="meta-val" style="${feeVariance?.isReduction ? 'color:#e11d48' : ''}">${feeVariance ? (feeVariance.diff === 0 ? '₹0 (No Variance)' : `${feeVariance.diff > 0 ? '+' : ''}${formatINR(feeVariance.diff)}`) : '-'}</div></div>
        </div>

        <div class="section-title">1. Complete chronological record lifecycle (who created, who updated, when)</div>
        <table><thead><tr>
          <th style="width:18%">Lifecycle Stage</th><th style="width:22%">Timestamp (IST)</th>
          <th style="width:20%">Staff In-Charge</th><th style="width:15%">Event Type</th>
          <th style="width:25%">Justification / Details</th>
        </tr></thead><tbody>${lifecycleRowsHtml}</tbody></table>

        <div class="section-title">2. Exact field comparison: ${escapeHtml(baselineVersion.versionLabel)} vs ${escapeHtml(targetVersion.versionLabel)} (${changedFields.length} field(s) changed)</div>
        ${summaryText ? `<div class="summary-box"><div class="summary-title">Summary:</div><div style="font-size:11px;margin-top:3px;color:#0f172a">${escapeHtml(summaryText)}</div></div>` : ''}
        <table><thead><tr>
          <th style="width:28%">Field</th>
          <th style="width:24%">Old Value (${escapeHtml(baselineVersion.username)})</th>
          <th style="width:24%">New Value (${escapeHtml(targetVersion.username)})</th>
          <th style="width:24%">Variance / Change</th>
        </tr></thead><tbody>${changedRowsHtml}</tbody></table>

        <div class="sign-grid">
          <div class="sign-box"><div class="sign-line">Staff / Cashier Signature</div></div>
          <div class="sign-box"><div class="sign-line">Internal Audit Reviewer</div></div>
          <div class="sign-box"><div class="sign-line">CEO / Management Review</div></div>
        </div>
        </body></html>`)
      win.document.close()
    } finally {
      setPrinting(false)
    }
  }

  if (!log) return null

  const refId = identifiers.regId || log.patientId || log.id

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl bg-slate-50 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative overflow-hidden bg-gradient-to-r from-[#0b0f19] via-[#1e1b4b] to-[#312e81] px-5 py-4 text-white">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-indigo-500/30 blur-3xl" />
            <div className="absolute -left-8 bottom-[-4rem] h-40 w-40 rounded-full bg-cyan-400/20 blur-3xl" />
          </div>
          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-black tracking-wider uppercase ${
                    isVarianceAlert
                      ? 'bg-rose-500 text-white'
                      : versions.length > 1
                        ? 'bg-indigo-500 text-white'
                        : 'bg-emerald-500 text-white'
                  }`}
                >
                  {isVarianceAlert
                    ? 'Financial variance alert'
                    : versions.length > 1
                      ? 'Full record lifecycle audit'
                      : 'Original record (v1.0)'}
                </span>
                <span className="rounded-full bg-white/15 px-2.5 py-1 font-mono text-[10px] font-bold text-white">
                  Ref #{String(refId)}
                </span>
                {identifiers.patientName && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-cyan-400/20 px-2.5 py-1 text-[10.5px] font-bold text-cyan-100">
                    <User className="h-3 w-3" /> {identifiers.patientName}
                  </span>
                )}
              </div>
              <h2 className="mt-2 text-lg font-black tracking-tight">
                Full Lifecycle Version Control &amp; Field Variance Audit
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrintLifecycleReport}
                disabled={printing}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[11px] font-black text-slate-900 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md disabled:translate-y-0 disabled:opacity-60"
              >
                {printing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5 text-indigo-600" />}
                Print report
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="rounded-xl p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-5">
          {/* Lifecycle chain */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-indigo-700 uppercase">
                  <History className="h-3.5 w-3.5" /> Complete record lifecycle chain ({versions.length} version
                  {versions.length === 1 ? '' : 's'})
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Click a version stage to inspect or compare changes.
                </p>
              </div>
              {fetchingLifecycle && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-bold text-slate-500">
                  <Loader2 className="h-3 w-3 animate-spin" /> Loading lifecycle chain…
                </span>
              )}
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {versions.map((ver, idx) => {
                const isBaseline = idx === baselineIndex
                const isTarget = idx === targetIndex
                const isCreation = ver.actionType === 'CREATION'
                const isDeletion = ver.actionType === 'DELETION'
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      if (idx === 0) {
                        setBaselineIndex(0)
                        setTargetIndex(versions.length > 1 ? 1 : 0)
                      } else {
                        setBaselineIndex(0)
                        setTargetIndex(idx)
                      }
                    }}
                    className={`rounded-xl border-2 p-2.5 text-left transition ${
                      isTarget
                        ? 'border-indigo-400 bg-indigo-50 shadow-sm'
                        : isBaseline
                          ? 'border-amber-300 bg-amber-50 shadow-sm'
                          : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[9.5px] font-black text-white ${
                          isCreation ? 'bg-emerald-600' : isDeletion ? 'bg-rose-600' : 'bg-indigo-600'
                        }`}
                      >
                        {ver.versionLabel}
                      </span>
                      {(isBaseline || isTarget) && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[8.5px] font-black ${
                            isBaseline ? 'bg-amber-200 text-amber-900' : 'bg-indigo-600 text-white'
                          }`}
                        >
                          {isBaseline && isTarget ? 'Active' : isBaseline ? 'Old' : 'New'}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 flex items-center gap-1 truncate text-[11.5px] font-bold text-slate-800">
                      <User className="h-3 w-3 shrink-0 text-slate-400" />
                      {ver.username.toUpperCase()}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-500">
                      <Clock3 className="h-3 w-3 shrink-0" />
                      {formatDateIST(ver.createdAt).split(',')[0]}
                    </p>
                    {ver.reason && (
                      <p className="mt-1 truncate text-[10px] italic text-slate-500" title={ver.reason}>
                        &ldquo;{ver.reason}&rdquo;
                      </p>
                    )}
                  </button>
                )
              })}
            </div>

            {versions.length > 1 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-700">Comparing:</span>
                  <select
                    value={baselineIndex}
                    onChange={(e) => setBaselineIndex(Number(e.target.value))}
                    className="max-w-[240px] cursor-pointer rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 outline-none"
                  >
                    {versions.map((v, i) => (
                      <option key={i} value={i}>
                        Old: {v.versionLabel} ({v.username})
                      </option>
                    ))}
                  </select>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={targetIndex}
                    onChange={(e) => setTargetIndex(Number(e.target.value))}
                    className="max-w-[240px] cursor-pointer rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 outline-none"
                  >
                    {versions.map((v, i) => (
                      <option key={i} value={i}>
                        New: {v.versionLabel} ({v.username})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setBaselineIndex(0)
                      setTargetIndex(versions.length - 1)
                    }}
                    title="Compare original creation with the latest state"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10.5px] font-bold text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700"
                  >
                    Creation vs latest
                  </button>
                  {versions.length > 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (targetIndex > 0) setBaselineIndex(targetIndex - 1)
                      }}
                      title="Compare with the immediate previous step"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10.5px] font-bold text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700"
                    >
                      Step-by-step
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Financial variance */}
          {feeVariance && feeVariance.isReduction && (
            <div className="mt-3 rounded-2xl border border-rose-200 border-l-4 border-l-rose-500 bg-rose-50 p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[13px] font-black text-rose-700">
                  <AlertTriangle className="h-4 w-4" /> Financial variance: total fee reduced by ₹
                  {Math.abs(feeVariance.diff).toLocaleString('en-IN')}
                </p>
                <span className="rounded-lg bg-rose-600 px-2.5 py-1 font-mono text-[11px] font-bold text-white">
                  ₹{feeVariance.oldFee} → ₹{feeVariance.newFee} (▼ -₹
                  {Math.abs(feeVariance.diff).toLocaleString('en-IN')})
                </span>
              </div>
              <p className="mt-1 text-[11.5px] text-slate-700">
                Modified by <strong>{targetVersion.username.toUpperCase()}</strong> on{' '}
                {formatDateIST(targetVersion.createdAt)}. The original fee was entered by{' '}
                <strong>{baselineVersion.username.toUpperCase()}</strong>.
              </p>
            </div>
          )}

          {/* Exact difference callout */}
          <div
            className={`mt-3 rounded-2xl border border-slate-200 border-l-4 bg-white p-4 shadow-sm ${
              totalChangedCount > 0 ? 'border-l-indigo-500' : 'border-l-emerald-500'
            }`}
          >
            <p className="flex items-start gap-2 text-[13px] font-bold text-slate-900">
              {totalChangedCount > 0 ? (
                <>
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                  <span>
                    Exact difference between{' '}
                    <strong>{baselineVersion?.versionLabel} ({baselineVersion?.username})</strong> and{' '}
                    <strong>{targetVersion?.versionLabel} ({targetVersion?.username})</strong> — only{' '}
                    <span className="font-black text-indigo-700">
                      {totalChangedCount} field{totalChangedCount === 1 ? '' : 's'} changed
                    </span>
                    :
                  </span>
                </>
              ) : (
                <>
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    {baselineIndex === targetIndex
                      ? `Viewing single snapshot: ${baselineVersion?.versionLabel}`
                      : `No differences detected between ${baselineVersion?.versionLabel} and ${targetVersion?.versionLabel}`}
                  </span>
                </>
              )}
            </p>
          </div>

          {/* Diff table / single snapshot */}
          {totalChangedCount > 0 ? (
            <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900 text-[10px] font-black tracking-wider text-white uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Field</th>
                      <th className="px-4 py-2.5">Old value ({baselineVersion.username})</th>
                      <th className="px-4 py-2.5">New value ({targetVersion.username})</th>
                      <th className="px-4 py-2.5">Variance / change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {changedFields.map((f, idx) => (
                      <tr
                        key={idx}
                        className={`border-b border-slate-100 last:border-0 ${
                          f.isReduction ? 'bg-rose-50/60' : 'odd:bg-slate-50/40'
                        }`}
                      >
                        <td className="px-4 py-2.5 font-mono font-bold text-slate-800">{f.field}</td>
                        <td className="px-4 py-2.5">
                          <span className="inline-block rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10.5px] break-all text-slate-600">
                            {f.oldVal}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="inline-block rounded-md border border-indigo-200 bg-white px-1.5 py-0.5 font-mono text-[10.5px] font-bold break-all text-indigo-700">
                            {f.newVal}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          {f.diff ? (
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 font-mono text-[10.5px] font-bold text-white ${
                                f.isReduction ? 'bg-rose-600' : f.isIncrease ? 'bg-emerald-600' : 'bg-indigo-600'
                              }`}
                            >
                              {f.isReduction ? '▼ ' : f.isIncrease ? '▲ ' : ''}
                              {f.diff}
                            </span>
                          ) : (
                            <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              {f.oldVal === 'null' || f.oldVal === '""' || f.oldVal === 'undefined'
                                ? 'SET'
                                : f.newVal === 'null' || f.newVal === '""' || f.newVal === 'undefined'
                                  ? 'CLEARED'
                                  : 'UPDATED'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-emerald-900 text-[10px] font-black tracking-wider text-white uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Record attribute</th>
                      <th className="px-4 py-2.5">Snapshot value</th>
                      <th className="px-4 py-2.5">System integrity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {singleSnapshotFields.length > 0 ? (
                      singleSnapshotFields.map((p, idx) => (
                        <tr key={idx} className="border-b border-slate-100 odd:bg-slate-50/40 last:border-0">
                          <td className="px-4 py-2.5 font-mono text-[11.5px] font-bold text-slate-800">{p.label}</td>
                          <td className="px-4 py-2.5 text-[12px] font-semibold text-slate-700">{p.val}</td>
                          <td className="px-4 py-2.5">
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" /> Authentic
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={3} className="px-4 py-10 text-center text-slate-500">
                          <ShieldCheck className="mx-auto mb-2 h-8 w-8 text-emerald-500/60" />
                          Authentic record state verified. No variances detected between the selected versions.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Summary */}
          {summaryText && (
            <div className="mt-3 rounded-2xl border border-slate-200 border-l-4 border-l-indigo-400 bg-white p-4 shadow-sm">
              <span className="inline-flex rounded-md bg-indigo-100 px-2 py-0.5 text-[10.5px] font-black text-indigo-800">
                Summary
              </span>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-800">{summaryText}</p>
            </div>
          )}

          {/* Reason */}
          {targetVersion?.reason && (
            <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
              <p className="text-[10px] font-black tracking-wider text-amber-900 uppercase">
                Staff stated justification / reason ({targetVersion.username}):
              </p>
              <p className="mt-1 text-[12.5px] italic text-slate-800">&ldquo;{targetVersion.reason}&rdquo;</p>
            </div>
          )}

          {/* Raw JSON */}
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setShowRawJson((v) => !v)}
              className="inline-flex items-center gap-1 text-[11.5px] font-bold text-slate-500 transition hover:text-slate-800"
            >
              {showRawJson ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {showRawJson
                ? 'Hide raw technical JSON payloads'
                : 'Inspect raw system JSON payloads (old vs new)'}
            </button>
            {showRawJson && (
              <div className="mt-2 grid gap-2 md:grid-cols-2">
                {[
                  { title: `Old state (${baselineVersion?.versionLabel} - ${baselineVersion?.username})`, data: before },
                  { title: `New state (${targetVersion?.versionLabel} - ${targetVersion?.username})`, data: after },
                ].map((panel) => (
                  <div key={panel.title} className="rounded-xl bg-slate-950 p-2.5">
                    <p className="mb-1 flex items-center gap-1 text-[10px] font-bold text-slate-400">
                      <FileJson className="h-3 w-3" /> {panel.title}
                    </p>
                    <pre className="max-h-[180px] overflow-auto font-mono text-[10.5px] leading-relaxed text-emerald-300">
                      {JSON.stringify(panel.data ?? null, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3">
          <span className="text-[11px] text-slate-500">
            Record identity: <code className="font-mono font-bold text-slate-700">Ref #{String(refId)}</code>
            <span className="mx-1.5 text-slate-300">•</span>
            Events: <strong className="text-slate-800">{versions.length}</strong>
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handlePrintLifecycleReport}
              disabled={printing}
              className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2 text-[11px] font-black text-white shadow-md shadow-indigo-500/25 transition hover:bg-indigo-700 disabled:opacity-60"
            >
              <Printer className="h-3.5 w-3.5" /> Print lifecycle report
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[11px] font-black text-slate-700 transition hover:bg-slate-50"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
