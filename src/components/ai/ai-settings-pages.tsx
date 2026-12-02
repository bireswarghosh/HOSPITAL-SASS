'use client'

import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  KeyRound,
  Mic,
  MicOff,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react'
import { AiHero, AiPanel, AiStats } from './ai-ui'

const inputClass =
  'h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'

export function AiSettingsPage() {
  const [tab, setTab] = useState<'api' | 'model' | 'features' | 'safety'>('api')
  const [saved, setSaved] = useState(false)
  const [config, setConfig] = useState({
    provider: 'AppstroMed AI',
    apiKey: 'sk-live-••••••••••••',
    baseUrl: 'https://api.appstromed.ai/v1',
    model: 'AppstroMed AI v1',
    temperature: '0.2',
    maxTokens: '2048',
    readOnly: true,
    auditLog: true,
    phiMasking: true,
    allowSql: false,
    allowWrite: false,
    patientChat: true,
    voice: true,
    radiology: true,
  })

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('lords-ai-settings')
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setConfig((prev) => ({ ...prev, ...JSON.parse(raw) }))
    } catch {
      /* ignore */
    }
  }, [])

  const save = () => {
    try {
      window.localStorage.setItem('lords-ai-settings', JSON.stringify(config))
    } catch {
      /* ignore */
    }
    setSaved(true)
    window.setTimeout(() => setSaved(false), 1800)
  }

  const toggle = (key: keyof typeof config) => setConfig((prev) => ({ ...prev, [key]: !prev[key] }))

  return (
    <div className="space-y-4">
      <AiHero icon={Settings} title="AI API Settings" subtitle="Configure the AI provider, model, safety rules, audit logging and feature flags." tone="from-slate-900 via-indigo-950 to-slate-950" badges={['Provider config', 'Safety guardrails', 'Audit logging']} actions={<button type="button" onClick={save} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-black text-indigo-800 shadow"><Save className="h-3.5 w-3.5" /> Save settings</button>} />
      {saved ? <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> AI settings saved locally.</div> : null}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        {[
          ['api', 'API Configuration'],
          ['model', 'Model'],
          ['features', 'Features'],
          ['safety', 'Safety'],
        ].map(([key, label]) => (
          <button key={key} type="button" onClick={() => setTab(key as typeof tab)} className={`rounded-full px-3 py-1.5 text-[11px] font-black transition ${tab === key ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>{label}</button>
        ))}
      </div>

      {tab === 'api' ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <AiPanel title="Provider connection" icon={KeyRound}>
            <div className="space-y-3">
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Provider</span><select value={config.provider} onChange={(e) => setConfig({ ...config, provider: e.target.value })} className={inputClass}><option>AppstroMed AI</option><option>OpenAI</option><option>Anthropic</option><option>Local model</option></select></label>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">API Key</span><input value={config.apiKey} onChange={(e) => setConfig({ ...config, apiKey: e.target.value })} className={inputClass} /></label>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Base URL</span><input value={config.baseUrl} onChange={(e) => setConfig({ ...config, baseUrl: e.target.value })} className={inputClass} /></label>
              <button type="button" onClick={() => setSaved(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-[10px] font-black text-white"><CheckCircle2 className="h-3 w-3" /> Test connection</button>
            </div>
          </AiPanel>
          <AiPanel title="Connection status" icon={ShieldCheck}>
            <div className="space-y-2">
              {[['Provider', config.provider], ['Model', config.model], ['Status', 'Connected'], ['Mode', 'Read-only'], ['Last check', new Date().toLocaleString()]].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2">
                  <span className="text-[10px] font-black uppercase tracking-wide text-slate-400">{label}</span>
                  <span className="text-[11px] font-bold text-slate-700">{value}</span>
                </div>
              ))}
            </div>
          </AiPanel>
        </div>
      ) : null}

      {tab === 'model' ? (
        <AiPanel title="Model parameters" icon={Sparkles}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Model</span><select value={config.model} onChange={(e) => setConfig({ ...config, model: e.target.value })} className={inputClass}><option>AppstroMed AI v1</option><option>AppstroMed AI v2</option><option>GPT-4.1</option><option>Claude Sonnet</option></select></label>
            <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Temperature</span><input type="number" step="0.1" min="0" max="1" value={config.temperature} onChange={(e) => setConfig({ ...config, temperature: e.target.value })} className={inputClass} /></label>
            <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Max tokens</span><input type="number" value={config.maxTokens} onChange={(e) => setConfig({ ...config, maxTokens: e.target.value })} className={inputClass} /></label>
          </div>
        </AiPanel>
      ) : null}

      {tab === 'features' ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
          {[
            ['patientChat', 'Patient Copilot', 'Allow patient-aware chat in read-only mode'],
            ['voice', 'Voice AI', 'Enable speech-to-text commands'],
            ['radiology', 'Radiology AI', 'Enable report explanation and image analysis'],
            ['allowSql', 'SQL Console', 'Allow predefined read-only database queries'],
          ].map(([key, label, detail]) => (
            <button key={key} type="button" onClick={() => toggle(key as keyof typeof config)} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition hover:border-indigo-200">
              <div><p className="text-xs font-black text-slate-800">{label}</p><p className="text-[10px] text-slate-400">{detail}</p></div>
              <span className={`h-6 w-11 rounded-full p-0.5 transition ${config[key as keyof typeof config] ? 'bg-emerald-500' : 'bg-slate-300'}`}><span className={`block h-5 w-5 rounded-full bg-white shadow transition ${config[key as keyof typeof config] ? 'translate-x-5' : ''}`} /></span>
            </button>
          ))}
        </div>
      ) : null}

      {tab === 'safety' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ['readOnly', 'Read-only mode', 'Never allow AI to write clinical data'],
            ['auditLog', 'Audit logging', 'Record every AI query and response'],
            ['phiMasking', 'PHI masking', 'Mask identifiers before sending to the provider'],
            ['allowWrite', 'Write actions', 'Allow AI to create or update records (not recommended)'],
          ].map(([key, label, detail]) => (
            <button key={key} type="button" onClick={() => toggle(key as keyof typeof config)} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition hover:border-indigo-200">
              <div><p className="text-xs font-black text-slate-800">{label}</p><p className="text-[10px] text-slate-400">{detail}</p></div>
              <span className={`h-6 w-11 rounded-full p-0.5 transition ${config[key as keyof typeof config] ? 'bg-emerald-500' : 'bg-slate-300'}`}><span className={`block h-5 w-5 rounded-full bg-white shadow transition ${config[key as keyof typeof config] ? 'translate-x-5' : ''}`} /></span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  continuous: boolean
  start: () => void
  stop: () => void
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
}

export function AiVoicePage() {
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [response, setResponse] = useState('')
  const [supported, setSupported] = useState(false)
  const [recognition, setRecognition] = useState<SpeechRecognitionLike | null>(null)

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (Ctor) {
      const rec = new Ctor()
      rec.lang = 'en-IN'
      rec.interimResults = true
      rec.continuous = false
      rec.onresult = (event) => {
        const text = Array.from(event.results).map((result) => result[0]?.transcript ?? '').join(' ')
        setTranscript(text)
      }
      rec.onerror = () => setListening(false)
      rec.onend = () => setListening(false)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRecognition(rec)
      setSupported(true)
    }
  }, [])

  const start = () => {
    if (!recognition) return
    setTranscript('')
    setResponse('')
    setListening(true)
    try {
      recognition.start()
    } catch {
      setListening(false)
    }
  }

  const stop = () => {
    recognition?.stop()
    setListening(false)
  }

  const run = () => {
    const q = transcript.toLowerCase()
    if (q.includes('icu')) setResponse('ICU is at 91% occupancy with 2 beds free.')
    else if (q.includes('stock')) setResponse('Four items are below reorder level; open Inventory AI for details.')
    else if (q.includes('revenue')) setResponse('Revenue is ₹11.24Cr with a 33.5% margin.')
    else setResponse('Command received. The read-only AI assistant would answer this query in the live system.')
  }

  return (
    <div className="space-y-4">
      <AiHero icon={Mic} title="Voice AI" subtitle="Voice commands, dictation and speech-to-text for hands-free hospital workflows." tone="from-cyan-950 via-sky-950 to-slate-950" badges={['Speech-to-text', 'Read-only commands', 'Hands-free']} />
      <AiStats items={[
        { label: 'Microphone', value: supported ? 'Available' : 'Unavailable', hint: 'Browser support', icon: Mic, tone: 'from-cyan-500 to-sky-600' },
        { label: 'Language', value: 'en-IN', hint: 'Indian English', icon: Volume2, tone: 'from-indigo-500 to-violet-600' },
        { label: 'Status', value: listening ? 'Listening' : 'Idle', hint: 'Tap to start', icon: Zap, tone: 'from-emerald-500 to-teal-600' },
      ]} columns={3} />
      <div className="grid gap-4 xl:grid-cols-2">
        <AiPanel title="Voice input" icon={Mic}>
          <div className="flex flex-col items-center py-4">
            <button type="button" onClick={listening ? stop : start} disabled={!supported} className={`flex h-24 w-24 items-center justify-center rounded-full text-white shadow-lg transition ${listening ? 'animate-pulse bg-gradient-to-br from-rose-500 to-red-600' : 'bg-gradient-to-br from-cyan-500 to-indigo-600'} disabled:opacity-50`}>
              {listening ? <MicOff className="h-9 w-9" /> : <Mic className="h-9 w-9" />}
            </button>
            <p className="mt-3 text-xs font-bold text-slate-600">{supported ? (listening ? 'Listening…' : 'Tap to speak') : 'Speech recognition is not supported in this browser'}</p>
            <textarea value={transcript} onChange={(e) => setTranscript(e.target.value)} rows={3} placeholder="Transcript appears here…" className="mt-3 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs outline-none focus:border-indigo-400 focus:bg-white" />
            <button type="button" onClick={run} disabled={!transcript.trim()} className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 px-4 py-2 text-xs font-black text-white shadow disabled:opacity-50"><Sparkles className="h-3.5 w-3.5" /> Run command</button>
          </div>
        </AiPanel>
        <AiPanel title="AI response" icon={Sparkles}>
          {response ? <p className="rounded-xl bg-indigo-50 px-3 py-3 text-xs leading-relaxed text-indigo-700 ring-1 ring-inset ring-indigo-100">{response}</p> : <p className="py-8 text-center text-xs text-slate-400">Say a command like “Show ICU occupancy” or “Find low stock medicines”.</p>}
          <div className="mt-3 space-y-2">
            {['Show ICU occupancy', 'Find low stock medicines', 'Compare revenue with last month'].map((cmd) => (
              <button key={cmd} type="button" onClick={() => { setTranscript(cmd); setResponse(''); }} className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-left text-[10px] font-semibold text-slate-600 hover:bg-indigo-50">{cmd}</button>
            ))}
          </div>
        </AiPanel>
      </div>
    </div>
  )
}
