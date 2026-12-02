'use client'

import { useState } from 'react'

/**
 * Blood Report Format editor — visual replica of the legacy BloodReport
 * Add/Edit screen (`templates/DiagnosisMaster/blood/BloodReportAdd.jsx`):
 * flat square inputs, bordered panel boxes with floating group labels,
 * counts grid, barcode + Lab Sl.No. + LIS right rail, Add/Exit footer.
 * Add creates (BloodId auto-generated from ReportDt), Update edits.
 */

export type BloodFormValue = Record<string, string>

const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function defaults(): BloodFormValue {
  return {
    ReportDt: todayStr(),
    ReportTime: '00:00',
    PathologistId1: '',
    PathologistId2: '',
    PathologistId3: '',
    Himoglobin1: '14.5',
    Himoglobin2: '0',
    Himoglobin3: '0.00',
    Erythrocytes: '0',
    ErythrocytesUnit: 'million/cumm.',
    Leucocytes: '0',
    LeucocytesUnit: '/cumm.',
    NucleatedRBC: '0',
    NucleatedRBCUnit: '',
    CorrectedWBCCount: '0',
    CorrectedWBCCountUnit: '',
    Neutrophils: '0',
    Lymphocytes: '0',
    Monocytes: '0',
    Eosinophils: '0',
    Basophils: '0',
    AbnCell1: '',
    AbnCell1Val: '0',
    AbnCell2: '',
    AbnCell2Val: '0',
    AbnCell3: '',
    AbnCell3Val: '0',
    AbnCell4: '',
    AbnCell4Val: '0',
    AbnCell5: '',
    AbnCell5Val: '0',
    AbnCell6: '',
    AbnCell6Val: '0',
    SemearStudy1: '',
    SemearStudy2: '',
    SemearStudy3: '',
    StHrsCount: '0',
    ndHrsCount: '0',
    MeanESR: '0',
    PCV: '0',
    PCVUnit: '%',
    MCV: '0',
    MCVUnit: '',
    MCH: '0',
    MCHUnit: '',
    MCHC: '0',
    MCHCUnit: 'gm/dl',
    RDW: '0',
    RDWUnit: '',
    PDW: '0',
    PDWUnit: '',
    PalletsCount: '0',
    PalateCountUnit: '',
    ReticulocyCount: '0',
    AdEosCount: '0',
    MaleriaParasite: '',
    BleedTimeMin: '0',
    BleedTimeSec: '0',
    CoagulMin: '0',
    CoagulSec: '0',
    Remarks: '',
    LabId: '',
    BloodGroup: '',
    RHType: '',
  }
}

function fromRow(row: Record<string, unknown> | null): BloodFormValue {
  const d = defaults()
  if (!row) return d
  const out = { ...d }
  for (const k of Object.keys(d)) {
    const v = row[k]
    if (v === null || v === undefined) continue
    out[k] = k === 'ReportDt' ? String(v).slice(0, 10) : String(v)
  }
  return out
}

/* Visual tokens — rounded, softer, attractive */
const lab = 'm-0 text-[12px] font-bold whitespace-nowrap text-slate-600'
const inp =
  'h-7 rounded-lg border border-slate-200 bg-white px-1.5 text-[13px] text-slate-700 shadow-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100'
const num = `${inp} w-[72px] text-right tabular-nums`
const unit = `${inp} w-[110px]`
const box =
  'rounded-xl border border-slate-200 bg-white p-2 shadow-sm'
const group =
  'relative mt-1.5 rounded-lg border border-slate-200 bg-slate-50/50 p-2 pt-2.5'
const ta =
  'w-full rounded-lg border border-slate-200 px-1.5 py-1 text-[13px] shadow-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100 disabled:bg-slate-100'
const tiny =
  'h-7 w-[50px] rounded-lg border border-slate-200 bg-white px-1 text-[13px] shadow-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100'

