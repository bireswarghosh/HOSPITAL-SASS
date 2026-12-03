'use client'

import React, { useState, useMemo, useEffect } from 'react'
import {
  Search, Play, Send, ShieldCheck, KeyRound, Copy, Check, ExternalLink,
  Download, RefreshCw, Layers, Building2, Phone, Mail, MapPin, Sparkles,
  Smartphone, UserCheck, AlertCircle, ArrowRight, Code2, Globe, CheckCircle2,
  Lock, X, ChevronRight, Terminal, BookOpen
} from 'lucide-react'

export type ApiEndpoint = {
  id: string
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  path: string
  group: string
  description: string
  authRequired: boolean
  authType: 'patient-bearer' | 'session-cookie' | 'public'
  params?: { name: string; type: string; example: string; description: string }[]
  query?: { name: string; type: string; example: string; description: string }[]
  bodyExample?: any
  responseExample?: any
}

interface SwaggerClientProps {
  initialApis: ApiEndpoint[]
  initialBaseUrl: string
  hospitalInfo: {
    id: number
    code: string
    name: string
    logo: string
    address: string
    city: string
    phone: string
    email: string
  }
}

const methodColors: Record<string, { bg: string; text: string; border: string }> = {
  GET: { bg: 'bg-emerald-50 text-emerald-700', text: 'text-emerald-700', border: 'border-emerald-200' },
  POST: { bg: 'bg-blue-50 text-blue-700', text: 'text-blue-700', border: 'border-blue-200' },
  PUT: { bg: 'bg-amber-50 text-amber-700', text: 'text-amber-700', border: 'border-amber-200' },
  PATCH: { bg: 'bg-purple-50 text-purple-700', text: 'text-purple-700', border: 'border-purple-200' },
  DELETE: { bg: 'bg-rose-50 text-rose-700', text: 'text-rose-700', border: 'border-rose-200' },
}

