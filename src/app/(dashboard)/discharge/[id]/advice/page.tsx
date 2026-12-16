'use client'

/**
 * `/discharge/[id]/advice` - the discharge summary editor
 * (legacy `DischargeNewAdvice.jsx`).
 *
 * Two lists live here, in two different tables:
 *
 *  - the medicine lines in `discertdtl`
 *  - the clinical entries in `diadtl` / `chiefdtl` / `pasthistorydtl` /
 *    `invstdtl`, keyed on the discharge registration id
 *
 * Legacy saved the second group with `POST /emr/bulk`, which appends, and this
 * screen only ever called POST - so pressing save twice doubled the diagnosis
 * list on a signed certificate. Both PUT endpoints here replace the whole set
 * and renumber from 1.
 *
 * The two PUTs are separate requests, so a failure part-way through would save
 * one list and not the other. The response says which list failed and the
 * unsaved half stays in the form rather than being discarded.
 */

import { use, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ClipboardCheck,
  Eye,
  FlaskConical,
  History,
  Loader2,
  PencilLine,
  Pill,
  Plus,
  Printer,
  Save,
  Stethoscope,
  Trash2,
  Utensils,
} from 'lucide-react'
import {
  DischargeHero,
  DischargeSteps,
  DischargeTypeBadge,
  NumberedTextArea,
  SectionCard,
  filterLabel,
  fmtDate,
  inputCls,
} from '../../_components'
import { useCertificate, type Certificate, type EmrBlock, type MedLine } from '../../_cert'

const EMR_FIELDS: { key: keyof EmrBlock; label: string; hint: string; tone: 'amber' | 'rose' | 'violet' | 'sky'; rows: number }[] = [
  { key: 'diagnosis', label: 'Diagnosis', hint: 'Column diagonisis in diadtl', tone: 'amber', rows: 4 },
  { key: 'complaints', label: 'Chief complaints', hint: 'Column chief in chiefdtl', tone: 'rose', rows: 4 },
  { key: 'pastHistory', label: 'Past history', hint: 'Column pasthistory in pasthistorydtl', tone: 'violet', rows: 3 },
  { key: 'investigations', label: 'Treatment done', hint: 'Column Invest in invstdtl', tone: 'sky', rows: 3 },
]

/** Free text in, one numbered line per entry out. */
const toNumbered = (items: string[]): string =>
  items
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t, i) => `${i + 1}. ${t}`)
    .join('\n')

const fromNumbered = (text: string): string[] =>
  text
    .split('\n')
    .map((l) => l.trim().replace(/^\d+\.\s*/, '').trim())
    .filter(Boolean)

const blankLine = (): MedLine => ({ Medicine: '', Type: '', dose: '', unit: '', days: '' })

/** The four free-text certificate blocks legacy also edited on this screen (G/C/F/E). */
const BLOCK_FIELDS: { key: 'significantFindings' | 'investigationResults' | 'conditionAtDischarge' | 'followUp'; label: string; hint: string; tone: 'amber' | 'rose' | 'violet' | 'sky' | 'emerald'; rows: number }[] = [
  { key: 'significantFindings', label: 'Significant findings', hint: 'Column G · vitals / clinical findings', tone: 'amber', rows: 4 },
  { key: 'investigationResults', label: 'Investigation results', hint: 'Column C', tone: 'sky', rows: 2 },
  { key: 'conditionAtDischarge', label: 'Condition at discharge', hint: 'Column F', tone: 'emerald', rows: 2 },
  { key: 'followUp', label: 'Follow up and instructions', hint: 'Column E', tone: 'violet', rows: 2 },
]

const seedLines = (cert: Certificate): MedLine[] => {
  const meds = (cert.medicines ?? []).map((m) => ({
    Medicine: m.Medicine ?? '',
    Type: m.Type ?? '',
    dose: m.dose ?? '',
    unit: m.unit ?? '',
    days: m.days ?? '',
  }))
  return meds.length > 0 ? meds : [blankLine()]
}

const seedEmr = (cert: Certificate): Record<keyof EmrBlock, string> => ({
  diagnosis: toNumbered(cert.emr?.diagnosis ?? []),
  complaints: toNumbered(cert.emr?.complaints ?? []),
  pastHistory: toNumbered(cert.emr?.pastHistory ?? []),
  investigations: toNumbered(cert.emr?.investigations ?? []),
})

