'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Barcode,
  ClipboardList,
  FileText,
  FlaskConical,
  ImageIcon,
  Inbox,
  PencilLine,
  Plus,
  Printer,
  Save,
  TestTube2,
  Trash2,
  Undo2,
  UserRound,
  X,
} from 'lucide-react'

const input =
  'h-8 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100'
const flabel = 'mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400'
const req = <span className="ml-0.5 font-black text-red-500">**</span>

const btnBase =
  'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold shadow-sm transition active:translate-y-px disabled:opacity-50'
const btnPrimary = `${btnBase} bg-blue-600 text-white shadow-blue-600/25 hover:bg-blue-700`
const btnDark = `${btnBase} bg-slate-900 text-white hover:bg-slate-700`
const btnSuccess = `${btnBase} bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-emerald-600/25 hover:brightness-110`
const btnDanger = `${btnBase} bg-red-50 text-red-600 ring-1 ring-red-200 hover:bg-red-100`
const btnGhost = `${btnBase} bg-slate-100 text-slate-600 shadow-none hover:bg-slate-200`

// Same grid columns as legacy SampleCollectionDetails.jsx:
// Test | Procedure Dt. | Time | RadReqRptDt. | RadReqRptTm. | BarCode No. | Profile Name | Sample Type | SampleTypeI | SmplSlNo
const GRID_COLS = [
  'Test',
  'Procedure Dt.',
  'Time',
  'RadReqRptDt.',
  'RadReqRptTm.',
  'BarCode No.',
  'Profile Name',
  'Sample Type',
  'SampleTypeI',
  'SmplSlNo',
]

