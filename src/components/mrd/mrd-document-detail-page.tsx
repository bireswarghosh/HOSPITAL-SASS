'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  ArrowLeft,
  Bot,
  Download,
  Eye,
  FileText,
  Fingerprint,
  FolderHeart,
  History,
  Link2,
  Loader2,
  MessageSquare,
  Minus,
  Plus,
  RotateCcw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react'
import MrdSecurePreview from '@/components/mrd/mrd-secure-preview'

type Detail = {
  id: number
  document_no: string
  name: string
  description: string | null
  category_id: number | null
  patient_registration_id: string | null
  admission_id: string | null
  case_id: string | null
  expires_at: string | null
  legal_hold: boolean
  restricted: boolean
  archived: boolean
  watermark_enabled: boolean
  extracted_text: string | null
  text_extraction_status: string
  text_extracted_at: string | null
  ai_summary: string | null
  ai_summary_at: string | null
  created_by: number
  created_by_name: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
  category: { id: number; title: string } | null
  subcategory: { id: number; title: string } | null
  stage: { id: number; title: string; color: string } | null
  folder: { id: number; name: string } | null
  tagNames: { id: number; title: string }[]
  canEdit: boolean
  canDelete: boolean
  canShare?: boolean
  canPreview?: boolean
  canDownload?: boolean
  canAi?: boolean
  versions: { id: number; version_no: number; note: string | null; current: boolean; created_by: number; uploaded_by_name?: string | null; created_at: string }[]
  files: { id: number; version_id: number; original_name: string; mime_type: string; size_bytes: number; sha256: string; uploaded_by?: number; uploaded_by_name?: string | null; created_at: string }[]
  comments: { id: number; user_id: number; user_name: string | null; body: string; created_at: string }[]
  audit: {
    id: number
    action: string
    description: string | null
    actor_id?: number | null
    actor_name: string | null
    ip?: string | null
    user_agent?: string | null
    hash?: string | null
    prev_hash?: string | null
    created_at: string
  }[]
}

type ShareRow = { id: number; user_id: number; user_name: string; start_date: string | null; end_date: string | null }
type LinkRow = { id: number; token: string; allow_download: boolean; max_views: number | null; view_count: number; expires_at: string | null; revoked_at: string | null; has_password: boolean; created_at: string }
type UserRow = { id: number; name: string; role: string }