function Num({
  form,
  set,
  name,
  className,
}: {
  form: BloodFormValue
  set: (n: string, v: string) => void
  name: string
  className?: string
}) {
  return (
    <input
      type="number"
      step="any"
      value={form[name] ?? ''}
      onChange={(e) => set(name, e.target.value)}
      className={className ?? num}
    />
  )
}

export default function BloodReportForm({
  caseNo,
  patientName,
  initial,
  signatories,
  users,
  saving,
  statusText,
  onSave,
  onExit,
}: {
  caseNo: string
  patientName: string
  initial: Record<string, unknown> | null
  signatories: { id: number; name: string }[]
  users: { UserId: number; UserName: string }[]
  saving: boolean
  statusText?: string | null
  onSave: (payload: Record<string, unknown>) => void
  onExit?: () => void
}) {
  const [form, setForm] = useState<BloodFormValue>(() => fromRow(initial))
  const [defaultUnit, setDefaultUnit] = useState(true)
  const [nucRequired, setNucRequired] = useState(true)
  const [smearRequired, setSmearRequired] = useState(true)
  const [entryBy, setEntryBy] = useState('')
  const [lisRows, setLisRows] = useState<{ name: string; value: string }[]>(
    () => Array.from({ length: 8 }, () => ({ name: '', value: '' }))
  )

  const set = (n: string, v: string) => setForm((f) => ({ ...f, [n]: v }))
  const setLis = (i: number, k: 'name' | 'value', v: string) =>
    setLisRows((prev) => prev.map((r, j) => (j === i ? { ...r, [k]: v } : r)))

  const pathoSel = (n: string) => (
    <select value={form[n] ?? ''} onChange={(e) => set(n, e.target.value)} className={`${inp} h-6 w-full text-[13px]`}>
      <option value="">Select Pathologist</option>
      {signatories.map((s) => (
        <option key={s.id} value={String(s.id)}>
          {s.name}
        </option>
      ))}
    </select>
  )

  return (
    <div className="text-slate-800" style={{ fontSize: '0.9rem' }}>
      {/* header */}
      <div
        className="relative flex items-center justify-between gap-2 overflow-hidden rounded-t-2xl bg-gradient-to-r from-rose-900 via-rose-700 to-orange-700 px-3 py-2 text-white shadow-md"
      >
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.4)_1px,transparent_1px)] [background-size:24px_24px]" />
        </div>
        <h6 className="relative m-0 flex items-center gap-2 text-[15px] font-black tracking-wide">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-white/20 text-[13px]">🩸</span>
          Blood Report Format
        </h6>
        <span className="relative min-w-0">
          {initial?.BloodId ? (
            <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-black whitespace-nowrap text-rose-700 shadow">
              Editing blood report {String(initial.BloodId)}
            </span>
          ) : statusText ? (
            <span className="inline-block truncate text-[11px] font-bold whitespace-nowrap text-rose-100">
              {statusText}
            </span>
          ) : null}
          <span className="ml-2 inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSave({ ...form })}
              disabled={saving}
              className="rounded-xl bg-white px-4 py-1.5 text-[12px] font-black text-rose-700 shadow transition-all hover:bg-rose-50 active:scale-[0.97] disabled:opacity-50"
            >
              {saving ? 'Saving…' : initial ? 'Update' : 'Add'}
            </button>
            {onExit ? (
              <button
                type="button"
                onClick={onExit}
                className="rounded-xl border border-white/40 bg-white/10 px-4 py-1.5 text-[12px] font-black text-white backdrop-blur transition-all hover:bg-white/25 active:scale-[0.97]"
              >
                Exit
              </button>
            ) : null}
          </span>
        </span>
      </div>

      {/* case / patient / date row */}
      <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50/60 p-2 shadow-sm">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <div className="flex items-center gap-1.5">
            <span className={lab}>Case No.</span>
            <input value={caseNo} readOnly className={`${inp} w-[130px] bg-slate-100 font-bold`} />
          </div>
          <div className="flex items-center gap-1.5">
            <span className={lab}>Patient</span>
            <input value={patientName} disabled className={`${inp} w-[220px] disabled:bg-slate-100`} />
          </div>
          <div className="flex items-center gap-1.5">
            <span className={lab}>Report Dt</span>
            <input
              type="date"
              value={form.ReportDt}
              onChange={(e) => set('ReportDt', e.target.value)}
              className={`${inp} w-[120px]`}
            />
          </div>
          <div className="flex min-w-[200px] flex-[3] items-center gap-1">
            <span className={`${lab} w-20 shrink-0`}>Pathologist</span>
            <div className="flex flex-1 gap-0.5">
              {pathoSel('PathologistId1')}
              {pathoSel('PathologistId2')}
              {pathoSel('PathologistId3')}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className={lab}>Time</span>
            <input
              type="time"
              value={form.ReportTime}
              onChange={(e) => set('ReportTime', e.target.value)}
              className={`${inp} w-[100px]`}
            />
          </div>
        </div>
      </div>

      {/* 3-section layout: counts panel | indices panel | right rail */}
      <div className="mt-1.5 flex flex-wrap items-start gap-2">
        {/* PANEL 1 — counts, haemoglobin, smear, ESR */}
        <div className="min-w-[360px] flex-[2]">
          {/* haemoglobin */}
          <div className={box}>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className={lab}>Haemoglobin [</span>
              <Num form={form} set={set} name="Himoglobin1" />
              <span className={lab}>in 100% ]</span>
              <span className="font-bold text-red-600">[</span>
              <Num form={form} set={set} name="Himoglobin2" />
              <span className={lab}>gms per 100cm =</span>
              <Num form={form} set={set} name="Himoglobin3" />
              <span className="font-bold text-red-600">%]</span>
              <span className="flex-1" />
              <label className="flex cursor-pointer items-center gap-1 text-[13px] font-bold whitespace-nowrap text-slate-600">
                <input
                  type="checkbox"
                  checked={defaultUnit}
                  onChange={(e) => setDefaultUnit(e.target.checked)}
                />
                Default Unit
              </label>
            </div>
          </div>

          {/* counts */}
          <div className={`${box} mt-1.5 flex flex-col gap-1`}>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className={lab}>Erythrocytes(RBC)</span>
              <Num form={form} set={set} name="Erythrocytes" />
              <input value={form.ErythrocytesUnit} onChange={(e) => set('ErythrocytesUnit', e.target.value)} className={unit} />
              <span className={lab}>Leucocytes(WBC)</span>
              <Num form={form} set={set} name="Leucocytes" />
              <input value={form.LeucocytesUnit} onChange={(e) => set('LeucocytesUnit', e.target.value)} className={unit} />
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className={lab}>Nucleated RBC</span>
              <Num form={form} set={set} name="NucleatedRBC" />
              <input value={form.NucleatedRBCUnit} onChange={(e) => set('NucleatedRBCUnit', e.target.value)} className={unit} />
              <span className="w-5" />
              <label className="flex cursor-pointer items-center gap-1">
                <input
                  type="checkbox"
                  checked={nucRequired}
                  onChange={(e) => setNucRequired(e.target.checked)}
                />
                <span className={lab}>Required</span>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className={lab}>Corrected WBC Count</span>
              <Num form={form} set={set} name="CorrectedWBCCount" />
              <input value={form.CorrectedWBCCountUnit} onChange={(e) => set('CorrectedWBCCountUnit', e.target.value)} className={unit} />
            </div>
            {/* differentials */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-1.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {(['Neutrophils', 'Lymphocytes', 'Monocytes'] as const).map((n) => (
                  <span key={n} className="flex items-center gap-1">
                    <span className={lab}>{n}</span>
                    <Num form={form} set={set} name={n} className={`${num} !w-[60px]`} />
                    <span className={lab}>%</span>
                  </span>
                ))}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                {(['Eosinophils', 'Basophils'] as const).map((n) => (
                  <span key={n} className="flex items-center gap-1">
                    <span className={lab}>{n}</span>
                    <Num form={form} set={set} name={n} className={`${num} !w-[60px]`} />
                    <span className={lab}>%</span>
                  </span>
                ))}
              </div>
            </div>
            {/* abnormal cells */}
            <div className="relative rounded-lg border border-slate-200 bg-slate-50/50 p-2 pt-2.5">
              <span className="absolute -top-2 left-2 bg-white px-1 text-[11px] font-black tracking-wide text-slate-500 uppercase">
                Abnormal Cell
              </span>
              <div className="grid grid-cols-1 gap-1 md:grid-cols-2">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="flex items-center gap-1">
                    <input
                      value={form[`AbnCell${i}`] ?? ''}
                      onChange={(e) => set(`AbnCell${i}`, e.target.value)}
                      placeholder="Cell Type"
                      className={`${inp} w-full`}
                    />
                    <span className={lab}>=</span>
                    <Num form={form} set={set} name={`AbnCell${i}Val`} className={`${num} !w-[60px]`} />
                    <span className={lab}>%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* smear + ESR */}
          <div className="mt-1.5 flex flex-wrap items-stretch gap-1.5">
            <div className="relative min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-slate-50/50 p-2 pt-2.5">
              <span className="absolute -top-2 left-2 bg-white px-1 text-[11px] font-black tracking-wide text-slate-500 uppercase">
                Prepheral Smear Study
              </span>
              <div className="flex gap-1.5">
                <div className="flex flex-1 flex-col gap-1">
                  {([1, 2, 3] as const).map((i) => (
                    <textarea
                      key={i}
                      rows={1}
                      disabled={!smearRequired}
                      value={form[`SemearStudy${i}`] ?? ''}
                      onChange={(e) => set(`SemearStudy${i}`, e.target.value)}
                      onInput={(e) => {
                        e.currentTarget.style.height = 'auto'
                        e.currentTarget.style.height = `${Math.min(e.currentTarget.scrollHeight, 60)}px`
                      }}
                      className="h-7 min-h-7 w-full resize-none overflow-hidden rounded-lg border border-slate-200 px-1.5 py-1 text-[13px] shadow-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100 disabled:bg-slate-100"
                    />
                  ))}
                </div>
                <div className="flex w-6 items-center justify-center">
                  <label className="flex cursor-pointer items-center gap-0.5 text-[10px] text-teal-700 [writing-mode:vertical-rl]">
                    <input
                      type="checkbox"
                      checked={smearRequired}
                      onChange={(e) => setSmearRequired(e.target.checked)}
                    />
                    Required
                  </label>
                </div>
              </div>
            </div>
            <div className="min-w-[210px] flex-1">
              <span className="text-[13px] font-bold text-sky-700">Sedimentation Rate</span>
              <div className="mt-1 flex flex-col gap-1 border-l border-white pl-1.5">
                {(
                  [
                    ['StHrsCount', '1st hour reading', 'mm'],
                    ['ndHrsCount', '2nd hour reading', 'mm'],
                    ['MeanESR', 'Mean E.S.R', 'mm/hour'],
                  ] as const
                ).map(([n, label, u]) => (
                  <div key={n} className="flex items-center gap-1.5">
                    <span className={`${lab} w-[100px]`}>{label}</span>
                    {n === 'MeanESR' ? (
                      <input
                        value={form.MeanESR}
                        onChange={(e) => set('MeanESR', e.target.value)}
                        className={`${num} !w-[60px]`}
                      />
                    ) : (
                      <Num form={form} set={set} name={n} className={`${num} !w-[60px]`} />
                    )}
                    <span className={lab}>{u}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* PANEL 2 — indices, platelets, bleeding, remarks */}
        <div className="min-w-[300px] flex-1">
          {/* indices */}
          <div className={box}>
            <div className="flex flex-col gap-1">
              {(
                [
                  ['PCV', 'PCVUnit'],
                  ['MCV', 'MCVUnit'],
                  ['MCH', 'MCHUnit'],
                  ['MCHC', 'MCHCUnit'],
                  ['RDW', 'RDWUnit'],
                  ['PDW', 'PDWUnit'],
                ] as const
              ).map(([n, u]) => (
                <div key={n} className="flex items-center gap-2">
                  <span className={`${lab} w-20`}>{n === 'RDW' ? 'RDW(CV)' : n === 'PDW' ? 'PDW(CV)' : n === 'MCHC' ? 'M.C.H.C' : n === 'MCV' ? 'M.C.V' : n === 'MCH' ? 'M.C.H' : n === 'PCV' ? 'P.C.V' : n}</span>
                  <Num form={form} set={set} name={n} className={`${num} !w-20`} />
                  <input
                    value={form[u] ?? ''}
                    onChange={(e) => set(u, e.target.value)}
                    className="h-7 w-[50px] rounded-lg border border-slate-200 bg-white px-1 text-[13px] shadow-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* platelet group */}
          <div className={`${box} mt-1.5 flex flex-col gap-1`}>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className={`${lab} w-[110px]`}>Platelet count</span>
              <Num form={form} set={set} name="PalletsCount" className={`${num} bg-[#e0e0e0]`} />
              <input value={form.PalateCountUnit} onChange={(e) => set('PalateCountUnit', e.target.value)} className="h-7 w-[50px] rounded-lg border border-slate-200 bg-white px-1 text-[13px] shadow-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100" />
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className={`${lab} w-[110px]`}>Reticulocyte count</span>
              <Num form={form} set={set} name="ReticulocyCount" />
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className={`${lab} w-[110px]`}>Ab. Eosinophils Co</span>
              <Num form={form} set={set} name="AdEosCount" />
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className={`${lab} w-[110px]`}>Malaria Parasite</span>
              <input value={form.MaleriaParasite} onChange={(e) => set('MaleriaParasite', e.target.value)} className={`${inp} min-w-[140px] flex-1`} />
            </div>
          </div>

          {/* bleeding / clotting + entry */}
          <div className={`${box} mt-1.5 flex flex-col gap-1`}>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className={`${lab} w-20`}>Bleeding Time</span>
              <Num form={form} set={set} name="BleedTimeMin" className={`${num} !w-[60px]`} />
              <span className={lab}>min</span>
              <Num form={form} set={set} name="BleedTimeSec" className={`${num} !w-[60px]`} />
              <span className={lab}>sec</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className={`${lab} w-20`}>Colleting Time</span>
              <Num form={form} set={set} name="CoagulMin" className={`${num} !w-[60px]`} />
              <span className={lab}>min</span>
              <Num form={form} set={set} name="CoagulSec" className={`${num} !w-[60px]`} />
              <span className={lab}>sec</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className={`${lab} w-20`}>Entry By</span>
              <select value={entryBy} onChange={(e) => setEntryBy(e.target.value)} className={`${inp} min-w-[180px] flex-1 text-[13px]`}>
                <option value="">---</option>
                {users.map((u) => (
                  <option key={u.UserId} value={String(u.UserId)}>
                    {u.UserName}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {/* remarks */}
          <div className="relative mt-1.5 rounded-lg border border-slate-200 bg-slate-50/50 p-2 pt-2.5">
            <span className="absolute -top-2 left-2 bg-white px-1 text-[11px] font-black tracking-wide text-slate-500 uppercase">
              Remarks
            </span>
            <textarea
              value={form.Remarks}
              onChange={(e) => set('Remarks', e.target.value)}
              rows={2}
              placeholder="---"
              className="w-full rounded-none border border-slate-300 px-1 py-0.5 text-[13px] outline-none focus:border-sky-500"
            />
          </div>
        </div>

        {/* right rail */}
        <div className="w-full shrink-0 xl:w-[250px]">
          <p className="text-center text-[11px] font-black">Case No.</p>
          <div className="mt-0.5 overflow-x-auto border border-slate-200 bg-white p-1">
            <CaseBarcodeMini value={caseNo} />
          </div>
          <p className="mt-1.5 text-[11px] font-bold text-slate-600">Lab Sl.No.</p>
          <textarea
            value={form.LabId}
            onChange={(e) => set('LabId', e.target.value)}
            rows={2}
            className="mt-0.5 w-full rounded-lg border border-slate-200 px-1.5 py-1 text-[13px] shadow-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
          />
          <p className="mt-1.5 rounded-lg bg-gradient-to-r from-rose-700 to-orange-600 px-2 py-1 text-center text-[10px] font-black tracking-wider text-white uppercase shadow">
            LIS Machine Generated Value
          </p>
          <table className="mt-0.5 w-full border-collapse">
            <thead>
              <tr className="text-left text-[13px] font-bold whitespace-nowrap text-slate-600">
                <th className="w-1/2 py-0.5">Test Name</th>
                <th className="py-0.5">LIS Value</th>
              </tr>
            </thead>
            <tbody>
              {lisRows.map((r, i) => (
                <tr key={i}>
                  <td className="py-px pr-0.5">
                    <input
                      value={r.name}
                      onChange={(e) => setLis(i, 'name', e.target.value)}
                      className="h-7 w-full rounded-lg border border-slate-200 bg-white px-1 text-[13px] shadow-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
                    />
                  </td>
                  <td className="py-px">
                    <input
                      value={r.value}
                      onChange={(e) => setLis(i, 'value', e.target.value)}
                      className="h-7 w-full rounded-lg border border-slate-200 bg-white px-1 text-[13px] shadow-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function CaseBarcodeMini({ value }: { value: string }) {
  const src = value || 'N/A'
  const { bars, total } = encodeCode128(src)
  return (
    <svg width="100%" height="54" viewBox={`0 0 ${total} 54`} preserveAspectRatio="xMidYMid meet" className="block">
      <rect x="0" y="0" width={total} height="54" fill="#ffffff" />
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y="2" width={b.w} height={38} fill="#000000" />
      ))}
      <text x="50%" y="52" textAnchor="middle" fontSize="11" fill="#000" fontFamily="monospace">
        {src}
      </text>
    </svg>
  )
}

/** Code128-B pattern table (value -> 6 widths; 106 = stop, 7 widths). */
const CODE128_PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232',
] as const

/** Draws a real, scannable Code128 (set B) barcode for the given text. */
function encodeCode128(text: string): { bars: { x: number; w: number }[]; total: number } {
  const data = text.split('').map((ch) => {
    const code = ch.charCodeAt(0)
    if (code >= 32 && code <= 127) return code - 32 // Code B value
    return 63 // '?'
  })
  let checksum = 104 // Start B
  data.forEach((v, i) => {
    checksum += v * (i + 1)
  })
  checksum %= 103
  const symbols = [104, ...data, checksum, 106]

  const runs: number[] = []
  for (const s of symbols) {
    const pat = s === 106 ? '2331112' : CODE128_PATTERNS[s]
    for (const d of String(pat)) runs.push(Number(d))
  }

  // Quiet zone + bars/spaces; each run is a module count on the same colour.
  const bars: { x: number; w: number }[] = []
  let x = 8 // quiet zone
  let isBar = true
  for (const m of runs) {
    const w = m
    if (isBar) bars.push({ x, w })
    x += w
    isBar = !isBar
  }
  x += 8 // trailing quiet zone
  return { bars, total: x }
}