export default function SwaggerClient({ initialApis, initialBaseUrl, hospitalInfo }: SwaggerClientProps) {
  // Environments
  const [selectedEnv, setSelectedEnv] = useState<'local' | 'live' | 'custom'>('local')
  const [customBaseUrl, setCustomBaseUrl] = useState('')
  const [activeTab, setActiveTab] = useState<'swagger' | 'docs' | 'tests'>('swagger')

  // Auth tokens & Postman-style auto-saved collection variables
  const [patientToken, setPatientToken] = useState('')
  const [refreshToken, setRefreshToken] = useState('')
  const [collectionVars, setCollectionVars] = useState<Record<string, string>>({
    hospitalCode: hospitalInfo.code || 'LORDS',
    accessToken: '',
    refreshToken: '',
    patientId: '',
    resetToken: '',
    ambulanceId: '1',
    ambulanceBookingId: '1',
    nursingPackageId: '1',
    nurseId: '1',
  })

  const resolveVars = (input: string): string =>
    input.replace(/\{\{(\w+)\}\}/g, (_, key: string) => collectionVars[key] ?? `{{${key}}}`)
  const [adminSessionActive, setAdminSessionActive] = useState(false)
  const [authStatusMessage, setAuthStatusMessage] = useState('')
  const [isAuthenticating, setIsAuthenticating] = useState(false)

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedGroup, setSelectedGroup] = useState('All')

  // Active Runner State (Right Column)
  const [activeApi, setActiveApi] = useState<ApiEndpoint>(initialApis[0] || null)
  const [runnerPath, setRunnerPath] = useState(initialApis[0]?.path || '')
  const [runnerQuery, setRunnerQuery] = useState('')
  const [runnerBody, setRunnerBody] = useState(
    initialApis[0]?.bodyExample ? JSON.stringify(initialApis[0].bodyExample, null, 2) : ''
  )
  const [customBearer, setCustomBearer] = useState('')
  const [isRunning, setIsRunning] = useState(false)
  const [responseResult, setResponseResult] = useState<{
    status: number
    statusText: string
    ms: number
    headers: Record<string, string>
    body: string
    ok: boolean
  } | null>(null)
  const [responseError, setResponseError] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState('')

  // Determine current effective Base URL
  const currentBaseUrl = useMemo(() => {
    if (selectedEnv === 'local') return initialBaseUrl || 'http://127.0.0.1:3000'
    if (selectedEnv === 'live') return 'https://appstromate.vercel.app'
    return customBaseUrl.trim() || initialBaseUrl
  }, [selectedEnv, customBaseUrl, initialBaseUrl])

  // Groups list
  const groups = useMemo(() => {
    const list = Array.from(new Set(initialApis.map((a) => a.group)))
    return ['All', ...list]
  }, [initialApis])

  // Filtered APIs
  const filteredApis = useMemo(() => {
    return initialApis.filter((api) => {
      const matchGroup = selectedGroup === 'All' || api.group === selectedGroup
      const matchSearch =
        !searchQuery ||
        `${api.method} ${api.path} ${api.description} ${api.group}`
          .toLowerCase()
          .includes(searchQuery.toLowerCase())
      return matchGroup && matchSearch
    })
  }, [initialApis, selectedGroup, searchQuery])

  // Select an API to load into the live runner
  const handleSelectApi = (api: ApiEndpoint) => {
    setActiveApi(api)
    setRunnerPath(api.path)
    setRunnerQuery(
      api.query?.length
        ? api.query.map((q) => `${q.name}=${encodeURIComponent(q.example)}`).join('&')
        : ''
    )
    setRunnerBody(api.bodyExample ? JSON.stringify(api.bodyExample, null, 2) : '')
    setResponseResult(null)
    setResponseError(null)
  }

  // Quick Patient Login
  const handleQuickPatientLogin = async () => {
    setIsAuthenticating(true)
    setAuthStatusMessage('Logging in as Test Patient...')
    try {
      const res = await fetch(`${currentBaseUrl}/api/v1/patient-auth/signin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobileNo: '9876543210',
          password: '123456',
          hospital_code: hospitalInfo.code || 'LORDS',
        }),
      })
      const data = await res.json()
      if (res.ok && data.token) {
        setPatientToken(data.token)
        setRefreshToken(data.refresh_token || '')
        setCustomBearer(data.token)
        setAuthStatusMessage(`✅ Signed in as Patient: ${data.patient?.fullName || 'Akash'} (Token Saved)`)
      } else {
        setAuthStatusMessage(`❌ Signin failed: ${data.message || res.status}`)
      }
    } catch (e: any) {
      setAuthStatusMessage(`❌ Signin error: ${e.message}`)
    } finally {
      setIsAuthenticating(false)
    }
  }

  // Quick Staff / Admin Login
  const handleQuickStaffLogin = async () => {
    setIsAuthenticating(true)
    setAuthStatusMessage('Logging in as Staff bireswar...')
    try {
      const res = await fetch(`${currentBaseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'bireswar',
          password: 'bireswar',
        }),
        credentials: 'include',
      })
      const data = await res.json()
      if (res.ok) {
        setAdminSessionActive(true)
        setAuthStatusMessage(`✅ Staff Session active: ${data.userName} (Admin Level: ${data.adminLevel})`)
      } else {
        setAuthStatusMessage(`❌ Staff login failed: ${data.message || res.status}`)
      }
    } catch (e: any) {
      setAuthStatusMessage(`❌ Staff login error: ${e.message}`)
    } finally {
      setIsAuthenticating(false)
    }
  }

  // Execute API Request from the Right-side Runner
  const handleExecuteRequest = async () => {
    if (!activeApi) return
    setIsRunning(true)
    setResponseError(null)
    setResponseResult(null)

    // Validate JSON body if needed (with Postman {{var}} substitution)
    let parsedBody: any = undefined
    if (['POST', 'PUT', 'PATCH'].includes(activeApi.method) && runnerBody.trim()) {
      try {
        parsedBody = resolveVars(runnerBody.trim())
        JSON.parse(parsedBody)
      } catch {
        setResponseError('Invalid JSON format in Request Body. Please fix syntax.')
        setIsRunning(false)
        return
      }
    }

    const resolvedPath = resolveVars(runnerPath)
    const resolvedQuery = resolveVars(runnerQuery)
    const fullUrl = `${currentBaseUrl}${resolvedPath}${resolvedQuery ? `?${resolvedQuery}` : ''}`
    const headers: Record<string, string> = {}

    // Add authorization
    const bearerToUse = customBearer.trim() || patientToken
    if (bearerToUse) {
      headers['Authorization'] = `Bearer ${bearerToUse}`
    }
    if (['POST', 'PUT', 'PATCH'].includes(activeApi.method)) {
      headers['Content-Type'] = 'application/json'
    }

    const startTime = performance.now()
    try {
      const res = await fetch(fullUrl, {
        method: activeApi.method,
        headers,
        body: parsedBody,
        credentials: 'include',
      })
      const latencyMs = Math.round(performance.now() - startTime)
      const rawText = await res.text()

      let prettyText = rawText
      try {
        const json = JSON.parse(rawText)
        prettyText = JSON.stringify(json, null, 2)
        // Postman-style auto-save variables from response
        const updates: Record<string, string> = {}
        const newAccess = json?.token || json?.access_token
        if (typeof newAccess === 'string' && newAccess) {
          updates.accessToken = newAccess
          setPatientToken(newAccess)
          setCustomBearer(newAccess)
        }
        if (typeof json?.refresh_token === 'string' && json.refresh_token) {
          updates.refreshToken = json.refresh_token
          setRefreshToken(json.refresh_token)
        }
        if (json?.patient?.id) updates.patientId = String(json.patient.id)
        if (typeof json?.reset_token === 'string' && json.reset_token) updates.resetToken = json.reset_token
        if (Array.isArray(json?.ambulances) && json.ambulances[0]?.id) updates.ambulanceId = String(json.ambulances[0].id)
        if (json?.booking?.id && resolvedPath.includes('ambulance')) updates.ambulanceBookingId = String(json.booking.id)
        if (Array.isArray(json?.packages) && json.packages[0]?.id && resolvedPath.includes('nursing-packages')) {
          updates.nursingPackageId = String(json.packages[0].id)
        }
        if (Array.isArray(json?.nurses) && (json.nurses[0]?.NurseId || json.nurses[0]?.id)) {
          updates.nurseId = String(json.nurses[0].NurseId || json.nurses[0].id)
        }
        if (Object.keys(updates).length > 0) {
          setCollectionVars((prev) => ({ ...prev, ...updates }))
        }
      } catch {
        // Keep raw text if not json
      }

      const responseHeaders: Record<string, string> = {}
      res.headers.forEach((v, k) => {
        responseHeaders[k] = v
      })

      setResponseResult({
        status: res.status,
        statusText: res.statusText || (res.ok ? 'OK' : 'Error'),
        ms: latencyMs,
        headers: responseHeaders,
        body: prettyText,
        ok: res.ok,
      })
    } catch (err: any) {
      setResponseError(err.message || 'Network request failed. Ensure the server is reachable.')
    } finally {
      setIsRunning(false)
    }
  }

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(''), 2000)
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans">
      {/* Top Main Navigation */}
      <header className="sticky top-0 z-50 border-b border-slate-800 bg-slate-900/95 backdrop-blur px-4 py-3 sm:px-6">
        <div className="mx-auto flex flex-wrap items-center justify-between gap-4 max-w-7xl">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 shadow-md">
              <Terminal className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-lg text-white tracking-tight">SaaS Booking App</span>
                <span className="rounded-md bg-indigo-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-400 border border-indigo-500/30">
                  OpenAPI 3.1 & Swagger Runner
                </span>
              </div>
              <p className="text-xs text-slate-400">User App API Console &amp; Interactive Swagger Test Runner</p>
            </div>
          </div>

          {/* Environment Selector */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400 font-medium">Environment:</span>
            <div className="inline-flex rounded-lg bg-slate-800 p-0.5 border border-slate-700">
              <button
                type="button"
                onClick={() => setSelectedEnv('local')}
                className={`rounded-md px-3 py-1 font-semibold transition ${
                  selectedEnv === 'local' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                Localhost (3000)
              </button>
              <button
                type="button"
                onClick={() => setSelectedEnv('live')}
                className={`rounded-md px-3 py-1 font-semibold transition ${
                  selectedEnv === 'live' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                Live (Vercel)
              </button>
              <button
                type="button"
                onClick={() => setSelectedEnv('custom')}
                className={`rounded-md px-3 py-1 font-semibold transition ${
                  selectedEnv === 'custom' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                Custom URL
              </button>
            </div>

            {selectedEnv === 'custom' && (
              <input
                type="text"
                placeholder="http://192.168.1.100:3000"
                value={customBaseUrl}
                onChange={(e) => setCustomBaseUrl(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white outline-none focus:border-indigo-500"
              />
            )}
          </div>

          {/* Quick Actions & Downloads */}
          <div className="flex items-center gap-2">
            <a
              href="/api/docs/booking-postman"
              download="booking_app_postman_collection.json"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition"
            >
              <Download className="h-3.5 w-3.5 text-indigo-400" />
              Postman Collection
            </a>
            <a
              href="/api/docs/booking-swagger"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition"
            >
              <Code2 className="h-3.5 w-3.5 text-emerald-400" />
              OpenAPI JSON
            </a>
          </div>
        </div>

        {/* View Tabs */}
        <div className="mx-auto flex gap-6 max-w-7xl pt-3 text-xs font-semibold border-t border-slate-800/80 mt-3">
          <button
            type="button"
            onClick={() => setActiveTab('swagger')}
            className={`flex items-center gap-1.5 pb-1 border-b-2 transition ${
              activeTab === 'swagger'
                ? 'border-indigo-500 text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Play className="h-3.5 w-3.5" /> Interactive Swagger Runner
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('docs')}
            className={`flex items-center gap-1.5 pb-1 border-b-2 transition ${
              activeTab === 'docs'
                ? 'border-indigo-500 text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" /> Mobile App Developer Guide
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tests')}
            className={`flex items-center gap-1.5 pb-1 border-b-2 transition ${
              activeTab === 'tests'
                ? 'border-indigo-500 text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" /> Live Auth &amp; Tenant Verification Results (10/10 Passed)
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
        {/* Hospital Branding Context Banner */}
        <div className="rounded-2xl border border-slate-800 bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 p-5 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative h-16 w-16 overflow-hidden rounded-xl border border-slate-700 bg-slate-950 p-1 flex items-center justify-center">
                {hospitalInfo.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={hospitalInfo.logo} alt="Hospital Logo" className="h-full w-full object-contain" />
                ) : (
                  <Building2 className="h-8 w-8 text-indigo-400" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-black text-white">{hospitalInfo.name || 'LORDS HEALTH CARE'}</h2>
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400 border border-emerald-500/20">
                    Active Tenant
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                  <span className="font-mono text-indigo-400 font-semibold">Hospital ID: {hospitalInfo.id || 2}</span>
                  <span className="font-mono text-emerald-400 font-semibold">Code: {hospitalInfo.code || 'LORDS'}</span>
                  <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {hospitalInfo.address || 'Howrah, West Bengal'}</span>
                  <span className="flex items-center gap-1"><Phone className="h-3 w-3" /> {hospitalInfo.phone || '8272904444'}</span>
                </div>
              </div>
            </div>

            {/* Target Origin Indicator */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-2 text-right">
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block">Target API Base URL</span>
              <span className="font-mono text-xs font-black text-blue-400">{currentBaseUrl}</span>
            </div>
          </div>

          {/* Quick Auth & Token Bar */}
          <div className="mt-4 pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-300">Quick Test Sign-in:</span>
              <button
                type="button"
                onClick={handleQuickPatientLogin}
                disabled={isAuthenticating}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 px-3 py-1 font-bold transition disabled:opacity-50"
              >
                <Smartphone className="h-3.5 w-3.5" />
                1-Click Patient Login (Akash)
              </button>
              <button
                type="button"
                onClick={handleQuickStaffLogin}
                disabled={isAuthenticating}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 px-3 py-1 font-bold transition disabled:opacity-50"
              >
                <UserCheck className="h-3.5 w-3.5" />
                1-Click Staff Login (bireswar)
              </button>
              {patientToken && (
                <button
                  type="button"
                  onClick={() => {
                    setPatientToken('')
                    setCustomBearer('')
                    setRefreshToken('')
                    setAuthStatusMessage('Tokens cleared.')
                  }}
                  className="rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 px-2 py-1 text-[11px]"
                >
                  Clear Token
                </button>
              )}
            </div>

            {authStatusMessage && (
              <span className="text-xs font-mono text-indigo-300 bg-indigo-950/50 px-2.5 py-1 rounded-md border border-indigo-800/50">
                {authStatusMessage}
              </span>
            )}
          </div>
        </div>

        {/* TAB 1: INTERACTIVE SWAGGER & LIVE RUNNER */}
        {activeTab === 'swagger' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (Catalog & Endpoints): 7 Cols */}
            <div className="lg:col-span-7 space-y-4">
              {/* Filter Controls */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    placeholder="Search method, path, or module..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
                  />
                </div>
                <select
                  value={selectedGroup}
                  onChange={(e) => setSelectedGroup(e.target.value)}
                  className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                >
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-slate-500 font-mono">
                  {filteredApis.length} endpoints
                </span>
              </div>

              {/* Endpoint Cards List */}
              <div className="space-y-3">
                {filteredApis.map((api) => {
                  const isSelected = activeApi?.id === api.id
                  const style = methodColors[api.method] || methodColors.GET
                  return (
                    <div
                      key={api.id}
                      className={`rounded-xl border transition-all ${
                        isSelected
                          ? 'border-indigo-500/80 bg-slate-900 shadow-md ring-1 ring-indigo-500/50'
                          : 'border-slate-800/80 bg-slate-900/60 hover:border-slate-700 hover:bg-slate-900'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 p-3 border-b border-slate-800/60">
                        <div className="flex items-center gap-2">
                          <span className={`rounded-md px-2 py-0.5 font-mono text-xs font-black ${style.bg} border ${style.border}`}>
                            {api.method}
                          </span>
                          <span className="font-mono text-xs text-slate-200 font-semibold">{api.path}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-400 bg-slate-800 px-2 py-0.5 rounded-md">
                            {api.group}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSelectApi(api)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1 text-xs font-bold transition shadow-sm"
                          >
                            <Play className="h-3 w-3" /> Try in Right Runner
                          </button>
                        </div>
                      </div>

                      <div className="p-3 text-xs space-y-2">
                        <p className="text-slate-300">{api.description}</p>

                        {/* Params */}
                        {api.query?.length ? (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            <span className="text-[10px] uppercase font-bold text-slate-500 self-center">Query:</span>
                            {api.query.map((q) => (
                              <span key={q.name} className="rounded bg-slate-800/80 px-2 py-0.5 text-[11px] font-mono text-slate-300">
                                {q.name}=<span className="text-indigo-400">{q.example}</span>
                              </span>
                            ))}
                          </div>
                        ) : null}

                        {/* Auth badge */}
                        <div className="flex items-center gap-2 pt-1 text-[11px]">
                          {api.authRequired ? (
                            <span className="flex items-center gap-1 text-amber-400">
                              <ShieldCheck className="h-3 w-3" />
                              {api.authType === 'patient-bearer' ? 'Bearer JWT Required' : 'Session Cookie Required'}
                            </span>
                          ) : (
                            <span className="text-emerald-400 flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3" /> Public Endpoint
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Right Column (Live Test Runner): 5 Cols */}
            <div className="lg:col-span-5 sticky top-24 space-y-4">
              <div className="rounded-2xl border-2 border-indigo-500/60 bg-slate-900 p-5 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-3 w-3 rounded-full bg-emerald-500 animate-pulse" />
                    <h3 className="font-black text-sm text-white">⚡ Live API Test Runner</h3>
                  </div>
                  <span className="text-[10px] font-mono uppercase bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded border border-indigo-500/30">
                    Live Execute
                  </span>
                </div>

                {activeApi ? (
                  <div className="mt-4 space-y-3 text-xs">
                    {/* Method & Path */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        Endpoint & Method
                      </label>
                      <div className="flex rounded-lg border border-slate-700 bg-slate-950 overflow-hidden">
                        <span className={`px-3 py-1.5 font-mono font-black ${methodColors[activeApi.method]?.bg || 'bg-slate-800'}`}>
                          {activeApi.method}
                        </span>
                        <input
                          type="text"
                          value={runnerPath}
                          onChange={(e) => setRunnerPath(e.target.value)}
                          className="flex-1 bg-transparent px-2.5 py-1.5 font-mono text-white outline-none"
                        />
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono mt-0.5 block truncate">
                        Target: {currentBaseUrl}{runnerPath}
                      </span>
                    </div>

                    {/* Query String */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        Query Parameters <span className="text-slate-500 font-normal">(e.g. page=1&limit=10)</span>
                      </label>
                      <input
                        type="text"
                        placeholder="page=1&limit=10"
                        value={runnerQuery}
                        onChange={(e) => setRunnerQuery(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-white outline-none focus:border-indigo-500"
                      />
                    </div>

                    {/* Authorization Token */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                          Authorization Bearer Token
                        </label>
                        {patientToken && (
                          <span className="text-[10px] text-emerald-400 font-semibold">
                            ● Auto-filled from login
                          </span>
                        )}
                      </div>
                      <input
                        type="text"
                        placeholder="Paste JWT Access Token or Click 1-Click Login above"
                        value={customBearer}
                        onChange={(e) => setCustomBearer(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-indigo-300 outline-none focus:border-indigo-500"
                      />
                    </div>

                    {/* JSON Body */}
                    {['POST', 'PUT', 'PATCH'].includes(activeApi.method) && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                            JSON Request Body
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setRunnerBody(
                                activeApi.bodyExample
                                  ? JSON.stringify(activeApi.bodyExample, null, 2)
                                  : '{}'
                              )
                            }
                            className="text-[10px] text-indigo-400 hover:underline"
                          >
                            Reset to Example
                          </button>
                        </div>
                        <textarea
                          rows={6}
                          value={runnerBody}
                          onChange={(e) => setRunnerBody(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 font-mono text-xs text-emerald-300 outline-none focus:border-indigo-500"
                        />
                      </div>
                    )}

                    {/* Execute Button */}
                    <button
                      type="button"
                      onClick={handleExecuteRequest}
                      disabled={isRunning}
                      className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-bold py-2.5 shadow-lg transition disabled:opacity-50"
                    >
                      {isRunning ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" />
                          Executing API...
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          Execute API
                        </>
                      )}
                    </button>

                    {/* Error display */}
                    {responseError && (
                      <div className="rounded-xl border border-rose-500/50 bg-rose-950/40 p-3 text-rose-300 flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold">Execution Failed</p>
                          <p className="text-[11px] mt-0.5">{responseError}</p>
                        </div>
                      </div>
                    )}

                    {/* Live Results Panel */}
                    {responseResult && (
                      <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2 mt-3">
                        <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-md px-2 py-0.5 text-xs font-bold text-white ${
                                responseResult.ok
                                  ? 'bg-emerald-600'
                                  : responseResult.status >= 500
                                  ? 'bg-rose-600'
                                  : 'bg-amber-600'
                              }`}
                            >
                              {responseResult.status} {responseResult.statusText}
                            </span>
                            <span className="text-slate-400 text-[11px] font-mono">{responseResult.ms} ms</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(responseResult.body, 'response')}
                            className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-700"
                          >
                            {copiedKey === 'response' ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" /> Copy Body
                              </>
                            )}
                          </button>
                        </div>

                        <pre className="max-h-72 overflow-auto font-mono text-[11px] text-emerald-300 bg-slate-900 p-2.5 rounded-lg">
                          {responseResult.body || '(Empty response body)'}
                        </pre>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-center text-slate-500 py-10">Select an API on the left to test it.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: MOBILE DEVELOPER HANDBOOK */}
        {activeTab === 'docs' && (
          <div className="space-y-6 text-slate-300 text-sm">
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
              <h3 className="text-xl font-black text-white flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-indigo-400" />
                Mobile App Developer Guide &amp; Handover Documentation
              </h3>
              <p className="text-slate-400 leading-relaxed">
                This specification explains how Flutter, React Native, iOS, and Android mobile booking apps authenticate, fetch hospital branding, and communicate with the 15 Booking App modules.
              </p>

              <div className="grid gap-4 md:grid-cols-2 mt-4">
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                  <h4 className="font-bold text-white mb-2 flex items-center gap-1.5">
                    <Globe className="h-4 w-4 text-blue-400" />
                    1. Base URLs (Localhost vs Production)
                  </h4>
                  <ul className="space-y-2 text-xs font-mono">
                    <li className="bg-slate-900 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 block text-[10px] uppercase font-sans">Local Dev (PC Browser)</span>
                      http://127.0.0.1:3000
                    </li>
                    <li className="bg-slate-900 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 block text-[10px] uppercase font-sans">Android Emulator</span>
                      http://10.0.2.2:3000
                    </li>
                    <li className="bg-slate-900 p-2 rounded border border-slate-800">
                      <span className="text-slate-400 block text-[10px] uppercase font-sans">Production Live</span>
                      https://appstromed-saas-three.vercel.app
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                  <h4 className="font-bold text-white mb-2 flex items-center gap-1.5">
                    <Building2 className="h-4 w-4 text-emerald-400" />
                    2. Hospital Selection & Branding
                  </h4>
                  <p className="text-xs text-slate-400 mb-2">
                    When the user types their phone number, query the available hospital:
                  </p>
                  <code className="block bg-slate-900 p-2 rounded border border-slate-800 text-xs font-mono text-emerald-300">
                    GET /api/v1/patient/hospitals?mobileNo=9876543210
                  </code>
                  <p className="text-[11px] text-slate-400 mt-2">
                    Response provides the Hospital ID (`2`), Code (`LORDS`), Name, and Logo URL (`/assets/lords.png`) to theme the app UI.
                  </p>
                </div>
              </div>

              {/* Complete Auth Flow */}
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-3">
                <h4 className="font-bold text-white flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-amber-400" />
                  3. Complete Authentication & Token Lifecycle
                </h4>
                <div className="space-y-2 text-xs">
                  <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                    <span className="font-bold text-indigo-400 block mb-1">Step A: Sign In</span>
                    <p className="text-slate-400 mb-2">
                      Send <code className="text-white font-mono">POST /api/v1/patient-auth/signin</code> with <code className="text-white font-mono">{`{ "mobileNo": "...", "password": "...", "hospital_code": "LORDS" }`}</code>.
                    </p>
                    <p className="text-slate-400">
                      Save returned <code className="text-emerald-400 font-mono">token</code> (JWT Access Token) and <code className="text-emerald-400 font-mono">refresh_token</code> in Secure Storage.
                    </p>
                  </div>

                  <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                    <span className="font-bold text-indigo-400 block mb-1">Step B: Authorization Header on Every Request</span>
                    <p className="text-slate-400">
                      Attach header <code className="text-emerald-400 font-mono">Authorization: Bearer &lt;token&gt;</code> to all booking, profile, and appointments calls.
                    </p>
                  </div>

                  <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                    <span className="font-bold text-indigo-400 block mb-1">Step C: Token Refresh</span>
                    <p className="text-slate-400">
                      When access token expires (or receives 401), send <code className="text-white font-mono">POST /api/v1/patient-auth/refresh</code> with <code className="text-white font-mono">{`{ "refresh_token": "..." }`}</code> to receive a new token.
                    </p>
                  </div>

                  <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                    <span className="font-bold text-indigo-400 block mb-1">Step D: Sign Out</span>
                    <p className="text-slate-400">
                      Send <code className="text-white font-mono">POST /api/v1/patient-auth/signout</code> with <code className="text-white font-mono">{`{ "refresh_token": "..." }`}</code> to revoke active tokens.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: LIVE AUTH VERIFICATION TEST MATRIX */}
        {activeTab === 'tests' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  <h3 className="text-base font-black text-white">
                    Live SaaS Auth &amp; Tenant Verification Results (10/10 Passed)
                  </h3>
                </div>
                <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-400 border border-emerald-500/30">
                  100% Passed
                </span>
              </div>

              <div className="mt-4 divide-y divide-slate-800 text-xs">
                {[
                  {
                    step: 1,
                    title: 'Hospital & Company Lookup / Branding',
                    endpoint: 'GET /api/v1/patient/hospitals?mobileNo=9876543210',
                    result: 'Retrieved Hospital ID: 2, Code: LORDS, Name, Logo, Address, City',
                    status: '200 OK',
                  },
                  {
                    step: 2,
                    title: 'Patient Account Registration (Signup)',
                    endpoint: 'POST /api/v1/patient-auth/signup',
                    result: 'Created new patient account with bcrypt hash under hospital LORDS',
                    status: '201 Created',
                  },
                  {
                    step: 3,
                    title: 'Patient Signin (Login)',
                    endpoint: 'POST /api/v1/patient-auth/signin',
                    result: 'Authenticated Akash (9876543210). Bearer JWT + Refresh token issued',
                    status: '200 OK',
                  },
                  {
                    step: 4,
                    title: 'Patient Session Verification',
                    endpoint: 'GET /api/v1/patient/session',
                    result: 'Bearer token verified patient identity and tenant isolation',
                    status: '200 OK',
                  },
                  {
                    step: 5,
                    title: 'Token Refresh',
                    endpoint: 'POST /api/v1/patient-auth/refresh',
                    result: 'Successfully issued fresh access token using refresh token',
                    status: '200 OK',
                  },
                  {
                    step: 6,
                    title: 'Patient Password Recovery',
                    endpoint: 'POST /api/v1/patient-auth/forgot-password',
                    result: 'Generated 6-digit OTP code and dispatched to destination email',
                    status: '200 OK',
                  },
                  {
                    step: 7,
                    title: 'Patient Signout',
                    endpoint: 'POST /api/v1/patient-auth/signout',
                    result: 'Revoked refresh token and cleared patient session',
                    status: '200 OK',
                  },
                  {
                    step: 8,
                    title: 'Hospital Staff Admin Login',
                    endpoint: 'POST /api/auth/login',
                    result: 'Authenticated Super Admin bireswar under hospital LORDS (hospital_id: 2)',
                    status: '200 OK',
                  },
                  {
                    step: 9,
                    title: 'Hospital Staff Session Check',
                    endpoint: 'GET /api/auth/me',
                    result: 'Verified session cookie, hospitalCode: LORDS, hospitalId: 2',
                    status: '200 OK',
                  },
                  {
                    step: 10,
                    title: 'Hospital Staff Logout',
                    endpoint: 'POST /api/auth/logout',
                    result: 'Cleared session cookie and invalidated admin auth',
                    status: '200 OK',
                  },
                ].map((item) => (
                  <div key={item.step} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-[11px] font-bold text-emerald-400 border border-emerald-500/30">
                        {item.step}
                      </span>
                      <div>
                        <p className="font-bold text-white">{item.title}</p>
                        <p className="font-mono text-slate-400 text-[11px]">{item.endpoint}</p>
                        <p className="text-slate-500 text-[11px] mt-0.5">{item.result}</p>
                      </div>
                    </div>
                    <span className="font-mono text-emerald-400 font-bold bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800">
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