function formatBytes(bytes: number) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index += 1 }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`
}

const inputClass = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'

function auditLabel(action: string): string {
  return action
    .replace(/^document[._-]/i, '')
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function auditTone(action: string) {
  const value = action.toLowerCase()
  if (value.includes('delete') || value.includes('trash')) {
    return { iconBg: 'bg-rose-100 text-rose-700 ring-rose-200', badge: 'bg-rose-50 text-rose-700 ring-rose-200', line: 'bg-rose-400' }
  }
  if (value.includes('download')) {
    return { iconBg: 'bg-sky-100 text-sky-700 ring-sky-200', badge: 'bg-sky-50 text-sky-700 ring-sky-200', line: 'bg-sky-400' }
  }
  if (value.includes('preview')) {
    return { iconBg: 'bg-cyan-100 text-cyan-700 ring-cyan-200', badge: 'bg-cyan-50 text-cyan-700 ring-cyan-200', line: 'bg-cyan-400' }
  }
  if (value.includes('version') || value.includes('upload')) {
    return { iconBg: 'bg-indigo-100 text-indigo-700 ring-indigo-200', badge: 'bg-indigo-50 text-indigo-700 ring-indigo-200', line: 'bg-indigo-400' }
  }
  if (value.includes('share') || value.includes('link')) {
    return { iconBg: 'bg-emerald-100 text-emerald-700 ring-emerald-200', badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200', line: 'bg-emerald-400' }
  }
  if (value.includes('comment')) {
    return { iconBg: 'bg-violet-100 text-violet-700 ring-violet-200', badge: 'bg-violet-50 text-violet-700 ring-violet-200', line: 'bg-violet-400' }
  }
  if (value.includes('sign')) {
    return { iconBg: 'bg-amber-100 text-amber-700 ring-amber-200', badge: 'bg-amber-50 text-amber-700 ring-amber-200', line: 'bg-amber-400' }
  }
  if (value.includes('archive') || value.includes('restore')) {
    return { iconBg: 'bg-orange-100 text-orange-700 ring-orange-200', badge: 'bg-orange-50 text-orange-700 ring-orange-200', line: 'bg-orange-400' }
  }
  return { iconBg: 'bg-slate-100 text-slate-600 ring-slate-200', badge: 'bg-slate-50 text-slate-600 ring-slate-200', line: 'bg-slate-300' }
}

function AuditActionIcon({ action }: { action: string }) {
  const value = action.toLowerCase()
  if (value.includes('delete') || value.includes('trash')) return <Trash2 className="h-3.5 w-3.5" />
  if (value.includes('download')) return <Download className="h-3.5 w-3.5" />
  if (value.includes('preview')) return <Eye className="h-3.5 w-3.5" />
  if (value.includes('version') || value.includes('upload')) return <Upload className="h-3.5 w-3.5" />
  if (value.includes('share') || value.includes('link')) return <Share2 className="h-3.5 w-3.5" />
  if (value.includes('comment')) return <MessageSquare className="h-3.5 w-3.5" />
  if (value.includes('sign')) return <ShieldCheck className="h-3.5 w-3.5" />
  if (value.includes('archive') || value.includes('restore')) return <FolderHeart className="h-3.5 w-3.5" />
  if (value.includes('create')) return <FileText className="h-3.5 w-3.5" />
  return <Activity className="h-3.5 w-3.5" />
}

function timeAgo(value: string): string {
  const date = new Date(value)
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return date.toLocaleDateString('en-IN')
}

function initialsOf(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'SY'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export default function MrdDocumentDetailPage({ documentId }: { documentId: number }) {
  const [detail, setDetail] = useState<Detail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [comment, setComment] = useState('')
  const [postingComment, setPostingComment] = useState(false)
  const [showVersion, setShowVersion] = useState(false)
  const [versionNote, setVersionNote] = useState('')
  const [versionFiles, setVersionFiles] = useState<File[]>([])
  const [uploadingVersion, setUploadingVersion] = useState(false)
  const [showShare, setShowShare] = useState(false)
  const [shares, setShares] = useState<ShareRow[]>([])
  const [links, setLinks] = useState<LinkRow[]>([])
  const [users, setUsers] = useState<UserRow[]>([])
  const [shareUserId, setShareUserId] = useState('')
  const [shareStart, setShareStart] = useState('')
  const [shareEnd, setShareEnd] = useState('')
  const [linkPassword, setLinkPassword] = useState('')
  const [linkEmail, setLinkEmail] = useState('')
  const [linkExpires, setLinkExpires] = useState('')
  const [linkMaxViews, setLinkMaxViews] = useState('')
  const [linkAllowDownload, setLinkAllowDownload] = useState(true)
  const [createdLink, setCreatedLink] = useState('')
  const [sharingBusy, setSharingBusy] = useState(false)
  const [showAi, setShowAi] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiSummary, setAiSummary] = useState('')
  const [aiUsed, setAiUsed] = useState<boolean | null>(null)
  const [extracting, setExtracting] = useState(false)
  const [previewFile, setPreviewFile] = useState<{ id: number; name: string; mime: string } | null>(null)
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [previewZoom, setPreviewZoom] = useState(1)
  const [previewWatermark, setPreviewWatermark] = useState(true)
  const [hospitalName, setHospitalName] = useState('HOSPITAL')
  const [downloadFile, setDownloadFile] = useState<Detail['files'][number] | null>(null)
  const [downloadCode, setDownloadCode] = useState('')
  const [downloadBusy, setDownloadBusy] = useState(false)
  const [downloadError, setDownloadError] = useState('')
  const [downloadNotice, setDownloadNotice] = useState('')
  const [downloadWatermark, setDownloadWatermark] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/mrd/documents/${documentId}`, { cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not load document')
      setDetail(json.data as Detail)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load document')
    } finally {
      setLoading(false)
    }
  }, [documentId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  useEffect(() => {
    fetch('/api/hospital-settings', { cache: 'no-store' })
      .then((response) => response.json())
      .then((json) => {
        const name = json?.data?.hospitalName
        if (typeof name === 'string' && name.trim()) setHospitalName(name.trim())
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const closePreview = useCallback(() => {
    setPreviewFile(null)
    setPreviewBlob(null)
    setPreviewError('')
    setPreviewLoading(false)
    setPreviewZoom(1)
    setPreviewWatermark(true)
  }, [])

  // While the in-page viewer is open, keep the document behind it fixed and
  // make casual URL/devtools shortcuts less useful. This is a deterrent, not a
  // security boundary: a determined user still controls their own browser.
  useEffect(() => {
    if (!previewFile) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const blockShortcut = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      const devtools =
        event.key === 'F12' ||
        (event.ctrlKey && event.shiftKey && ['i', 'j', 'c', 'k'].includes(key)) ||
        (event.metaKey && event.altKey && ['i', 'j', 'c'].includes(key)) ||
        ((event.ctrlKey || event.metaKey) && ['u', 's', 'p'].includes(key))
      if (devtools) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        closePreview()
      }
    }
    const blockContextMenu = (event: MouseEvent) => event.preventDefault()

    window.addEventListener('keydown', blockShortcut, true)
    document.addEventListener('contextmenu', blockContextMenu, true)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', blockShortcut, true)
      document.removeEventListener('contextmenu', blockContextMenu, true)
    }
  }, [previewFile, closePreview])

  const loadSharing = async () => {
    const [shareResponse, linkResponse, lookupResponse] = await Promise.all([
      fetch(`/api/mrd/documents/${documentId}/shares`, { cache: 'no-store' }),
      fetch(`/api/mrd/documents/${documentId}/share-links`, { cache: 'no-store' }),
      fetch('/api/mrd/lookups', { cache: 'no-store' }),
    ])
    const shareJson = await shareResponse.json()
    const linkJson = await linkResponse.json()
    const lookupJson = await lookupResponse.json()
    if (shareJson.success) setShares(shareJson.data)
    if (linkJson.success) setLinks(linkJson.data)
    if (lookupJson.success) setUsers(lookupJson.data.users)
  }

  const openShare = () => {
    setShowShare(true)
    setCreatedLink('')
    void loadSharing()
  }

  const postComment = async () => {
    const text = comment.trim()
    if (!text) return
    setPostingComment(true)
    try {
      const response = await fetch(`/api/mrd/documents/${documentId}/comments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ body: text }),
      })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not add comment')
      setComment('')
      setToast('Comment added.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add comment')
    } finally {
      setPostingComment(false)
    }
  }

  const uploadVersion = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!versionFiles.length) { setError('Choose at least one file'); return }
    setUploadingVersion(true)
    try {
      const data = new FormData()
      data.append('note', versionNote)
      for (const file of versionFiles) data.append('files', file)
      const response = await fetch(`/api/mrd/documents/${documentId}/versions`, { method: 'POST', body: data })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not upload version')
      setShowVersion(false)
      setVersionNote('')
      setVersionFiles([])
      setToast('New version uploaded.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload version')
    } finally {
      setUploadingVersion(false)
    }
  }

  const restoreVersion = async (versionId: number) => {
    const response = await fetch(`/api/mrd/documents/${documentId}/versions/${versionId}`, { method: 'PUT' })
    const json = await response.json()
    if (!response.ok || !json.success) { setError(json.message ?? 'Could not restore version'); return }
    setToast(json.message)
    await load()
  }

  const addShare = async () => {
    if (!shareUserId) return
    setSharingBusy(true)
    try {
      const response = await fetch(`/api/mrd/documents/${documentId}/shares`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user_id: shareUserId, start_date: shareStart, end_date: shareEnd }) })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not share')
      setShareUserId('')
      setShareStart('')
      setShareEnd('')
      setToast('Document shared.')
      await loadSharing()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not share') } finally { setSharingBusy(false) }
  }

  const revokeShare = async (shareId: number) => {
    const response = await fetch(`/api/mrd/documents/${documentId}/shares?shareId=${shareId}`, { method: 'DELETE' })
    const json = await response.json()
    if (!response.ok || !json.success) { setError(json.message ?? 'Could not revoke share'); return }
    setToast(json.message)
    await loadSharing()
  }

  const createLink = async () => {
    setSharingBusy(true)
    try {
      const response = await fetch(`/api/mrd/documents/${documentId}/share-links`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: linkPassword, email: linkEmail, expires_at: linkExpires, max_views: linkMaxViews, allow_download: linkAllowDownload }),
      })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not create link')
      setCreatedLink(json.data.url)
      setLinkPassword('')
      setLinkEmail('')
      setLinkExpires('')
      setLinkMaxViews('')
      setToast(json.data.email && !json.data.email.ok ? 'Link created, but email was not sent. Copy the link instead.' : json.message)
      await loadSharing()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create link') } finally { setSharingBusy(false) }
  }

  const revokeLink = async (linkId: number) => {
    const response = await fetch(`/api/mrd/documents/${documentId}/share-links?linkId=${linkId}`, { method: 'DELETE' })
    const json = await response.json()
    if (!response.ok || !json.success) { setError(json.message ?? 'Could not revoke link'); return }
    setToast(json.message)
    await loadSharing()
  }

  const openAi = async () => {
    setShowAi(true)
    setAiUsed(null)
    setAiSummary(detail?.ai_summary ?? '')
    setAiBusy(true)
    try {
      const response = await fetch(`/api/mrd/documents/${documentId}/ai`, { method: 'POST' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not generate summary')
      setAiSummary(json.data.summary)
      setAiUsed(Boolean(json.data.aiUsed))
      setDetail((current) => current ? { ...current, ai_summary: json.data.summary, ai_summary_at: new Date().toISOString() } : current)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate summary')
    } finally {
      setAiBusy(false)
    }
  }

  const extractText = async () => {
    setExtracting(true)
    setError('')
    try {
      const response = await fetch(`/api/mrd/documents/${documentId}/extract`, { method: 'POST' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not extract text')
      setToast(json.message)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not extract text')
    } finally {
      setExtracting(false)
    }
  }

  const secureAction = async (payload: Record<string, unknown>) => {
    const response = await fetch(`/api/mrd/documents/${documentId}/download`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = await response.json().catch(() => ({}))
    if (!response.ok || !json.success) throw new Error(json.message ?? 'Secure access request failed')
    return json as { token?: string; message?: string; devCode?: string; push?: boolean; email?: boolean }
  }

  const fetchSecureBlob = async (
    file: { id: number },
    token: string,
    watermark: boolean
  ) => {
    const response = await fetch(
      `/api/mrd/documents/${documentId}/download?fileId=${file.id}&token=${encodeURIComponent(token)}&watermark=${watermark ? '1' : '0'}&inline=1`,
      { cache: 'no-store' }
    )
    if (!response.ok) {
      const json = await response.json().catch(() => ({}))
      throw new Error(json.message ?? 'Secure file link expired')
    }
    return response.blob()
  }

  const loadPreviewBlob = async (file: { id: number }, watermark: boolean) => {
    setPreviewLoading(true)
    setPreviewError('')
    try {
      const issued = await secureAction({ action: 'preview-token', fileId: file.id })
      if (!issued.token) throw new Error('Could not create a secure preview token')
      setPreviewBlob(await fetchSecureBlob(file, issued.token, watermark))
    } catch (err) {
      setPreviewBlob(null)
      setPreviewError(err instanceof Error ? err.message : 'Could not load this file')
    } finally {
      setPreviewLoading(false)
    }
  }

  const openPreview = async (file: Detail['files'][number]) => {
    setPreviewFile({ id: file.id, name: file.original_name, mime: file.mime_type })
    setPreviewBlob(null)
    setPreviewZoom(1)
    setPreviewWatermark(true)
    await loadPreviewBlob(file, true)
  }

  const togglePreviewWatermark = () => {
    const next = !previewWatermark
    setPreviewWatermark(next)
    if (previewFile) void loadPreviewBlob(previewFile, next)
  }

  const requestDownloadCode = async (file: Detail['files'][number]) => {
    setDownloadFile(file)
    setDownloadCode('')
    setDownloadError('')
    setDownloadNotice('')
    setDownloadWatermark(true)
    setDownloadBusy(true)
    try {
      const json = await secureAction({ action: 'request-code', fileId: file.id })
      setDownloadNotice(
        json.message ??
          'Verification code sent to the hospital owner. Ask the owner for the six-digit code.'
      )
      if (json.devCode) setDownloadCode(json.devCode)
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Could not send the verification code')
    } finally {
      setDownloadBusy(false)
    }
  }

  const verifyAndDownload = async () => {
    if (!downloadFile) return
    const code = downloadCode.replace(/\D/g, '')
    if (code.length !== 6) {
      setDownloadError('Enter the six-digit code from the hospital owner')
      return
    }
    setDownloadBusy(true)
    setDownloadError('')
    try {
      const verified = await secureAction({ action: 'verify', fileId: downloadFile.id, code })
      if (!verified.token) throw new Error('Could not verify the code')
      const blob = await fetchSecureBlob(downloadFile, verified.token, downloadWatermark)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = downloadFile.original_name
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      setDownloadFile(null)
      setDownloadCode('')
      setDownloadNotice('')
      setToast('Download verified and started.')
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Could not download this file')
    } finally {
      setDownloadBusy(false)
    }
  }

  const closeDownload = () => {
    if (downloadBusy) return
    setDownloadFile(null)
    setDownloadCode('')
    setDownloadError('')
    setDownloadNotice('')
  }

  if (loading) return <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading document…</div>
  if (error && !detail) return <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error} <Link href="/mrd/documents" className="ml-2 font-bold underline">Back to documents</Link></div>
  if (!detail) return null

  return (
    <div className="space-y-5">
      {toast ? <div className="fixed right-4 top-4 z-50 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-xl">{toast}</div> : null}

      <div className="relative overflow-hidden rounded-3xl bg-[#0b1026] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="absolute right-[-4rem] top-[-6rem] h-72 w-72 rounded-full bg-indigo-500/30 blur-3xl" />
          <div className="absolute bottom-[-7rem] left-[30%] h-64 w-64 rounded-full bg-cyan-500/25 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-blue-600 to-cyan-400 shadow-lg shadow-indigo-500/40">
              <FileText className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <Link href="/mrd/documents" className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-200 transition hover:text-white">
                <ArrowLeft className="h-3 w-3" /> All documents
              </Link>
              <h1 className="mt-1 text-xl font-black tracking-tight sm:text-2xl">{detail.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-white ring-1 ring-white/15">{detail.document_no}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1 text-slate-300 ring-1 ring-white/10">
                  <Users className="h-3 w-3 text-cyan-300" /> {detail.created_by_name ?? 'Unknown creator'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1 text-slate-300 ring-1 ring-white/10">
                  <History className="h-3 w-3 text-indigo-300" /> {new Date(detail.created_at).toLocaleDateString('en-IN')}
                </span>
                {detail.category ? <span className="rounded-full bg-cyan-400/15 px-2.5 py-1 text-cyan-100 ring-1 ring-cyan-300/25">{detail.category.title}</span> : null}
                {detail.restricted ? <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-amber-100 ring-1 ring-amber-300/30"><ShieldAlert className="mr-1 inline h-3 w-3" /> Restricted</span> : null}
                {detail.archived ? <span className="rounded-full bg-white/10 px-2.5 py-1 text-slate-200 ring-1 ring-white/15">Archived</span> : null}
                {detail.stage ? <span className="rounded-full px-2.5 py-1 font-black text-white shadow-sm" style={{ backgroundColor: detail.stage.color }}>{detail.stage.title}</span> : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {detail.canAi !== false ? <button type="button" onClick={() => void openAi()} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-[10px] font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20"><Sparkles className="h-3.5 w-3.5 text-cyan-300" /> AI Summary</button> : null}
            {detail.canEdit ? <button type="button" onClick={() => setShowVersion(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-[10px] font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20"><Upload className="h-3.5 w-3.5 text-indigo-300" /> New Version</button> : null}
            {detail.canEdit && detail.canShare !== false ? <button type="button" onClick={openShare} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-[10px] font-black text-indigo-900 shadow-lg shadow-black/20 transition hover:bg-cyan-50"><Share2 className="h-3.5 w-3.5" /> Share</button> : null}
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: 'Files', value: detail.files.length, icon: FileText, tone: 'from-sky-500 to-blue-500' },
            { label: 'Versions', value: detail.versions.length, icon: History, tone: 'from-indigo-500 to-violet-500' },
            { label: 'Comments', value: detail.comments.length, icon: MessageSquare, tone: 'from-violet-500 to-fuchsia-500' },
            { label: 'Audit events', value: detail.audit.length, icon: Activity, tone: 'from-emerald-500 to-teal-500' },
          ].map((stat) => (
            <div key={stat.label} className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2.5 backdrop-blur">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${stat.tone} text-white shadow`}>
                <stat.icon className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-lg leading-none font-black tabular-nums">{stat.value}</span>
                <span className="mt-1 block text-[9px] font-black uppercase tracking-[0.14em] text-slate-300">{stat.label}</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div> : null}

      <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-indigo-50/50 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/20">
                <FolderHeart className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-black text-slate-900">Documents</h2>
                <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  Files stored against this record
                </p>
              </div>
              <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-black text-slate-600 ring-1 ring-slate-200">
                {detail.files.length} file{detail.files.length === 1 ? '' : 's'}
              </span>
              {detail.canEdit ? <button type="button" onClick={() => setShowVersion(true)} className="rounded-full bg-indigo-600 px-3 py-1 text-[10px] font-black text-white shadow-sm hover:bg-indigo-700">+ New version</button> : null}
            </div>
            <div className="p-3">
              {detail.files.length ? (
                <div className="space-y-2">
                  {detail.files.map((file) => {
                    const canPreview = (file.mime_type.startsWith('image/') || file.mime_type === 'application/pdf') && detail.canPreview !== false
                    const isPdf = file.mime_type === 'application/pdf' || file.original_name.toLowerCase().endsWith('.pdf')
                    return (
                      <div key={file.id} className="group flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-100 bg-white px-3 py-2.5 shadow-sm transition hover:border-indigo-200 hover:shadow-md">
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${isPdf ? 'bg-rose-50 text-rose-600 ring-rose-100' : 'bg-sky-50 text-sky-600 ring-sky-100'} ring-1`}>
                          <FileText className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-black text-slate-800">{file.original_name}</p>
                          <p className="text-[10px] text-slate-500">{formatBytes(file.size_bytes)} · {file.mime_type} · SHA-256 {file.sha256.slice(0, 12)}…{detail.watermark_enabled && isPdf ? ' · watermarked' : ''}</p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-1 text-[10px] font-bold text-indigo-700 ring-1 ring-inset ring-indigo-100" title={`Uploaded by ${file.uploaded_by_name ?? 'Unknown user'}`}>
                          <Users className="h-3 w-3" /> Uploaded by {file.uploaded_by_name ?? 'Unknown user'}
                        </span>
                        {file.version_id === detail.versions.find((version) => version.current)?.id ? (
                          <span className="inline-flex items-center rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-black uppercase tracking-wide text-white shadow-sm">
                            New
                          </span>
                        ) : null}
                        {canPreview ? <button type="button" onClick={() => void openPreview(file)} className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[10px] font-bold text-indigo-700 ring-1 ring-indigo-100 transition hover:bg-indigo-50"><Eye className="h-3.5 w-3.5" /> Preview</button> : null}
                        {detail.canDownload !== false ? <button type="button" onClick={() => void requestDownloadCode(file)} className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[10px] font-bold text-white shadow-sm transition hover:bg-indigo-700"><Download className="h-3.5 w-3.5" /> Download</button> : null}
                      </div>
                    )
                  })}
                </div>
              ) : <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-[11px] font-semibold text-slate-400">No files attached.</p>}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-violet-50/50 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-md shadow-violet-500/20">
                <History className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-black text-slate-900">Version History</h2>
                <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Newest upload first</p>
              </div>
              <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-black text-slate-600 ring-1 ring-slate-200">
                v{detail.versions[0]?.version_no ?? 0}
              </span>
            </div>
            <div className="space-y-2 p-3">
              {detail.versions.map((version) => (
                <div key={version.id} className={`rounded-xl px-3 py-2.5 text-[10px] shadow-sm transition ${version.current ? 'border border-emerald-200 bg-gradient-to-r from-emerald-50 to-white' : 'border border-slate-100 bg-slate-50/70 hover:bg-white'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className={`flex h-7 w-7 items-center justify-center rounded-lg text-[10px] font-black ${version.current ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>v{version.version_no}</span>
                      <span className={`rounded px-1.5 py-0.5 font-black uppercase tracking-wide ${version.current ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'}`}>{version.current ? 'New' : 'Previous'}</span>
                      <span className="truncate font-semibold text-slate-600">{version.note ?? 'No note'}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-slate-500">
                      <span className="font-semibold text-indigo-700">Uploaded by {version.uploaded_by_name ?? 'Unknown user'}</span>
                      <span className="text-slate-400">{new Date(version.created_at).toLocaleString('en-IN')}</span>
                      {detail.canEdit && !version.current ? <button type="button" onClick={() => void restoreVersion(version.id)} className="rounded-lg border border-slate-200 bg-white p-1 text-slate-400 hover:border-indigo-200 hover:text-indigo-600" title="Restore version"><RotateCcw className="h-3.5 w-3.5" /></button> : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-fuchsia-50/50 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500 to-violet-600 text-white shadow-md shadow-fuchsia-500/20">
                <MessageSquare className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-black text-slate-900">Comments</h2>
                <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Team discussion</p>
              </div>
              <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-black text-slate-600 ring-1 ring-slate-200">{detail.comments.length}</span>
            </div>
            <div className="space-y-2 p-3">
              {detail.comments.length ? detail.comments.map((row) => (
                <div key={row.id} className="flex gap-2">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-[8px] font-black text-white">
                    {initialsOf(row.user_name)}
                  </span>
                  <div className="min-w-0 flex-1 rounded-xl rounded-tl-sm border border-slate-100 bg-slate-50 px-3 py-2">
                    <p className="text-[10px] font-bold text-slate-700">{row.user_name ?? 'User'} <span className="font-normal text-slate-400">· {new Date(row.created_at).toLocaleString('en-IN')}</span></p>
                    <p className="mt-0.5 text-[11px] text-slate-600">{row.body}</p>
                  </div>
                </div>
              )) : <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-[11px] font-semibold text-slate-400">No comments yet.</p>}
            </div>
            <div className="flex gap-2 border-t border-slate-100 p-3"><input value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Add a comment…" className={inputClass} onKeyDown={(event) => { if (event.key === 'Enter') void postComment() }} /><button type="button" onClick={() => void postComment()} disabled={postingComment || !comment.trim()} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-3 text-xs font-bold text-white disabled:opacity-50">{postingComment ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Add</button></div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 px-3.5 py-3 text-white">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
                <History className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-black">Audit Trail</h2>
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-indigo-200">
                  Immutable record of every action
                </p>
              </div>
              <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-black text-indigo-100 ring-1 ring-white/15">
                {detail.audit.length} event{detail.audit.length === 1 ? '' : 's'}
              </span>
              {detail.audit.some((event) => event.hash) ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10px] font-black text-emerald-200 ring-1 ring-emerald-300/30">
                  <ShieldCheck className="h-3 w-3" /> Tamper-evident
                </span>
              ) : null}
            </div>

            <div className="p-3">
              {detail.audit.length ? (
                <div className="relative space-y-2.5 before:absolute before:bottom-3 before:left-[15px] before:top-3 before:w-px before:bg-gradient-to-b before:from-indigo-200 before:via-slate-200 before:to-transparent">
                  {detail.audit.map((event) => {
                    const tone = auditTone(event.action)
                    return (
                      <div key={event.id} className="relative flex gap-2.5">
                        <span className={`relative z-10 mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ${tone.iconBg}`}>
                          <AuditActionIcon action={event.action} />
                        </span>
                        <div className="min-w-0 flex-1 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2 transition hover:border-indigo-100 hover:bg-white">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide ring-1 ${tone.badge}`}>
                              {auditLabel(event.action)}
                            </span>
                            <span className="text-[9px] font-bold text-slate-400">#{event.id}</span>
                            <span className="ml-auto inline-flex items-center gap-1 text-[9px] font-semibold text-slate-400" title={new Date(event.created_at).toLocaleString('en-IN')}>
                              <History className="h-2.5 w-2.5" /> {timeAgo(event.created_at)}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] font-semibold leading-relaxed text-slate-700">
                            {event.description ?? 'No description recorded'}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] text-slate-400">
                            <span className="inline-flex items-center gap-1 font-bold text-slate-600">
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 text-[8px] font-black text-white">
                                {initialsOf(event.actor_name)}
                              </span>
                              {event.actor_name ?? 'System'}
                            </span>
                            {event.ip ? <span className="inline-flex items-center gap-1"><Activity className="h-2.5 w-2.5" /> IP {event.ip}</span> : null}
                            {event.hash ? (
                              <span className="inline-flex items-center gap-1 font-mono" title={event.hash}>
                                <Fingerprint className="h-2.5 w-2.5" /> {event.hash.slice(0, 10)}…
                              </span>
                            ) : null}
                            <span className="ml-auto whitespace-nowrap">{new Date(event.created_at).toLocaleString('en-IN')}</span>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-[11px] font-semibold text-slate-400">
                  No audit events recorded for this document yet.
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-sky-50/50 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-cyan-500 text-white shadow-md shadow-sky-500/20">
                <FileText className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-black text-slate-900">Record Details</h2>
                <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Classification & links</p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-2 p-3 text-[10px]">
              {[
                ['Category', detail.category?.title ?? 'Uncategorised'],
                ['Subcategory', detail.subcategory?.title ?? '—'],
                ['Folder', detail.folder?.name ?? '—'],
                ['Patient Reg.', detail.patient_registration_id ?? '—'],
                ['Admission ID', detail.admission_id ?? '—'],
                ['Case ID', detail.case_id ?? '—'],
                ['Expiry', detail.expires_at ? new Date(detail.expires_at).toLocaleDateString('en-IN') : '—'],
                ['Legal Hold', detail.legal_hold ? 'Yes' : 'No'],
                ['Watermark', detail.watermark_enabled ? 'On' : 'Off'],
                ['Searchable', detail.text_extraction_status],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 py-2">
                  <dt className="text-[9px] font-black uppercase tracking-wide text-slate-400">{label}</dt>
                  <dd className="mt-0.5 truncate font-bold text-slate-800" title={String(value)}>{value}</dd>
                </div>
              ))}
            </dl>
            {detail.description ? <p className="mx-3 mb-3 rounded-xl border border-slate-100 bg-white p-2.5 text-[10px] leading-relaxed text-slate-600">{detail.description}</p> : null}
          </div>

          {detail.canAi !== false ? (
            <div className="overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-violet-50 shadow-sm">
              <div className="flex items-center justify-between gap-2 border-b border-indigo-100/70 px-4 py-3">
                <h2 className="flex items-center gap-2 text-sm font-black text-indigo-950"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow"><Bot className="h-4 w-4" /></span> AI Summary</h2>
                <button type="button" onClick={() => void openAi()} className="rounded-lg bg-white px-2.5 py-1 text-[10px] font-black text-indigo-700 shadow-sm ring-1 ring-indigo-100 transition hover:bg-indigo-50">{detail.ai_summary ? 'Refresh' : 'Generate'}</button>
              </div>
              <div className="p-4">
                {detail.ai_summary ? <><p className="line-clamp-6 whitespace-pre-wrap text-[11px] leading-relaxed text-indigo-900">{detail.ai_summary}</p><p className="mt-2 text-[9px] font-semibold text-indigo-500">Generated {detail.ai_summary_at ? new Date(detail.ai_summary_at).toLocaleString('en-IN') : ''}</p></> : <p className="text-[11px] leading-relaxed text-indigo-700">Generate a grounded summary from this record&apos;s metadata and any extractable text.</p>}
              </div>
            </div>
          ) : null}

          <div className="overflow-hidden rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 via-white to-teal-50 shadow-sm">
            <div className="flex items-center justify-between gap-2 border-b border-emerald-100/70 px-4 py-3">
              <h2 className="flex items-center gap-2 text-sm font-black text-emerald-950"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow"><FileText className="h-4 w-4" /></span> Searchable Text</h2>
              <button type="button" onClick={() => void extractText()} disabled={extracting || !detail.canEdit} className="rounded-lg bg-white px-2.5 py-1 text-[10px] font-black text-emerald-700 shadow-sm ring-1 ring-emerald-100 transition hover:bg-emerald-50 disabled:opacity-50">{extracting ? 'Extracting…' : detail.text_extraction_status === 'done' ? 'Re-extract' : 'Extract / OCR'}</button>
            </div>
            <div className="space-y-1.5 p-4">
              <p className="text-[10px] text-emerald-800">Status: <span className="rounded-full bg-white px-2 py-0.5 font-black text-emerald-700 ring-1 ring-emerald-100">{detail.text_extraction_status}</span>{detail.text_extracted_at ? ` · ${new Date(detail.text_extracted_at).toLocaleString('en-IN')}` : ''}</p>
              <p className="text-[10px] leading-relaxed text-emerald-700">{detail.extracted_text ? `${detail.extracted_text.length.toLocaleString()} searchable characters. This text is used by document search and Ask MRD.` : 'No searchable text yet. PDFs and images can be extracted with OCR.'}</p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-violet-50/50 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-md shadow-violet-500/20">
                <Tag className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-black text-slate-900">Tags</h2>
              <span className="ml-auto rounded-full bg-white px-2.5 py-1 text-[10px] font-black text-slate-600 ring-1 ring-slate-200">{detail.tagNames.length}</span>
            </div>
            <div className="flex flex-wrap gap-1.5 p-3">{detail.tagNames.length ? detail.tagNames.map((tag) => <span key={tag.id} className="rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-bold text-violet-700 ring-1 ring-inset ring-violet-100">{tag.title}</span>) : <span className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-[10px] font-semibold text-slate-400">No tags</span>}</div>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-600 to-indigo-700 p-4 text-[10px] leading-relaxed text-blue-50 shadow-lg shadow-blue-500/10">
            <div aria-hidden className="absolute right-[-2rem] top-[-2rem] h-24 w-24 rounded-full bg-white/10 blur-2xl" />
            <p className="relative flex items-center gap-1.5 font-black text-white"><ShieldCheck className="h-4 w-4" /> Secure record</p>
            <p className="relative mt-1 text-blue-100">This document is tenant-scoped to your hospital. Downloads are checked against your session, role, active shares and the hospital-owner verification code.</p>
          </div>
        </div>
      </div>

      {showAi ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowAi(false)} />
          <div className="relative max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-3xl border border-indigo-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-4 text-white"><h2 className="flex items-center gap-1.5 text-sm font-black"><Sparkles className="h-4 w-4" /> AI Document Summary</h2><button type="button" onClick={() => setShowAi(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"><X className="h-4 w-4" /></button></div>
            <div className="max-h-[70vh] overflow-y-auto p-5">
              {aiBusy ? <div className="flex items-center gap-2 py-10 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Reading metadata and extractable text…</div> : aiSummary ? <><p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">{aiSummary}</p><p className="mt-4 rounded-lg bg-slate-50 px-2.5 py-2 text-[10px] text-slate-500">{aiUsed ? 'Generated by the connected AI provider from this record only.' : 'Metadata-only fallback: no AI provider was available or the provider failed. Review the source file.'}</p></> : <p className="py-8 text-center text-xs text-slate-400">No summary generated yet.</p>}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3"><button type="button" onClick={() => setShowAi(false)} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-600">Close</button><button type="button" onClick={() => void openAi()} disabled={aiBusy} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50">{aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Regenerate</button></div>
          </div>
        </div>
      ) : null}

      {showVersion ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowVersion(false)} />
          <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-indigo-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-4 text-white"><h2 className="text-sm font-black">Upload New Version</h2><button type="button" onClick={() => setShowVersion(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"><X className="h-4 w-4" /></button></div>
            <form onSubmit={(event) => void uploadVersion(event)} className="space-y-3 p-5">
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Version Note</span><input value={versionNote} onChange={(event) => setVersionNote(event.target.value)} placeholder="What changed in this version?" className={inputClass} /></label>
              <label className="block rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/50 p-4 text-center"><Upload className="mx-auto h-6 w-6 text-indigo-500" /><span className="mt-1 block text-xs font-bold text-indigo-900">Choose files</span><input type="file" multiple className="mt-2 block w-full text-xs text-slate-600" onChange={(event) => setVersionFiles(Array.from(event.target.files ?? []))} />{versionFiles.length ? <p className="mt-1 text-[10px] font-bold text-indigo-700">{versionFiles.length} file(s) selected</p> : null}</label>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => setShowVersion(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button><button type="submit" disabled={uploadingVersion} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50">{uploadingVersion ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Upload Version</button></div>
            </form>
          </div>
        </div>
      ) : null}

      {showShare ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowShare(false)} />
          <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-indigo-200 bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-4 text-white"><h2 className="text-sm font-black">Share Document</h2><button type="button" onClick={() => setShowShare(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"><X className="h-4 w-4" /></button></div>
            <div className="space-y-4 p-5">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <h3 className="flex items-center gap-1.5 text-xs font-black text-slate-900"><Users className="h-4 w-4" /> Internal Share</h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-4"><select value={shareUserId} onChange={(event) => setShareUserId(event.target.value)} className={inputClass}><option value="">Select hospital user</option>{users.map((user) => <option key={user.id} value={user.id}>{user.name} · {user.role}</option>)}</select><input type="date" value={shareStart} onChange={(event) => setShareStart(event.target.value)} className={inputClass} /><input type="date" value={shareEnd} onChange={(event) => setShareEnd(event.target.value)} className={inputClass} /><button type="button" onClick={() => void addShare()} disabled={!shareUserId || sharingBusy} className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 text-xs font-bold text-white disabled:opacity-50"><Share2 className="h-3.5 w-3.5" /> Share</button></div>
                <div className="mt-2 space-y-1">{shares.map((share) => <div key={share.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px]"><span className="font-bold text-slate-700">{share.user_name}</span><span className="text-slate-500">{share.start_date ? new Date(share.start_date).toLocaleDateString('en-IN') : 'now'} → {share.end_date ? new Date(share.end_date).toLocaleDateString('en-IN') : 'no expiry'}</span><button type="button" onClick={() => void revokeShare(share.id)} className="font-bold text-rose-600">Revoke</button></div>)}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <h3 className="flex items-center gap-1.5 text-xs font-black text-slate-900"><Link2 className="h-4 w-4" /> Public Link</h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-6"><input type="password" value={linkPassword} onChange={(event) => setLinkPassword(event.target.value)} placeholder="Password (optional)" className={inputClass} /><input type="email" value={linkEmail} onChange={(event) => setLinkEmail(event.target.value)} placeholder="Email link (optional)" className={inputClass} /><input type="datetime-local" value={linkExpires} onChange={(event) => setLinkExpires(event.target.value)} className={inputClass} /><input type="number" min="1" value={linkMaxViews} onChange={(event) => setLinkMaxViews(event.target.value)} placeholder="Max views" className={inputClass} /><label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[10px] font-semibold text-slate-600"><input type="checkbox" checked={linkAllowDownload} onChange={(event) => setLinkAllowDownload(event.target.checked)} className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600" /> Download</label><button type="button" onClick={() => void createLink()} disabled={sharingBusy} className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white disabled:opacity-50"><Plus className="h-3.5 w-3.5" /> Create</button></div>
                {createdLink ? <div className="mt-2 flex items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-2 text-[10px] text-emerald-800"><span className="min-w-0 flex-1 truncate font-mono">{createdLink}</span><button type="button" onClick={() => void navigator.clipboard.writeText(createdLink)} className="font-bold underline">Copy</button></div> : null}
                <div className="mt-2 space-y-1">{links.map((link) => <div key={link.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px]"><span className="font-mono text-slate-600">/mrd/share/{link.token.slice(0, 8)}…</span><span className="text-slate-500">{link.view_count}{link.max_views ? `/${link.max_views}` : ''} views · {link.has_password ? 'password' : 'no password'} · {link.revoked_at ? 'revoked' : link.expires_at ? `expires ${new Date(link.expires_at).toLocaleDateString('en-IN')}` : 'no expiry'}</span><button type="button" onClick={() => void revokeLink(link.id)} className="font-bold text-rose-600">Revoke</button></div>)}</div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {previewFile ? (
        <div
          className="fixed inset-0 z-[120] flex flex-col bg-slate-950/95 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewFile.name}`}
          onContextMenu={(event) => event.preventDefault()}
          onDragStart={(event) => event.preventDefault()}
        >
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-white/10 px-4 py-3 text-white sm:px-6">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
              <Eye className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{previewFile.name}</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Secure in-page viewer · right-click disabled
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1 ring-1 ring-white/15">
              <button
                type="button"
                title="Zoom out"
                onClick={() => setPreviewZoom((value) => Math.max(0.5, Math.round((value - 0.25) * 100) / 100))}
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="min-w-12 text-center text-[11px] font-black tabular-nums">
                {Math.round(previewZoom * 100)}%
              </span>
              <button
                type="button"
                title="Zoom in"
                onClick={() => setPreviewZoom((value) => Math.min(3, Math.round((value + 0.25) * 100) / 100))}
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Reset zoom"
                onClick={() => setPreviewZoom(1)}
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={togglePreviewWatermark}
              title="Turn watermark on or off"
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold ring-1 transition ${
                previewWatermark
                  ? 'bg-emerald-500/20 text-emerald-100 ring-emerald-300/30'
                  : 'bg-white/10 text-white/70 ring-white/15'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" /> Watermark {previewWatermark ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={closePreview}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/15 transition hover:bg-white/20"
            >
              <X className="h-4 w-4" /> Close
            </button>
          </div>

          <div
            className="relative min-h-0 flex-1 select-none overflow-hidden"
            onContextMenu={(event) => event.preventDefault()}
          >
            {previewLoading ? (
              <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-300">
                <Loader2 className="h-5 w-5 animate-spin" /> Opening secure preview…
              </div>
            ) : previewError ? (
              <div className="flex h-full items-center justify-center px-4 text-center">
                <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-200">
                  {previewError}
                </p>
              </div>
            ) : previewBlob ? (
              <MrdSecurePreview
                blob={previewBlob}
                mime={previewFile.mime}
                name={previewFile.name}
                zoom={previewZoom}
                watermarkText={previewWatermark ? `${hospitalName} · CONFIDENTIAL` : ''}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      {downloadFile ? (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={closeDownload}
            onContextMenu={(event) => event.preventDefault()}
          />
          <div
            className="relative w-full max-w-md overflow-hidden rounded-3xl border border-indigo-200 bg-white shadow-2xl"
            onContextMenu={(event) => event.preventDefault()}
          >
            <div className="flex items-center justify-between bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 px-5 py-4 text-white">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-amber-300" />
                <div>
                  <h2 className="text-sm font-black">Hospital-owner verification</h2>
                  <p className="text-[10px] text-slate-300">Required before any file is downloaded</p>
                </div>
              </div>
              <button type="button" onClick={closeDownload} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5">
              <p className="rounded-xl bg-indigo-50 px-3 py-2 text-[11px] font-semibold leading-relaxed text-indigo-800">
                A six-digit code was sent to the hospital owner by push notification (or email when no device is registered).
                Enter the code the owner provides to download <span className="font-black">{downloadFile.original_name}</span>.
              </p>
              {downloadNotice ? (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">
                  {downloadNotice}
                </p>
              ) : null}
              {downloadError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
                  {downloadError}
                </p>
              ) : null}
              <label className="block">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">
                  Owner verification code
                </span>
                <input
                  value={downloadCode}
                  onChange={(event) => setDownloadCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  maxLength={6}
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-center text-xl font-black tracking-[0.45em] text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-700">
                <span>Watermark with hospital name</span>
                <input
                  type="checkbox"
                  checked={downloadWatermark}
                  onChange={(event) => setDownloadWatermark(event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
              </label>
              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => void requestDownloadCode(downloadFile)}
                  disabled={downloadBusy}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600 disabled:opacity-50"
                >
                  Resend code
                </button>
                <button
                  type="button"
                  onClick={() => void verifyAndDownload()}
                  disabled={downloadBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50"
                >
                  {downloadBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  Verify &amp; Download
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
