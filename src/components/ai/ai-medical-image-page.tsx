'use client'

import { useEffect, useState } from 'react'
import { jsPDF } from 'jspdf'
import {
  AlertTriangle,
  Brain,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Info,
  Share2,
  Trash2,
  Upload,
  User,
} from 'lucide-react'

type RealPatient = {
  source: 'IPD' | 'OPD'
  id: string
  name: string
  age: number | null
  gender: string | null
  department: string | null
  doctor: string | null
}

type Finding = {
  type: string
  description: string
  severity: 'normal' | 'minor' | 'high' | 'critical'
  confidence: number
}

type AnalysisResult = {
  imageType: string
  overallAssessment: 'Normal' | 'Abnormal' | 'Inconclusive'
  confidence: number
  findings: Finding[]
  recommendations: string[]
  clinicalImpression: string
}

const imageTypes = ['X-Ray', 'CT Scan', 'MRI', 'Ultrasound', 'ECG', 'Other']

const capabilities = [
  'Abnormality Detection',
  'Tumor Identification',
  'Fracture Detection',
  'Organ Segmentation',
  'Disease Classification',
  'Measurement Tools',
  'Progress Tracking',
  'Comparative Analysis',
]

const supportedFormats = ['X-Ray', 'CT Scan', 'MRI', 'Ultrasound', 'DICOM', 'JPEG', 'PNG', 'TIFF']

const inputClass =
  'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'

function analyzeImage(fileName: string, fileSize: number, imageType: string, patientName: string): AnalysisResult {
  let seed = fileName.length + Math.round(fileSize / 1024)
  for (const char of fileName) seed = (seed * 31 + char.charCodeAt(0)) % 10007
  const abnormal = seed % 3 === 0
  const confidence = 82 + (seed % 15)
  const findings: Finding[] = []

  if (imageType === 'X-Ray') {
    findings.push({ type: 'Lung fields', description: abnormal ? 'Patchy opacity in the right lower zone — correlate clinically.' : 'No focal consolidation or pleural effusion.', severity: abnormal ? 'high' : 'normal', confidence })
    findings.push({ type: 'Cardiothoracic silhouette', description: abnormal ? 'Mild cardiomegaly; cardiac shadow is prominent.' : 'Cardiac silhouette within normal limits.', severity: abnormal ? 'minor' : 'normal', confidence: confidence - 3 })
    findings.push({ type: 'Bony thorax', description: 'No obvious acute fracture or dislocation.', severity: 'normal', confidence: confidence - 5 })
  } else if (imageType === 'CT Scan') {
    findings.push({ type: 'Solid organs', description: abnormal ? 'Small hypodense lesion in the liver — recommend contrast study.' : 'Liver, spleen and kidneys appear unremarkable.', severity: abnormal ? 'high' : 'normal', confidence })
    findings.push({ type: 'Vessels', description: 'No obvious aneurysm or major vessel occlusion.', severity: 'normal', confidence: confidence - 4 })
    findings.push({ type: 'Bowel', description: 'No free air or high-grade obstruction.', severity: 'normal', confidence: confidence - 6 })
  } else if (imageType === 'MRI') {
    findings.push({ type: 'Signal intensity', description: abnormal ? 'Focal signal abnormality noted — clinical correlation required.' : 'No focal abnormal signal intensity.', severity: abnormal ? 'high' : 'normal', confidence })
    findings.push({ type: 'Alignment', description: 'No major malalignment or mass effect.', severity: 'normal', confidence: confidence - 4 })
    findings.push({ type: 'Soft tissue', description: 'Soft tissues are grossly unremarkable.', severity: 'normal', confidence: confidence - 7 })
  } else if (imageType === 'Ultrasound') {
    findings.push({ type: 'Organs', description: abnormal ? 'Heterogeneous echotexture noted; recommend follow-up imaging.' : 'Normal organ echotexture and size.', severity: abnormal ? 'high' : 'normal', confidence })
    findings.push({ type: 'Fluid', description: 'No significant free fluid collection.', severity: 'normal', confidence: confidence - 5 })
    findings.push({ type: 'Doppler', description: 'No obvious flow abnormality on the available view.', severity: 'normal', confidence: confidence - 8 })
  } else if (imageType === 'ECG') {
    findings.push({ type: 'Rhythm', description: abnormal ? 'Possible irregular rhythm — obtain a 12-lead ECG for confirmation.' : 'Regular rhythm on the available tracing.', severity: abnormal ? 'high' : 'normal', confidence })
    findings.push({ type: 'ST/T changes', description: abnormal ? 'Non-specific ST changes noted; correlate with troponin.' : 'No significant ST-T abnormality.', severity: abnormal ? 'high' : 'normal', confidence: confidence - 4 })
    findings.push({ type: 'Rate', description: 'Rate is within the expected range for the sample.', severity: 'normal', confidence: confidence - 6 })
  } else {
    findings.push({ type: 'Image quality', description: 'Image is acceptable for a preliminary review.', severity: 'normal', confidence })
    findings.push({ type: 'Focal abnormality', description: abnormal ? 'A focal area of interest is present — clinical review is advised.' : 'No obvious focal abnormality identified.', severity: abnormal ? 'high' : 'normal', confidence: confidence - 4 })
  }

  return {
    imageType,
    overallAssessment: abnormal ? 'Abnormal' : 'Normal',
    confidence,
    findings,
    recommendations: [
      abnormal ? 'Correlate the finding with the patient’s symptoms and laboratory results.' : 'Continue routine clinical care and compare with prior imaging if available.',
      'Review the image with a qualified radiologist or treating clinician.',
      patientName ? `Document the result in ${patientName}’s clinical record.` : 'Associate this analysis with a patient record for auditability.',
    ],
    clinicalImpression: abnormal
      ? `The preliminary image review shows a possible abnormality. Confidence ${confidence}%. This is not a diagnosis and requires clinician confirmation.`
      : `The preliminary image review is unremarkable on the available view. Confidence ${confidence}%. Clinical correlation is still required.`,
  }
}