type BlockState = {
  significantFindings: string
  investigationResults: string
  conditionAtDischarge: string
  followUp: string
}

const seedBlocks = (cert: Certificate): BlockState => ({
  significantFindings: cert.significantFindings ?? '',
  investigationResults: cert.investigationResults ?? '',
  conditionAtDischarge: cert.conditionAtDischarge ?? '',
  followUp: cert.followUp ?? '',
})

const snapshotOf = (lines: MedLine[], emr: Record<keyof EmrBlock, string>, blocks: BlockState): string =>
  JSON.stringify({ lines, emr, blocks })

export default function DischargeAdvicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const disCerId = decodeURIComponent(id)
  const { cert, error, loading } = useCertificate(disCerId)

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
      </div>
    )
  }

  if (error || !cert) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="max-w-sm rounded-3xl bg-rose-50 px-5 py-4 text-center ring-1 ring-rose-200">
          <AlertTriangle className="mx-auto h-5 w-5 text-rose-500" />
          <p className="mt-2 text-xs font-black text-rose-700">{error ?? 'Certificate not found'}</p>
        </div>
      </div>
    )
  }

  // Mounted only once the certificate exists, so it can seed its state on the
  // first render instead of re-seeding from an effect on every reload.
  return <AdviceEditor cert={cert} disCerId={disCerId} />
}