export default function SampleCollectionDetailsPage() {
  const router = useRouter()
  const [searchDate, setSearchDate] = useState('2025-12-19')
  const [collectionId, setCollectionId] = useState('')
  const [labDate, setLabDate] = useState('')
  const [labTime, setLabTime] = useState('')
  const [regNo, setRegNo] = useState('')
  const [caseDate, setCaseDate] = useState('')
  const [patientName, setPatientName] = useState('')
  const [sex, setSex] = useState('')
  const [age, setAge] = useState('')
  const [ageType, setAgeType] = useState('Y')
  const [department, setDepartment] = useState('')
  const [barcodeId, setBarcodeId] = useState('')

  const resetForm = () => {
    setCollectionId('')
    setLabDate('')
    setLabTime('')
    setRegNo('')
    setCaseDate('')
    setPatientName('')
    setSex('')
    setAge('')
    setAgeType('Y')
    setDepartment('')
    setBarcodeId('')
  }

  return (
    <div
      className="flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col gap-2"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}
    >
      {/* Hero header */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-900 px-5 py-4 text-white shadow-lg">
        <div className="orb left-[4%] top-[-80%] h-[16rem] w-[16rem] bg-cyan-400/25" aria-hidden />
        <div className="orb right-[-2%] bottom-[-100%] h-[18rem] w-[18rem] bg-indigo-500/30" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-60" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 shadow-inner backdrop-blur">
              <TestTube2 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black uppercase tracking-wide">
                Sample Collection — Detail
              </h1>
              <p className="truncate text-[11px] font-semibold text-sky-100">
                {patientName || 'No patient yet'}
                {collectionId ? ` · Collection ${collectionId}` : ''}
                {department ? ` · ${department}` : ''}
              </p>
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-[10px] font-bold">
            <span className="rounded-full bg-white/15 px-2.5 py-1 whitespace-nowrap backdrop-blur">
              Case Date: {caseDate || '—'}
            </span>
            <span className="rounded-full bg-white/15 px-2.5 py-1 whitespace-nowrap backdrop-blur">
              Lab: {labDate || '—'}{labTime ? ` ${labTime}` : ''}
            </span>
            <span className="rounded-full bg-white/15 px-2.5 py-1 whitespace-nowrap backdrop-blur">
              0 tests
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => router.push('/SampleCollection')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-[11px] font-black transition hover:bg-white/30"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> List
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl bg-white px-3.5 py-2 text-[11px] font-black text-blue-950 shadow transition hover:bg-sky-100"
            >
              + New
            </button>
          </div>
        </div>
      </div>

      {/* Form card — mirrors legacy SampleCollectionDetails.jsx top form */}
      <div className="rise-in shrink-0 rounded-2xl border-0 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-slate-500">
            <span className="h-3 w-1 rounded-full bg-blue-600" aria-hidden /> Search by case date
          </span>
          <input
            type="date"
            value={searchDate}
            onChange={(e) => setSearchDate(e.target.value)}
            className={`${input} !w-[150px]`}
          />
          <button type="button" className={btnDark}>
            Find
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-[1fr_230px]">
          <div className="grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4">
            <div>
              <label className={flabel}>Collection ID</label>
              <input value={collectionId} onChange={(e) => setCollectionId(e.target.value)} placeholder="Auto / scan" className={input} />
            </div>
            <div>
              <label className={flabel}>Lab Receiving Date</label>
              <input type="date" value={labDate} onChange={(e) => setLabDate(e.target.value)} className={input} />
            </div>
            <div>
              <label className={flabel}>Lab Receiving Time</label>
              <input value={labTime} onChange={(e) => setLabTime(e.target.value)} placeholder="--:-- AM" className={input} />
            </div>
            <div>
              <label className={flabel}>Regst No</label>
              <input value={regNo} onChange={(e) => setRegNo(e.target.value)} className={input} />
            </div>
            <div className="md:col-span-2">
              <label className={flabel}>Patient Name{req}</label>
              <input value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="e.g. Rahim Uddin" className={`${input} font-bold`} />
            </div>
            <div>
              <label className={flabel}>Case Date</label>
              <input type="date" value={caseDate} onChange={(e) => setCaseDate(e.target.value)} className={input} />
            </div>
            <div className="grid grid-cols-[1fr_52px_64px] gap-1.5">
              <div>
                <label className={flabel}>Age{req}</label>
                <input value={age} onChange={(e) => setAge(e.target.value)} inputMode="decimal" className={input} />
              </div>
              <div>
                <label className={flabel}>T</label>
                <select value={ageType} onChange={(e) => setAgeType(e.target.value)} className={input}>
                  <option value="Y">Y</option><option value="M">M</option><option value="D">D</option>
                </select>
              </div>
              <div>
                <label className={flabel}>Sex{req}</label>
                <select value={sex} onChange={(e) => setSex(e.target.value)} className={input}>
                  <option value="">---</option><option value="M">M</option><option value="F">F</option><option value="T">T</option>
                </select>
              </div>
            </div>
            <div className="md:col-span-2">
              <label className={flabel}>Department</label>
              <select value={department} onChange={(e) => setDepartment(e.target.value)} className={input}>
                <option value="">--select--</option>
                <option value="PATHOLOGY">PATHOLOGY</option>
                <option value="BIOCHEMISTRY">BIOCHEMISTRY</option>
                <option value="MICROBIOLOGY">MICROBIOLOGY</option>
                <option value="HAEMATOLOGY">HAEMATOLOGY</option>
                <option value="X-RAY">X-RAY</option>
                <option value="USG">USG</option>
                <option value="CT">CT</option>
                <option value="MRI">MRI</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className={flabel}>Pre Printed BarCode ID</label>
              <input value={barcodeId} onChange={(e) => setBarcodeId(e.target.value)} placeholder="Scan barcode…" className={input} />
            </div>
          </div>

          {/* Preview panel */}
          <div className="flex min-h-[120px] flex-col items-center justify-center gap-1.5 rounded-2xl border-0 bg-gradient-to-br from-slate-50 to-slate-100 p-3 text-center shadow-inner">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-slate-400 shadow-sm">
              <ImageIcon className="h-4 w-4" />
            </span>
            <p className="text-[11px] font-bold text-slate-500">Scan / image preview</p>
            <p className="flex items-center gap-1 text-[10px] font-semibold text-slate-400">
              <UserRound className="h-3 w-3" /> {patientName || 'Select a patient to preview'}
            </p>
          </div>
        </div>
      </div>

      {/* Test grid */}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border-0 bg-white shadow-sm">
        <div className="flex shrink-0 items-center gap-2 border-b border-slate-100 px-4 py-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
            <FlaskConical className="h-4 w-4" />
          </span>
          <h2 className="text-[11px] font-black uppercase tracking-wider text-slate-600">
            Tests / Procedures
          </h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-500 tabular-nums">
            0 rows
          </span>
          <button type="button" className="ml-auto inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-black text-white transition hover:bg-slate-700">
            <Plus className="h-3 w-3" /> Add Test
          </button>
        </div>
        <div className="theme-scroll min-h-0 flex-1 overflow-auto">
          <table className="w-full min-w-[900px] border-collapse text-xs">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-900 text-left text-[10px] font-black uppercase tracking-wider text-white">
                {GRID_COLS.map((h) => (
                  <th key={h} className="px-2.5 py-2.5 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={GRID_COLS.length} className="px-3 py-12 text-center">
                  <span className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                    <Inbox className="h-5 w-5" />
                  </span>
                  <p className="font-bold text-slate-500">No tests added yet</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Press Add Test to attach a sample-collection test.
                  </p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Footer — legacy: New Edit Save Delete Undo Print PP-Print F-Print Dtl Barcode Print Exit */}
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-1.5 rounded-2xl border-0 bg-white px-4 py-2.5 shadow-sm">
        <button type="button" onClick={resetForm} className={btnDark}>
          <Plus className="h-3.5 w-3.5" /> New
        </button>
        <button type="button" className={btnPrimary}>
          <PencilLine className="h-3.5 w-3.5" /> Edit
        </button>
        <button type="button" className={btnSuccess}>
          <Save className="h-3.5 w-3.5" /> Save
        </button>
        <button type="button" className={btnDanger}>
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </button>
        <button type="button" onClick={resetForm} className={btnGhost}>
          <Undo2 className="h-3.5 w-3.5" /> Undo
        </button>
        <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" aria-hidden />
        <button type="button" className={btnPrimary}>
          <Printer className="h-3.5 w-3.5" /> Print
        </button>
        <button type="button" className={btnGhost}>
          <FileText className="h-3.5 w-3.5" /> PP-Print
        </button>
        <button type="button" className={btnGhost}>
          <FileText className="h-3.5 w-3.5" /> F-Print
        </button>
        <button type="button" className={btnGhost}>
          <Barcode className="h-3.5 w-3.5" /> Dtl Barcode
        </button>
        <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" aria-hidden />
        <button type="button" onClick={() => router.push('/SampleCollection')} className={`${btnBase} bg-slate-200 text-slate-700 hover:bg-slate-300`}>
          <X className="h-3.5 w-3.5" /> Exit
        </button>
      </div>

      {/* Hidden legacy field parity note */}
      <span className="hidden">
        <ClipboardList className="h-3 w-3" />
      </span>
    </div>
  )
}