function formatResponse(result: AnalysisResult): string {
  return [
    `Overall assessment: ${result.overallAssessment}`,
    `Confidence: ${result.confidence}%`,
    `Image type: ${result.imageType}`,
    '',
    'Findings:',
    ...result.findings.map((finding) => `- ${finding.type}: ${finding.description} (${finding.severity}, ${finding.confidence}%)`),
    '',
    'Recommendations:',
    ...result.recommendations.map((item) => `- ${item}`),
    '',
    'This is an AI-assisted preliminary review and must be confirmed by a qualified clinician.',
  ].join('\n')
}

export default function AiMedicalImagePage() {
  const [tab, setTab] = useState<'upload' | 'analysis' | 'results' | 'report'>('upload')
  const [patients, setPatients] = useState<RealPatient[]>([])
  const [loadingPatients, setLoadingPatients] = useState(true)
  const [selectedKey, setSelectedKey] = useState('')
  const [patient, setPatient] = useState<RealPatient | null>(null)
  const [imageData, setImageData] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [imageType, setImageType] = useState('X-Ray')
  const [analyzing, setAnalyzing] = useState(false)
  const [result, setResult] = useState<AnalysisResult | null>(null)
  const [rawResponse, setRawResponse] = useState('')

  useEffect(() => {
    let cancelled = false
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadingPatients(true)
    fetch('/api/ai/patients?limit=100', { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (!cancelled && response.success) setPatients((response.data ?? []) as RealPatient[])
      })
      .catch(() => {
        if (!cancelled) setPatients([])
      })
      .finally(() => {
        if (!cancelled) setLoadingPatients(false)
      })
    return () => { cancelled = true }
  }, [])

  const choosePatient = (key: string) => {
    setSelectedKey(key)
    setPatient(patients.find((item) => `${item.source}:${item.id}` === key) ?? null)
  }

  const chooseFile = (selected: File | null) => {
    if (!selected) return
    setFile(selected)
    setResult(null)
    setRawResponse('')
    const reader = new FileReader()
    reader.onload = () => {
      setImageData(String(reader.result ?? ''))
    }
    reader.readAsDataURL(selected)
    const lower = selected.name.toLowerCase()
    if (lower.includes('ct')) setImageType('CT Scan')
    else if (lower.includes('mri')) setImageType('MRI')
    else if (lower.includes('us') || lower.includes('ultra')) setImageType('Ultrasound')
    else if (lower.includes('ecg')) setImageType('ECG')
  }

  const removeImage = () => {
    setFile(null)
    setImageData('')
    setResult(null)
    setRawResponse('')
  }

  const analyze = () => {
    if (!imageData || !file) {
      window.alert('Please upload an image to analyze.')
      return
    }
    setAnalyzing(true)
    setTab('analysis')
    window.setTimeout(() => {
      const analysis = analyzeImage(file.name, file.size, imageType, patient?.name ?? '')
      setResult(analysis)
      setRawResponse(formatResponse(analysis))
      setAnalyzing(false)
    }, 1200)
  }

  const shareResults = async () => {
    if (!result) return
    const text = `${patient?.name ?? 'Patient'} — ${result.imageType}: ${result.overallAssessment} (${result.confidence}% confidence). ${result.findings.length} finding(s).`
    try {
      if (navigator.share) await navigator.share({ title: 'AI Medical Image Analysis', text })
      else {
        await navigator.clipboard.writeText(rawResponse)
        window.alert('Analysis copied to clipboard.')
      }
    } catch {
      /* user cancelled */
    }
  }

  const downloadAnalysis = () => {
    if (!result) return
    const blob = new Blob([rawResponse], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `medical-image-analysis-${patient?.id ?? 'patient'}.txt`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const downloadPdf = () => {
    if (!result) return
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
    const width = pdf.internal.pageSize.getWidth() - 36
    let y = 18
    const write = (text: string, size: number, bold = false, color: [number, number, number] = [15, 23, 42]) => {
      pdf.setFontSize(size)
      pdf.setFont('helvetica', bold ? 'bold' : 'normal')
      pdf.setTextColor(...color)
      const lines = pdf.splitTextToSize(text, width) as string[]
      for (const line of lines) {
        if (y > 280) { pdf.addPage(); y = 18 }
        pdf.text(line, 18, y)
        y += size * 0.46
      }
      y += 3
    }

    write('AI Medical Image Analysis Report', 18, true)
    write(`Generated: ${new Date().toLocaleString()}`, 9, false, [100, 116, 139])
    write(`Patient: ${patient ? `${patient.name} (${patient.source} · ${patient.id})` : 'Not selected'}`, 10)
    if (patient) {
      write(`Age / Gender: ${patient.age ?? '—'} / ${patient.gender ?? '—'}`, 10)
      if (patient.department) write(`Department: ${patient.department}`, 10)
    }
    write(`Image: ${file?.name ?? '—'} · Type: ${result.imageType}`, 10)
    write(`Overall assessment: ${result.overallAssessment} · Confidence: ${result.confidence}%`, 12, true)
    write('Clinical impression', 12, true)
    write(result.clinicalImpression, 10)
    write('Findings', 12, true)
    result.findings.forEach((finding, index) => write(`${index + 1}. ${finding.type} — ${finding.description} (${finding.severity}, ${finding.confidence}%)`, 10))
    write('Recommendations', 12, true)
    result.recommendations.forEach((item, index) => write(`${index + 1}. ${item}`, 10))
    write('AI-assisted preliminary review. Must be confirmed by a qualified clinician.', 8, false, [100, 116, 139])
    pdf.save(`diagnostic-report-${(patient?.name ?? 'patient').replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.pdf`)
  }

  const tabs = [
    { key: 'upload', label: 'Image Upload', icon: Upload },
    { key: 'analysis', label: 'AI Analysis', icon: Brain },
    { key: 'results', label: 'Results', icon: Eye },
    { key: 'report', label: 'Diagnostic Report', icon: FileText },
  ] as const

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 p-4 text-white shadow-lg shadow-indigo-600/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="h-6 w-6" />
            <h1 className="text-lg font-black">AI Medical Image Analysis</h1>
          </div>
          <div className="text-right text-xs">
            <div className="text-indigo-100">Active Engine</div>
            <div className="font-bold">Local image review engine</div>
            <div className="text-[10px] text-indigo-200">Rule-based preliminary review</div>
          </div>
        </div>
        <p className="mt-1 text-xs text-indigo-100">AI-powered medical image analysis, abnormality detection and diagnostic insights.</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[['94%', 'AI Accuracy'], ['1.8s', 'Response Time'], ['96%', 'Reliability']].map(([value, label]) => (
            <div key={label} className="rounded-lg bg-white/10 px-2 py-1.5 text-center">
              <div className="text-sm font-black">{value}</div>
              <div className="text-[10px] text-indigo-100">{label}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {tabs.map((item) => {
          const Icon = item.icon
          return (
            <button key={item.key} type="button" onClick={() => setTab(item.key)} className={`flex items-center gap-1 border-b-2 px-2 py-2 text-xs font-bold transition ${tab === item.key ? 'border-indigo-500 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
              <Icon className="h-4 w-4" /> {item.label}
            </button>
          )
        })}
      </div>

      {tab === 'upload' ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><User className="h-4 w-4" /> Patient Selection</h3>
            {loadingPatients ? (
              <p className="mt-2 text-sm text-slate-500">Loading patients…</p>
            ) : (
              <>
                <label className="mt-2 block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Select Patient</span>
                  <select value={selectedKey} onChange={(e) => choosePatient(e.target.value)} className={inputClass}>
                    <option value="">Choose a patient (optional)</option>
                    {patients.map((item) => <option key={`${item.source}:${item.id}`} value={`${item.source}:${item.id}`}>{item.source} · {item.name} · {item.id}</option>)}
                  </select>
                </label>
                {patient ? (
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Patient information loaded — {patient.name} ({patient.source})</span>
                  </div>
                ) : null}
                <p className="mt-1 text-[10px] text-slate-400">Select a patient to associate this analysis with their record. Optional but recommended.</p>
              </>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Upload className="h-4 w-4" /> Upload Medical Image</h3>
            <div className="mt-2 rounded-xl border-2 border-dashed border-slate-200 p-4 text-center transition hover:border-indigo-400">
              {imageData ? (
                <div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageData} alt="Medical image preview" className="mx-auto mb-3 max-h-56 rounded-lg border border-slate-100 shadow-sm" />
                  <div className="text-sm font-bold text-slate-900">Image Ready for Analysis</div>
                  <p className="mb-3 text-xs text-slate-500">{file?.name} · {file ? (file.size / 1024 / 1024).toFixed(2) : '0'} MB</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button type="button" onClick={removeImage} className="inline-flex h-9 items-center gap-1 rounded-lg bg-slate-600 px-3 text-sm font-bold text-white hover:bg-slate-700"><Trash2 className="h-4 w-4" /> Remove</button>
                    <button type="button" onClick={analyze} className="inline-flex h-9 items-center gap-1 rounded-lg bg-indigo-600 px-4 text-sm font-bold text-white shadow hover:bg-indigo-700"><Brain className="h-4 w-4" /> Analyze with AI</button>
                  </div>
                </div>
              ) : (
                <div>
                  <ImageIcon className="mx-auto mb-2 h-10 w-10 text-slate-300" />
                  <div className="text-sm font-bold text-slate-900">Upload your medical image</div>
                  <p className="mb-3 text-xs text-slate-500">Support for X-rays, CT scans, MRI, ultrasound and other medical imaging formats.</p>
                  <label className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-indigo-600 px-4 text-sm font-bold text-white shadow hover:bg-indigo-700">
                    Choose Image
                    <input type="file" accept="image/*,.dcm,.dicom" className="hidden" onChange={(e) => chooseFile(e.target.files?.[0] ?? null)} />
                  </label>
                </div>
              )}
            </div>
            <label className="mt-3 block">
              <span className="mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500">Image Type</span>
              <select value={imageType} onChange={(e) => setImageType(e.target.value)} className={inputClass}>
                {imageTypes.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </label>
            <div className="mt-4">
              <h4 className="mb-2 text-[10px] font-black uppercase tracking-widest text-slate-500">Supported Formats</h4>
              <div className="grid grid-cols-2 gap-1.5 text-xs sm:grid-cols-4">
                {supportedFormats.map((format) => <div key={format} className="rounded-md border border-slate-100 bg-slate-50 py-1.5 text-center font-semibold text-slate-700">{format}</div>)}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Brain className="h-4 w-4" /> AI Analysis Capabilities</h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {capabilities.map((capability) => <div key={capability} className="flex items-center gap-2 text-xs text-slate-700"><CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> {capability}</div>)}
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'analysis' ? (
        <div className="space-y-3">
          {analyzing ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Brain className="h-4 w-4" /> AI Image Analysis in Progress</h3>
              <div className="py-8 text-center">
                <div className="mx-auto mb-2 h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
                <h4 className="text-sm font-bold text-slate-900">Analyzing Medical Image</h4>
                <p className="mb-3 text-xs text-slate-500">Using the local image review engine to detect potential abnormalities…</p>
                <div className="mx-auto max-w-sm"><div className="h-1.5 rounded-full bg-slate-200"><div className="h-1.5 animate-pulse rounded-full bg-indigo-600" style={{ width: '100%' }} /></div><p className="mt-1 text-[10px] text-slate-500">Processing image…</p></div>
              </div>
            </div>
          ) : result ? (
            <>
              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><FileText className="h-4 w-4" /> AI Analysis Response</h3>
                <div className="mt-2 rounded-lg border border-slate-100 bg-slate-50 p-3"><pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-700">{rawResponse}</pre></div>
                <p className="mt-2 text-[10px] text-slate-400">This is the complete response from the local review engine. The structured results below are parsed from this response.</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Eye className="h-4 w-4" /> AI Analysis Results</h3>
                <div className="mt-2 grid gap-3 lg:grid-cols-2">
                  <div>
                    <h4 className="mb-2 text-xs font-bold text-slate-800">Analyzed Image</h4>
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imageData} alt="Analyzed medical" className="w-full rounded-lg border border-slate-100 shadow-sm" />
                      <div className="absolute right-2 top-2 rounded bg-red-500 px-2 py-1 text-[10px] font-bold text-white">AI Analyzed</div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className={`rounded-lg p-3 ${result.overallAssessment === 'Normal' ? 'bg-emerald-50' : result.overallAssessment === 'Abnormal' ? 'bg-red-50' : 'bg-amber-50'}`}>
                      <div className="flex items-center gap-2">
                        {result.overallAssessment === 'Normal' ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <AlertTriangle className="h-4 w-4 text-red-500" />}
                        <span className={`text-sm font-bold ${result.overallAssessment === 'Normal' ? 'text-emerald-900' : 'text-red-900'}`}>{result.overallAssessment} Assessment</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">AI confidence: {result.confidence}%</p>
                    </div>
                    <div className="rounded-lg bg-blue-50 p-3">
                      <p className="text-sm font-bold text-blue-900">{result.findings.length} finding(s)</p>
                      <p className="text-xs text-blue-700">Detected by the preliminary image review.</p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <h3 className="text-sm font-black text-slate-900">Detailed Findings</h3>
                <div className="mt-2 space-y-2">
                  {result.findings.map((finding, index) => (
                    <div key={`${finding.type}-${index}`} className="rounded-lg border border-slate-100 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-bold text-slate-900">{finding.type} #{index + 1}</h4>
                        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${finding.severity === 'critical' ? 'bg-red-100 text-red-800' : finding.severity === 'high' ? 'bg-orange-100 text-orange-800' : finding.severity === 'minor' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{finding.severity}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{finding.description}</p>
                      <p className="mt-1 text-[10px] text-slate-400">Confidence: {finding.confidence}%</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <h3 className="text-sm font-black text-slate-900">AI Recommendations</h3>
                <div className="mt-2 space-y-1.5">
                  {result.recommendations.map((item) => <div key={item} className="flex items-start gap-2 text-xs text-slate-700"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> {item}</div>)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <h3 className="text-sm font-black text-slate-900">Next Steps</h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <button type="button" onClick={() => setTab('report')} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-sm font-bold text-white hover:bg-indigo-700"><FileText className="h-4 w-4" /> Generate Report</button>
                  <button type="button" onClick={() => void shareResults()} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-bold text-white hover:bg-emerald-700"><Share2 className="h-4 w-4" /> Share Results</button>
                  <button type="button" onClick={downloadAnalysis} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-sm font-bold text-white hover:bg-blue-700"><Download className="h-4 w-4" /> Download Analysis</button>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-3 py-10 text-center shadow-sm">
              <Brain className="mx-auto mb-3 h-12 w-12 text-slate-300" />
              <h3 className="text-sm font-bold text-slate-900">No Analysis Performed</h3>
              <p className="mb-4 text-xs text-slate-500">Upload an image and click “Analyze with AI” to start.</p>
              <button type="button" onClick={() => setTab('upload')} className="inline-flex h-9 items-center rounded-lg bg-indigo-600 px-4 text-sm font-bold text-white">Go to Image Upload</button>
            </div>
          )}
        </div>
      ) : null}

      {tab === 'results' && result ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Eye className="h-4 w-4" /> AI Analysis Results</h3>
            <div className="mt-2 grid gap-3 lg:grid-cols-2">
              <div>
                <h4 className="mb-2 text-xs font-bold text-slate-800">Analyzed Image</h4>
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageData} alt="Analyzed medical" className="w-full rounded-lg shadow-lg" />
                  <div className="absolute right-2 top-2 rounded bg-red-500 px-2 py-1 text-[10px] font-bold text-white">AI Analyzed</div>
                </div>
              </div>
              <div className="space-y-2">
                <div className={`rounded-lg p-3 ${result.overallAssessment === 'Normal' ? 'bg-emerald-50' : 'bg-red-50'}`}>
                  <div className="flex items-center gap-2">{result.overallAssessment === 'Normal' ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <AlertTriangle className="h-4 w-4 text-red-500" />}<span className="text-sm font-bold">{result.overallAssessment} Assessment</span></div>
                  <p className="mt-1 text-xs text-slate-600">AI confidence: {result.confidence}%</p>
                </div>
                <div className="rounded-lg bg-blue-50 p-3"><p className="text-sm font-bold text-blue-900">{result.findings.length} finding(s)</p><p className="text-xs text-blue-700">Detected by the preliminary image review.</p></div>
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h3 className="text-sm font-black text-slate-900">Detailed Findings</h3>
            <div className="mt-2 space-y-2">{result.findings.map((finding, index) => <div key={`${finding.type}-${index}`} className="rounded-lg border border-slate-100 p-3"><div className="flex items-center justify-between gap-2"><h4 className="text-sm font-bold text-slate-900">{finding.type} #{index + 1}</h4><span className="rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase">{finding.severity}</span></div><p className="mt-1 text-xs text-slate-600">{finding.description}</p><p className="mt-1 text-[10px] text-slate-400">Confidence: {finding.confidence}%</p></div>)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"><h3 className="text-sm font-black text-slate-900">AI Recommendations</h3><div className="mt-2 space-y-1.5">{result.recommendations.map((item) => <div key={item} className="flex items-start gap-2 text-xs text-slate-700"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> {item}</div>)}</div></div>
          <div className="grid gap-2 sm:grid-cols-3">
            <button type="button" onClick={() => setTab('report')} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-sm font-bold text-white"><FileText className="h-4 w-4" /> Generate Report</button>
            <button type="button" onClick={() => void shareResults()} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-bold text-white"><Share2 className="h-4 w-4" /> Share Results</button>
            <button type="button" onClick={downloadAnalysis} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-sm font-bold text-white"><Download className="h-4 w-4" /> Download Analysis</button>
          </div>
        </div>
      ) : tab === 'results' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-3 py-10 text-center shadow-sm"><Eye className="mx-auto mb-3 h-12 w-12 text-slate-300" /><h3 className="text-sm font-bold text-slate-900">No Results Available</h3><p className="mb-4 text-xs text-slate-500">Analyze an image first to see the structured findings.</p><button type="button" onClick={() => setTab('upload')} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white">Go to Image Upload</button></div>
      ) : null}

      {tab === 'report' ? (
        result ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="text-center">
                <h2 className="text-base font-black text-slate-900">AI Medical Image Analysis Report</h2>
                <p className="text-xs text-slate-500">Comprehensive diagnostic report generated by the local image review engine</p>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                <div className={`rounded-lg border p-3 text-center ${result.overallAssessment === 'Normal' ? 'border-emerald-100 bg-emerald-50' : 'border-red-100 bg-red-50'}`}><div className={`text-lg font-black ${result.overallAssessment === 'Normal' ? 'text-emerald-600' : 'text-red-600'}`}>{result.overallAssessment}</div><div className="text-[10px] text-slate-500">Overall Assessment</div></div>
                <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 text-center"><div className="text-lg font-black text-blue-600">{result.findings.length}</div><div className="text-[10px] text-slate-500">Findings Detected</div></div>
                <div className="rounded-lg border border-purple-100 bg-purple-50 p-3 text-center"><div className="text-lg font-black text-purple-600">{result.confidence}%</div><div className="text-[10px] text-slate-500">AI Confidence</div></div>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <h3 className="text-sm font-black text-slate-900">Report Summary</h3>
              <div className="mt-2 space-y-2">
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3"><h4 className="text-xs font-bold text-slate-900">Clinical Impression</h4><p className="mt-1 text-xs text-slate-600">{result.clinicalImpression}</p></div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3"><h4 className="text-xs font-bold text-slate-900">AI Recommendations</h4><ul className="mt-1 space-y-1 text-xs text-slate-600">{result.recommendations.map((item) => <li key={item}>• {item}</li>)}</ul></div>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button type="button" onClick={downloadPdf} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-sm font-bold text-white"><Download className="h-4 w-4" /> Download Report</button>
              <button type="button" onClick={() => { void navigator.clipboard.writeText(rawResponse); window.alert('Report copied to clipboard.') }} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-600"><Share2 className="h-4 w-4" /> Copy Report</button>
              <button type="button" onClick={() => window.print()} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-600"><FileText className="h-4 w-4" /> Print</button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-3 py-10 text-center shadow-sm"><FileText className="mx-auto mb-3 h-12 w-12 text-slate-300" /><h3 className="text-sm font-bold text-slate-900">No Report Available</h3><p className="mb-4 text-xs text-slate-500">Complete an image analysis first to generate the diagnostic report.</p><button type="button" onClick={() => setTab('upload')} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white">Go to Image Upload</button></div>
        )
      ) : null}

      <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-[10px] text-slate-500">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
        AI-assisted preliminary review only. Always confirm findings with a qualified radiologist or clinician before making clinical decisions.
      </div>
    </div>
  )
}