export function AdviceEditor({ cert, disCerId, embedded }: { cert: Certificate; disCerId: string; embedded?: boolean }) {
  const router = useRouter()

  const [lines, setLines] = useState<MedLine[]>(() => seedLines(cert))
  const [emr, setEmr] = useState<Record<keyof EmrBlock, string>>(() => seedEmr(cert))
  const [blocks, setBlocks] = useState<BlockState>(() => seedBlocks(cert))
  // Snapshot of the last saved state — anything different means unsaved edits.
  const [savedSnapshot, setSavedSnapshot] = useState(() => snapshotOf(seedLines(cert), seedEmr(cert), seedBlocks(cert)))
  // Legacy opened an existing summary read-only and a fresh one for editing.
  const [editMode, setEditMode] = useState(() => {
    const hasMed = seedLines(cert).some((l) => (l.Medicine ?? '').trim() || (l.Type ?? '').trim())
    const hasEmr = Object.values(seedEmr(cert)).some((t) => fromNumbered(t).length > 0)
    const hasBlocks = Object.values(seedBlocks(cert)).some((t) => t.trim())
    return !(hasMed || hasEmr || hasBlocks)
  })
  const ro = !editMode
  const [saving, setSaving] = useState(false)
  const [error2, setError2] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  const dirty = useMemo(
    () => snapshotOf(lines, emr, blocks) !== savedSnapshot,
    [lines, emr, blocks, savedSnapshot]
  )

  const totalMedicines = useMemo(() => lines.filter((l) => (l.Medicine ?? '').trim() || (l.Type ?? '').trim()).length, [lines])
  const totalEmr = useMemo(() => Object.values(emr).reduce((n, t) => n + fromNumbered(t).length, 0), [emr])
  const blankTrailing = useMemo(() => {
    const last = lines[lines.length - 1]
    if (!last) return false
    return !(last.Medicine ?? '').trim() && !(last.Type ?? '').trim()
  }, [lines])

  const setLine = (i: number, patch: Partial<MedLine>) => {
    setSaved(null)
    setLines((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)))
  }

  /** Merge linked lines into a textarea, skipping what is already written. */
  const mergeInto = (key: keyof EmrBlock, items: string[]) => {
    const cur = fromNumbered(emr[key])
    const have = new Set(cur.map((s) => s.toLowerCase()))
    const add = items.map((s) => s.trim()).filter((s) => s && !have.has(s.toLowerCase()))
    if (add.length === 0) return
    setSaved(null)
    setEmr((e) => ({ ...e, [key]: toNumbered([...cur, ...add]) }))
  }

  const emrIcon = (key: keyof EmrBlock) =>
    key === 'diagnosis' ? (
      <Stethoscope className="h-3.5 w-3.5" />
    ) : key === 'complaints' ? (
      <AlertTriangle className="h-3.5 w-3.5" />
    ) : key === 'pastHistory' ? (
      <History className="h-3.5 w-3.5" />
    ) : (
      <FlaskConical className="h-3.5 w-3.5" />
    )

  /* Two-column card order mirrors the legacy advice screen. */
  const renderEmrCard = (key: keyof EmrBlock) => {
    const f = EMR_FIELDS.find((x) => x.key === key)!
    return (
      <SectionCard key={f.key} tone={f.tone} title={f.label} icon={emrIcon(f.key)} note={f.hint}>
        <NumberedTextArea
          value={emr[f.key]}
          readOnly={ro}
          onChange={(v) => {
            setSaved(null)
            setEmr((e) => ({ ...e, [f.key]: v }))
          }}
          rows={f.rows}
          placeholder={'1. One entry per line\n2. Press Enter for the next number'}
        />
        <p className="mt-1.5 text-[10px] font-semibold text-slate-400">
          {fromNumbered(emr[f.key]).length} entr
          {fromNumbered(emr[f.key]).length === 1 ? 'y' : 'ies'}
        </p>
      </SectionCard>
    )
  }

  const renderBlockCard = (key: (typeof BLOCK_FIELDS)[number]['key']) => {
    const f = BLOCK_FIELDS.find((x) => x.key === key)!
    return (
      <SectionCard key={f.key} tone={f.tone} title={f.label} note={f.hint}>
        <NumberedTextArea
          value={blocks[f.key]}
          readOnly={ro}
          numbered={false}
          onChange={(v) => {
            setSaved(null)
            setBlocks((b) => ({ ...b, [f.key]: v }))
          }}
          rows={f.rows}
          placeholder="Type here…"
        />
      </SectionCard>
    )
  }

  const save = async () => {
    setError2(null)
    setSaved(null)
    setSaving(true)
    const records = lines.filter((l) => (l.Medicine ?? '').trim() || (l.Type ?? '').trim())
    const payload: Record<string, string[]> = {}
    for (const f of EMR_FIELDS) payload[f.key] = fromNumbered(emr[f.key])

    // Medicines first, then the clinical entries. A failure in the second
    // leaves the first saved, which the message has to say out loud.
    try {
      const medRes = await fetch(`/api/discertdtl/${encodeURIComponent(disCerId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records }),
      })
      const medJ = await medRes.json().catch(() => ({}))
      if (!medRes.ok || !medJ.success) {
        setError2(`Medicines were not saved: ${medJ.message ?? 'server error'}`)
        return
      }

      const emrRes = await fetch(`/api/discert/${encodeURIComponent(disCerId)}/emr`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const emrJ = await emrRes.json().catch(() => ({}))
      if (!emrRes.ok || !emrJ.success) {
        setError2(
          `Medicines were saved, but the clinical entries were not: ${emrJ.message ?? 'server error'}. Your text is still on screen - press Save again.`
        )
        return
      }

      // Certificate blocks (G/C/F/E) — the advice screen edits these too, like legacy.
      const blockRes = await fetch(`/api/discert/${encodeURIComponent(disCerId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          significantFindings: blocks.significantFindings,
          investigationResults: blocks.investigationResults,
          conditionAtDischarge: blocks.conditionAtDischarge,
          followUp: blocks.followUp,
        }),
      })
      const blockJ = await blockRes.json().catch(() => ({}))
      if (!blockRes.ok || !blockJ.success) {
        setError2(
          `Medicines and clinical entries were saved, but the certificate blocks were not: ${blockJ.message ?? 'server error'}. Your text is still on screen - press Save again.`
        )
        return
      }

      setSaved(`${records.length} medicine line${records.length === 1 ? '' : 's'} and ${totalEmr} clinical entries saved`)
      setSavedSnapshot(snapshotOf(lines, emr, blocks))
      router.refresh()
    } catch {
      setError2('Network error. Nothing after the last successful save was changed.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex min-h-full flex-col gap-4 p-4 lg:p-6">
      {embedded ? null : <DischargeSteps disCerId={disCerId} active="advice" />}
      <DischargeHero
        eyebrow="Write the summary"
        title="Discharge Advice"
        icon={<ClipboardCheck className="h-5 w-5" />}
        subtitle={
          <span className="font-mono">
            {cert.DisCerNo ?? disCerId} · {cert.PatientName ?? 'Unknown patient'}
          </span>
        }
      >
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setEditMode((v) => !v)}
            title={editMode ? 'Switch to read-only view' : 'Switch to editing'}
            className={`inline-flex h-9 items-center gap-1.5 rounded-2xl px-3.5 text-[11px] font-black transition-all ${
              editMode
                ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-500/30 hover:brightness-110'
                : 'border border-white/20 bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            {editMode ? <Eye className="h-3.5 w-3.5" /> : <PencilLine className="h-3.5 w-3.5" />}
            {editMode ? 'View' : 'Edit'}
          </button>
          {editMode ? (
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 text-[11px] font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.97] disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save
            </button>
          ) : null}
          {embedded ? null : (
            <>
              <button
                type="button"
                onClick={() => router.push(`/discharge/${encodeURIComponent(disCerId)}`)}
                className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-3.5 text-[11px] font-black text-white transition-all hover:bg-white/20"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Summary
              </button>
              <button
                type="button"
                onClick={() => router.push(`/discharge/${encodeURIComponent(disCerId)}/print`)}
                className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-3.5 text-[11px] font-black text-white transition-all hover:bg-white/20"
              >
                <Printer className="h-3.5 w-3.5" /> Print
              </button>
              <button
                type="button"
                onClick={() =>
                  router.push(
                    `/PatientDietChart?admitionId=${encodeURIComponent(String(cert.AdmitionId ?? ''))}&disCerId=${encodeURIComponent(disCerId)}`
                  )
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-emerald-300/40 bg-emerald-500/20 px-3.5 text-[11px] font-black text-white transition-all hover:bg-emerald-500/35"
              >
                <Utensils className="h-3.5 w-3.5" /> Diet Chart
              </button>
            </>
          )}
        </div>
      </DischargeHero>

      {/* Edit / view mode bar, as on the legacy screen */}
      <div
        className={`flex shrink-0 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-[10px] font-black uppercase tracking-[0.14em] ring-1 ${
          editMode ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
        }`}
      >
        {editMode ? <PencilLine className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        {editMode ? 'Edit mode — press Enter for a new numbered line' : 'View mode — read only'}
      </div>

      {error2 ? (
        <div className="rise-in flex items-start gap-2 rounded-2xl bg-rose-50 px-4 py-2.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
          {error2}
        </div>
      ) : null}
      {saved ? (
        <div className="rise-in flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-2.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
          <Check className="h-3.5 w-3.5" /> {saved}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-4">
          {/* Medicines */}
          <section className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]">
            <div className="flex items-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2.5 text-white">
              <Pill className="h-4 w-4" />
              <h2 className="text-[11px] font-black uppercase tracking-[0.1em]">Medicines on discharge</h2>
              <span className="ml-auto text-[10px] font-bold text-white/80">{totalMedicines} line{totalMedicines === 1 ? '' : 's'}</span>
            </div>
            <div className="p-4">
              <div className="hidden grid-cols-[28px_minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.7fr)_36px] gap-2 px-1 pb-1.5 md:grid">
                {['#', 'Medicine', 'Type', 'Dose', 'Unit', 'Days', ''].map((h) => (
                  <span key={h} className="text-[9px] font-black uppercase tracking-wider text-slate-400">
                    {h}
                  </span>
                ))}
              </div>
              <div className="flex flex-col gap-2">
                {lines.map((l, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-1 items-center gap-2 rounded-2xl bg-slate-50/70 p-2 md:grid-cols-[28px_minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.7fr)_36px]"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white text-[10px] font-black text-slate-500 ring-1 ring-slate-200">
                      {i + 1}
                    </span>
                    <input
                      className={inputCls}
                      value={l.Medicine ?? ''}
                      disabled={ro}
                      onChange={(e) => setLine(i, { Medicine: e.target.value })}
                      placeholder="Medicine name"
                    />
                    <input
                      className={inputCls}
                      value={l.Type ?? ''}
                      disabled={ro}
                      onChange={(e) => setLine(i, { Type: e.target.value })}
                      placeholder="Tablet, syrup…"
                    />
                    <input
                      className={inputCls}
                      value={l.dose ?? ''}
                      disabled={ro}
                      onChange={(e) => setLine(i, { dose: e.target.value })}
                      placeholder="1 BD"
                    />
                    <input
                      className={inputCls}
                      value={l.unit ?? ''}
                      disabled={ro}
                      onChange={(e) => setLine(i, { unit: e.target.value })}
                      placeholder="1 tab"
                    />
                    <input
                      className={inputCls}
                      value={l.days ?? ''}
                      disabled={ro}
                      onChange={(e) => setLine(i, { days: e.target.value })}
                      placeholder="5"
                      inputMode="numeric"
                    />
                    {!ro ? (
                      <button
                        type="button"
                        onClick={() => setLines((rows) => rows.filter((_, idx) => idx !== i))}
                        className="justify-self-end rounded-lg p-1.5 text-rose-500 transition-all hover:bg-rose-50"
                        title="Remove this line"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}
              </div>
              {!ro ? (
                <button
                  type="button"
                  onClick={() => setLines((rows) => [...rows, blankLine()])}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-2xl border border-dashed border-amber-300 bg-amber-50 px-3.5 py-2 text-[11px] font-black text-amber-700 transition-all hover:bg-amber-100"
                >
                  <Plus className="h-3.5 w-3.5" /> Add a medicine
                </button>
              ) : null}
              {blankTrailing ? (
                <p className="mt-1.5 text-[10px] font-semibold text-slate-400">
                  Empty lines are dropped on save, so the numbering stays continuous.
                </p>
              ) : null}
            </div>
          </section>

          {/* Clinical entries + certificate blocks, legacy two-column order */}
          <div className="grid items-start gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              {renderEmrCard('diagnosis')}
              {renderEmrCard('pastHistory')}
              {renderBlockCard('significantFindings')}
              {renderBlockCard('investigationResults')}
              {renderEmrCard('investigations')}
            </div>
            <div className="flex flex-col gap-4">
              {renderEmrCard('complaints')}
              {renderBlockCard('conditionAtDischarge')}
              {renderBlockCard('followUp')}
            </div>
          </div>

          {/* Anything else on file for this admission / case */}
          <LinkedRecords cert={cert} onCopy={mergeInto} readOnly={ro} />
        </div>

        {/* Sidebar */}
        <aside className="flex flex-col gap-3 lg:sticky lg:top-4 lg:self-start">
          <section className="overflow-hidden rounded-3xl bg-[#0d0803] p-4 text-white shadow-[0_18px_50px_-24px_rgba(120,53,15,0.7)]">
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className="orb left-[-25%] top-[-70%] h-40 w-40 bg-amber-500/25" />
            </div>
            <div className="relative">
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-300/80">Saving</p>
              <p className="mt-0.5 text-sm font-black leading-tight">{cert.PatientName ?? 'Unknown patient'}</p>
              <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                <DarkStat label="Medicines" value={totalMedicines} />
                <DarkStat label="Entries" value={totalEmr} />
              </div>
              <p className="mt-3 text-[10px] font-semibold text-amber-100/60">
                Saving replaces the whole list rather than appending, so pressing save twice cannot duplicate
                anything.
              </p>
              <button
                type="button"
                onClick={save}
                disabled={saving}
                className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-[11px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-40"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save advice
              </button>
            </div>
          </section>

          <section className="rounded-3xl border border-white bg-white p-4 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]">
            <p className={filterLabel}>Certificate</p>
            <p className="font-mono text-[11px] font-black text-slate-700">{cert.DisCerNo ?? disCerId}</p>
            <p className="mt-1 text-[10px] font-semibold text-slate-500">{fmtDate(cert.DisCerDate)}</p>
            <div className="mt-2">
              <DischargeTypeBadge value={cert.DiscType} />
            </div>
          </section>
        </aside>
      </div>

      {/* Floating save — appears on any unsaved edit, saves in place so editing can continue */}
      {editMode && (dirty || saving) ? (
        <button
          type="button"
          onClick={save}
          disabled={saving}
          title={saving ? 'Saving…' : 'Save changes and continue editing'}
          className="rise-in fixed bottom-5 right-5 z-40 inline-flex h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 text-sm font-black text-white shadow-2xl shadow-amber-500/40 ring-1 ring-white/30 transition-all hover:brightness-110 active:scale-[0.97] disabled:cursor-wait disabled:opacity-80"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? 'Saving…' : 'Save changes'}
          {!saving ? (
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/25 text-[10px] font-black">
              {totalMedicines + totalEmr}
            </span>
          ) : null}
        </button>
      ) : null}
    </div>
  )
}

export function LinkedRecords({
  cert,
  onCopy,
  readOnly,
}: {
  cert: Certificate
  onCopy?: (key: keyof EmrBlock, items: string[]) => void
  readOnly?: boolean
}) {
  const others = cert.related?.otherCertificates ?? []
  const labs = cert.related?.labCases ?? []
  if (others.length === 0 && labs.length === 0) return null

  const catLabel: Record<keyof EmrBlock, string> = {
    diagnosis: 'Diagnosis',
    complaints: 'Chief complaints',
    pastHistory: 'Past history',
    investigations: 'Investigations',
  }

  return (
    <section className="overflow-hidden rounded-3xl border border-sky-200 bg-sky-50/50">
      <div className="flex items-center gap-2 bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-2.5 text-white">
        <History className="h-4 w-4" />
        <h2 className="text-[11px] font-black uppercase tracking-[0.1em]">
          Linked records for this admission
        </h2>
        <span className="ml-auto text-[10px] font-bold text-white/80">
          {others.length + labs.length} source{others.length + labs.length === 1 ? '' : 's'}
        </span>
      </div>
      <div className="flex flex-col gap-2 p-4">
        <p className="text-[10px] font-semibold text-slate-500">
          Found on the same admission or its lab cases — copy what applies into this certificate.
        </p>
        {others.map((o) => (
          <div key={o.disCerId} className="rounded-2xl border border-white bg-white p-3 shadow-sm">
            <p className="font-mono text-[10px] font-black text-slate-700">
              {o.disCerNo ?? o.disCerId}
              {o.disCerDate ? <span className="text-slate-400"> · {o.disCerDate}</span> : null}
            </p>
            {(Object.keys(catLabel) as (keyof EmrBlock)[]).map((k) =>
              o.emr[k].length > 0 ? (
                <div key={k} className="mt-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">
                      {catLabel[k]} ({o.emr[k].length})
                    </p>
                    {!readOnly && onCopy ? (
                      <button
                        type="button"
                        onClick={() => onCopy?.(k, o.emr[k])}
                        className="rounded-lg bg-sky-600 px-2 py-1 text-[9px] font-black uppercase tracking-wider text-white transition hover:bg-sky-500"
                      >
                        Copy
                      </button>
                    ) : null}
                  </div>
                  <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-[11px] font-semibold text-slate-600">
                    {o.emr[k].slice(0, 4).map((l, i) => (
                      <li key={i} className="break-words">{l}</li>
                    ))}
                    {o.emr[k].length > 4 ? (
                      <li className="list-none text-[10px] font-bold text-slate-400">
                        +{o.emr[k].length - 4} more will be copied
                      </li>
                    ) : null}
                  </ol>
                </div>
              ) : null
            )}
          </div>
        ))}
        {labs.map((c) => (
          <div key={c.caseId} className="rounded-2xl border border-white bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[10px] font-black text-slate-700">
                {c.caseNo ?? c.caseId}
                {c.caseDate ? <span className="text-slate-400"> · {c.caseDate}</span> : null}
                <span className="ml-1 rounded bg-violet-100 px-1.5 py-0.5 font-sans text-[9px] font-black uppercase text-violet-700">
                  lab case
                </span>
              </p>
              {!readOnly && onCopy ? (
                <button
                  type="button"
                  onClick={() => onCopy?.('investigations', c.tests)}
                  className="shrink-0 rounded-lg bg-violet-600 px-2 py-1 text-[9px] font-black uppercase tracking-wider text-white transition hover:bg-violet-500"
                >
                  Copy {c.tests.length} to Investigations
                </button>
              ) : null}
            </div>
            <p className="mt-1 break-words text-[11px] font-semibold text-slate-600">{c.tests.join(' · ')}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function DarkStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-white/10 px-2 py-1.5 ring-1 ring-white/10">
      <p className="text-[9px] font-black uppercase tracking-wider text-amber-200/70">{label}</p>
      <p className="text-lg font-black tabular-nums text-white">{value}</p>
    </div>
  )
}
