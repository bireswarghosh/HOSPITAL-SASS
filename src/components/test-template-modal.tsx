'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  X, Eye, Pencil, Save, Loader2, ExternalLink, FileCode2, AlertTriangle,
  Cloud, CloudOff, Link2, Unlink, RefreshCw,
} from 'lucide-react'

type Props = {
  testId: number
  test: string
  onClose: () => void
}

type GoogleInfo = {
  configured: boolean
  connected: boolean
  tokenExpired: boolean
  problems: string[]
  googleDocId: string | null
  googleEditorUrl: string | null
  hasHtml: boolean
}

const docShell = (body: string) => `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  html,body{margin:0;padding:12px;background:#fff}
  body{font-family:"Times New Roman",Times,serif;font-size:12pt;line-height:1.4;color:#000}
  img{max-width:100%;height:auto}
  table{max-width:100%;border-collapse:collapse}
</style></head>
<body>${body}</body></html>`

export default function TestTemplateModal({ testId, test, onClose }: Props) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [hasTemplate, setHasTemplate] = useState(false)
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [html, setHtml] = useState('')
  const [saved, setSaved] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const [google, setGoogle] = useState<GoogleInfo | null>(null)
  const [googleEditorUrl, setGoogleEditorUrl] = useState<string | null>(null)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [googleMsg, setGoogleMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [tplRes, docRes] = await Promise.all([
          fetch(`/api/tests/${testId}/template`, { cache: 'no-store' }),
          fetch(`/api/tests/${testId}/google-doc`, { cache: 'no-store' }).catch(() => null),
        ])
        if (cancelled) return
        const body = await tplRes.json().catch(() => ({}))
        if (!tplRes.ok) throw new Error(body?.message || `Failed to load (${tplRes.status})`)
        if (cancelled) return
        setHtml(body?.html ?? '')
        setHasTemplate(Boolean(body?.hasTemplate))

        if (docRes) {
          const d = await docRes.json().catch(() => null)
          if (d && !cancelled) {
            setGoogleEditorUrl(d.googleEditorUrl ?? null)
            setGoogle({
              configured: Boolean(d.google?.configured),
              connected: Boolean(d.google?.connected),
              tokenExpired: Boolean(d.google?.tokenExpired),
              problems: Array.isArray(d.google?.problems) ? d.google.problems : [],
              googleDocId: d.googleDocId ?? null,
              googleEditorUrl: d.googleEditorUrl ?? null,
              hasHtml: Boolean(d.hasHtml),
            })
          }
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load template')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [testId])

  const loadGoogle = useCallback(async () => {
    const res = await fetch(`/api/tests/${testId}/google-doc`, { cache: 'no-store' }).catch(() => null)
    if (!res) return
    const d = await res.json().catch(() => null)
    if (!d) return
    setGoogleEditorUrl(d.googleEditorUrl ?? null)
    setGoogle({
      configured: Boolean(d.google?.configured),
      connected: Boolean(d.google?.connected),
      tokenExpired: Boolean(d.google?.tokenExpired),
      problems: Array.isArray(d.google?.problems) ? d.google.problems : [],
      googleDocId: d.googleDocId ?? null,
      googleEditorUrl: d.googleEditorUrl ?? null,
      hasHtml: Boolean(d.hasHtml),
    })
  }, [testId])

  const connectGoogle = useCallback(async () => {
    setGoogleBusy(true)
    setGoogleMsg(null)
    try {
      const res = await fetch('/api/auth/google/connect', { method: 'POST' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body?.message || 'Could not start Google sign-in')
      if (body?.url) window.location.href = body.url
    } catch (e) {
      setGoogleMsg({ kind: 'error', text: e instanceof Error ? e.message : 'Could not start Google sign-in' })
      setGoogleBusy(false)
    }
  }, [])

  const disconnectGoogle = useCallback(async () => {
    setGoogleBusy(true)
    setGoogleMsg(null)
    try {
      const res = await fetch('/api/auth/google/disconnect', { method: 'POST' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body?.message || 'Disconnect failed')
      setGoogleMsg({ kind: 'ok', text: 'Google account disconnected' })
      await loadGoogle()
    } catch (e) {
      setGoogleMsg({ kind: 'error', text: e instanceof Error ? e.message : 'Disconnect failed' })
    } finally {
      setGoogleBusy(false)
    }
  }, [loadGoogle])

  /** Creates the Google Doc on demand, then opens the real editor in a new tab. */
  const openInGoogleDocs = useCallback(async () => {
    setGoogleBusy(true)
    setGoogleMsg(null)
    try {
      let url = googleEditorUrl

      if (!url) {
        const res = await fetch(`/api/tests/${testId}/google-doc`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        })
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body?.message || `Google request failed (${res.status})`)
        url = body.editorUrl ?? null
        setGoogleMsg({ kind: 'ok', text: body.created ? 'Google Doc created from this template' : 'Opened existing Google Doc' })
        await loadGoogle()
      }

      if (!url) throw new Error('Google did not return a document link')
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (e) {
      setGoogleMsg({ kind: 'error', text: e instanceof Error ? e.message : 'Google request failed' })
    } finally {
      setGoogleBusy(false)
    }
  }, [googleEditorUrl, loadGoogle, testId])

  const save = useCallback(async () => {
    setSaving(true)
    setError('')
    try {
      const res = await fetch(`/api/tests/${testId}/template`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body?.message || `Save failed (${res.status})`)
      setHasTemplate(Boolean(html.trim()))
      setMode('view')
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save template')
    } finally {
      setSaving(false)
    }
  }, [html, testId])

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <FileCode2 className="h-4 w-4 shrink-0 text-slate-500" />
            <h3 className="truncate text-sm font-semibold text-slate-800" title={test}>
              View/Edit HTML — {test}
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {hasTemplate && (
              <div className="mr-1 flex overflow-hidden rounded-lg border border-slate-300">
                <button
                  type="button"
                  onClick={() => setMode('view')}
                  className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium ${
                    mode === 'view' ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" /> View
                </button>
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className={`flex items-center gap-1 border-l border-slate-300 px-2.5 py-1.5 text-xs font-medium ${
                    mode === 'edit' ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto bg-slate-50 p-4">
          {loading ? (
            <div className="flex h-full min-h-[50vh] items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading template…
            </div>
          ) : error && !html ? (
            <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-2 text-sm text-rose-600">
              <AlertTriangle className="h-5 w-5" /> {error}
            </div>
          ) : !hasTemplate ? (
            <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
              <FileCode2 className="h-8 w-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-700">No HTML template for this test</p>
              <p className="max-w-sm text-xs text-slate-500">
                This test has no stored template. Use Edit to add one — it is stored in
                <code className="mx-1 rounded bg-slate-200 px-1">test.html_content</code>
                and used when generating reports.
              </p>
              <button
                type="button"
                onClick={() => setMode('edit')}
                className="mt-1 flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-900"
              >
                <Pencil className="h-3.5 w-3.5" /> Create template
              </button>
            </div>
          ) : mode === 'edit' ? (
            <div className="flex h-full min-h-[50vh] flex-col gap-2">
              <textarea
                ref={textareaRef}
                value={html}
                onChange={(e) => setHtml(e.target.value)}
                spellCheck={false}
                className="min-h-[46vh] w-full resize-y rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs leading-relaxed text-slate-800 focus:border-slate-500 focus:outline-none"
              />
              <p className="text-[11px] text-slate-500">
                Scripts, styles, iframes and event handlers are removed automatically when saving.
              </p>
            </div>
          ) : (
            <iframe
              title={`${test} template preview`}
              // opaque origin: the preview cannot reach this app's cookies, storage or DOM
              sandbox=""
              srcDoc={docShell(html)}
              className="h-[60vh] w-full rounded-lg border border-slate-200 bg-white"
            />
          )}
        </div>

        {error && html && (
          <div className="flex items-center gap-2 border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {error}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
          <span className="text-xs text-slate-500">
            {mode === 'edit' && html ? `${html.length.toLocaleString()} chars` : ''}
            {saved && <span className="ml-2 font-medium text-emerald-600">Saved</span>}
          </span>
          <div className="flex items-center gap-2">
            {mode === 'edit' && (
              <button
                type="button"
                onClick={save}
                disabled={saving}
                className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-900 disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Close
            </button>
          </div>
        </div>

        {/* Google Docs */}
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              {google?.connected ? (
                <Cloud className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <CloudOff className="h-4 w-4 shrink-0 text-slate-400" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-700">
                  Google Docs editor
                  {google?.connected && google.googleDocId && (
                    <span className="ml-1.5 font-normal text-slate-500">(linked)</span>
                  )}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {google?.connected
                    ? google.googleDocId
                      ? 'Opens the real Google Docs editor in a new tab.'
                      : 'No Doc linked yet - one will be created from this template.'
                    : 'Connect a Google account to create and edit this template in Google Docs.'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {google?.connected ? (
                <>
                  <button
                    type="button"
                    onClick={disconnectGoogle}
                    disabled={googleBusy}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
                  >
                    <Unlink className="h-3.5 w-3.5" /> Disconnect
                  </button>
                  <button
                    type="button"
                    onClick={openInGoogleDocs}
                    disabled={googleBusy}
                    className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {googleBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" />
                    )}
                    Open in Google Docs
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={connectGoogle}
                  disabled={googleBusy}
                  className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-900 disabled:opacity-60"
                >
                  {googleBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Connect Google
                </button>
              )}
            </div>
          </div>

          {googleMsg && (
            <p
              className={`mt-2 break-words text-[11px] ${googleMsg.kind === 'ok' ? 'text-emerald-700' : 'text-rose-600'}`}
            >
              {googleMsg.text}
            </p>
          )}
          {!google?.connected && google?.problems && google.problems.length > 0 && (
            <p className="mt-2 text-[11px] text-amber-700">{google.problems.join(' ')}</p>
          )}
        </div>
      </div>
    </div>
  )
}
