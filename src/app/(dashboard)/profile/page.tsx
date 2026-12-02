'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  BadgeCheck,
  Building2,
  CalendarDays,
  Camera,
  Copy,
  Crown,
  Fingerprint,
  Globe,
  History,
  KeyRound,
  Mail,
  MapPin,
  MonitorSmartphone,
  Network,
  PencilLine,
  Phone,
  QrCode,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserRound,
  Users,
} from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type MeUser = {
  userId: number
  userName: string | null
  adminLevel: number | null
  userRoleId: number | null
  active: string | null
  twoFactorEnabled: string | null
  allowedIP: string | null
  blockedIP: string | null
  displayName: string | null
  phone: string | null
  bio: string | null
  email: string | null
  hasAvatar: boolean
}

type MeResponse = {
  user: MeUser | null
  hospital: { id: number; slug: string; name: string; status: string } | null
}

type UserDetail = {
  success: boolean
  username: string
  stats: {
    totalActions: number
    totalLogins: number
    totalCreates: number
    totalUpdates: number
    totalDeletes: number
    activeDays: number
    uniquePages: number
    firstSeen: string | null
    lastSeen: string | null
  }
  sessions: {
    id: number
    ipAddress: string | null
    location: string | null
    userAgent: string | null
    createdAt: string | null
  }[]
  activities: { id: number; action: string | null; page: string | null; details: string | null; createdAt: string | null }[]
}

function roleName(adminLevel: number | null | undefined): string {
  if (adminLevel === 1) return 'Super Admin'
  if (adminLevel === 2) return 'Sub Admin'
  return 'Staff / User'
}

function displayNameOf(user: MeUser): string {
  if (user.displayName?.trim()) return user.displayName.trim()
  if (!user.userName) return 'Admin'
  return user.userName.charAt(0).toUpperCase() + user.userName.slice(1)
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function timeAgo(iso: string | null): string {
  if (!iso) return ''
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ''
  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000))
  if (secs < 60) return 'just now'
  const mins = Math.floor(secs / 60)
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * Profile photo with initials fallback. The <img> is only rendered when the
 * account has a picture (`hasPhoto`); a 404/expired file hides it via
 * onError so the gradient initials always remain.
 */
function Avatar({
  name,
  hasPhoto,
  photoKey,
  size,
  text,
}: {
  name: string
  hasPhoto: boolean
  photoKey: number
  size: string
  text: string
}) {
  const [imgOk, setImgOk] = useState(true)
  const showImg = hasPhoto && imgOk
  return (
    <span className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-sky-500 via-blue-500 to-cyan-400 font-black text-white shadow-md ${size} ${text}`}>
      {initialsOf(name)}
      {showImg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/auth/profile/avatar?v=${photoKey}`}
          alt={`${name} profile picture`}
          onError={() => setImgOk(false)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </span>
  )
}

export default function ProfilePage() {
  const [me, setMe] = useState<MeResponse | null>(null)
  const [detail, setDetail] = useState<UserDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<'overview' | 'edit' | 'password'>('overview')

  // Profile photo state
  const [photoKey, setPhotoKey] = useState(() => Date.now())
  const [uploading, setUploading] = useState(false)
  const [photoMsg, setPhotoMsg] = useState('')
  const [photoError, setPhotoError] = useState('')
  const fileRef = useRef<HTMLInputElement | null>(null)

  // Edit-profile form state (standard editable fields)
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [bio, setBio] = useState('')
  const [infoSaving, setInfoSaving] = useState(false)
  const [infoMsg, setInfoMsg] = useState('')
  const [infoError, setInfoError] = useState('')

  // Change-password form state (mirrors the legacy Edit Profile "Change Password" tab)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwSaving, setPwSaving] = useState(false)
  const [pwMsg, setPwMsg] = useState('')
  const [pwError, setPwError] = useState('')

  // Self-service 2FA (mirrors the legacy TwoFactorSetup panel)
  const [twoFAEnabled, setTwoFAEnabled] = useState<boolean | null>(null)
  const [twoFABusy, setTwoFABusy] = useState(false)
  const [twoFAMsg, setTwoFAMsg] = useState('')
  const [twoFAError, setTwoFAError] = useState('')
  const [setupQr, setSetupQr] = useState('')
  const [setupSecret, setSetupSecret] = useState('')
  const [setupCode, setSetupCode] = useState('')
  const [disableOpen, setDisableOpen] = useState(false)
  const [disablePassword, setDisablePassword] = useState('')

  // Self-service login IP restriction
  const [ipList, setIpList] = useState('')
  const [blockList, setBlockList] = useState('')
  const [ipCurrent, setIpCurrent] = useState<string | null>(null)
  const [publicIp, setPublicIp] = useState<string | null>(null)
  const [ipPassword, setIpPassword] = useState('')
  const [ipAck, setIpAck] = useState(false)
  const [ipSaving, setIpSaving] = useState(false)
  const [ipMsg, setIpMsg] = useState('')
  const [ipError, setIpError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res: MeResponse = await fetch('/api/auth/me').then((r) => r.json())
      if (!res.user) {
        setError('You are not signed in')
        return
      }
      setMe(res)
      setDisplayName(res.user.displayName ?? '')
      setEmail(res.user.email ?? '')
      setPhone(res.user.phone ?? '')
      setBio(res.user.bio ?? '')
      // Live 2FA state for the Account Security card (self-service for every
      // hospital user, no permission gate).
      try {
        const s = await fetch('/api/auth/2fa/status').then((r) => r.json())
        if (s.success) setTwoFAEnabled(Boolean(s.enabled))
      } catch {
        setTwoFAEnabled(null)
      }
      // Own allow/block lists + caller address for the IP restriction editor.
      try {
        const ip = await fetch('/api/auth/profile/allowed-ip').then((r) => r.json())
        if (ip.success) {
          setIpList(ip.allowedIP ?? '')
          setBlockList(ip.blockedIP ?? '')
          setIpCurrent(ip.currentIp ?? null)
        }
      } catch {
        /* IP editor falls back to the /me snapshot */
      }
      // Public egress address as seen from the internet (the server only ever
      // sees the connection address). Best-effort: stays hidden offline.
      void fetch('https://api.ipify.org?format=json')
        .then((r) => r.json())
        .then((pub: unknown) => {
          const addr = (pub as { ip?: unknown } | null)?.ip
          if (typeof addr === 'string' && addr.trim()) setPublicIp(addr.trim())
        })
        .catch(() => {})
      // Activity detail needs the userManagement read grant; non-admins get a
      // 403 here, in which case the stats/activity cards simply stay hidden.
      if (res.user.userName) {
        try {
          const d: UserDetail = await fetch(
            `/api/activity-log/user/${encodeURIComponent(res.user.userName)}`
          ).then((r) => r.json())
          if (d.success) setDetail(d)
        } catch {
          setDetail(null)
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load profile')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // Initial load only; later refreshes are triggered by the Retry button.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const handleAvatarChange = async (file: File | null) => {
    setPhotoMsg('')
    setPhotoError('')
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())) {
      setPhotoError('Profile picture must be a JPEG, PNG or WebP image')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setPhotoError('Profile picture must be under 2 MB')
      return
    }
    setUploading(true)
    try {
      const form = new FormData()
      form.append('avatar', file)
      const r = await fetch('/api/auth/profile/avatar', { method: 'POST', body: form }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to upload picture')
      setPhotoKey(Date.now())
      setPhotoMsg(r.message || 'Profile picture updated')
      setMe((prev) => (prev?.user ? { ...prev, user: { ...prev.user, hasAvatar: true } } : prev))
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'Failed to upload picture')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const handleAvatarRemove = async () => {
    if (!(await swalConfirm('Remove your profile picture?'))) return
    setPhotoMsg('')
    setPhotoError('')
    setUploading(true)
    try {
      const r = await fetch('/api/auth/profile/avatar', { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to remove picture')
      setPhotoMsg(r.message || 'Profile picture removed')
      setMe((prev) => (prev?.user ? { ...prev, user: { ...prev.user, hasAvatar: false } } : prev))
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'Failed to remove picture')
    } finally {
      setUploading(false)
    }
  }

  const handleInfoSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setInfoMsg('')
    setInfoError('')
    setInfoSaving(true)
    try {
      const r = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName, email, phone, bio }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to update profile')
      setInfoMsg(r.message || 'Profile updated successfully')
      const d = r.data as { display_name: string | null; phone: string | null; bio: string | null; email: string | null }
      setMe((prev) =>
        prev?.user
          ? {
              ...prev,
              user: {
                ...prev.user,
                displayName: d.display_name,
                phone: d.phone,
                bio: d.bio,
                email: d.email,
              },
            }
          : prev
      )
    } catch (err) {
      setInfoError(err instanceof Error ? err.message : 'Failed to update profile')
    } finally {
      setInfoSaving(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPwMsg('')
    setPwError('')
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match')
      return
    }
    setPwSaving(true)
    try {
      const r = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to change password')
      setPwMsg(r.message || 'Password changed successfully')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Failed to change password')
    } finally {
      setPwSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="animate-pulse rounded-3xl bg-slate-200 p-8">
          <div className="h-6 w-48 rounded bg-slate-300" />
          <div className="mt-2 h-4 w-72 rounded bg-slate-300" />
        </div>
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="h-64 animate-pulse rounded-3xl bg-slate-100" />
          <div className="h-64 animate-pulse rounded-3xl bg-slate-100 lg:col-span-2" />
        </div>
      </div>
    )
  }

  if (error || !me?.user) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-12 text-center">
        <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-xl">
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-8 text-white">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
              <UserRound className="h-6 w-6 text-cyan-300" />
            </span>
            <h1 className="mt-4 text-lg font-black tracking-tight">View Profile</h1>
            <p className="mx-auto mt-1.5 max-w-sm text-[13px] text-slate-300">{error || 'Profile unavailable'}</p>
            <button
              onClick={load}
              className="mt-4 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white hover:brightness-110"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    )
  }

  const u = me.user
  const name = displayNameOf(u)
  const role = roleName(u.adminLevel)
  // Live self-service state wins; the /me snapshot is the first-paint fallback.
  const twoOn = twoFAEnabled ?? u.twoFactorEnabled === 'Y'

  const handleStart2FA = async () => {
    setTwoFAMsg('')
    setTwoFAError('')
    setTwoFABusy(true)
    try {
      const r = await fetch('/api/auth/2fa/setup', { method: 'POST' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to start 2FA setup')
      setSetupQr(r.qrCodeUrl)
      setSetupSecret(r.secret)
      setSetupCode('')
    } catch (e) {
      setTwoFAError(e instanceof Error ? e.message : 'Failed to start 2FA setup')
    } finally {
      setTwoFABusy(false)
    }
  }

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault()
    setTwoFAMsg('')
    setTwoFAError('')
    if (setupCode.replace(/\D/g, '').length !== 6) {
      setTwoFAError('Enter the 6-digit code from your authenticator app')
      return
    }
    setTwoFABusy(true)
    try {
      const r = await fetch('/api/auth/2fa/verify-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: setupCode }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Verification failed')
      setTwoFAMsg(r.message || '2FA enabled successfully')
      setTwoFAEnabled(true)
      setSetupQr('')
      setSetupSecret('')
      setSetupCode('')
      setMe((prev) => (prev?.user ? { ...prev, user: { ...prev.user, twoFactorEnabled: 'Y' } } : prev))
    } catch (e) {
      setTwoFAError(e instanceof Error ? e.message : 'Verification failed')
    } finally {
      setTwoFABusy(false)
    }
  }

  const handleDisable2FA = async (e: React.FormEvent) => {
    e.preventDefault()
    setTwoFAMsg('')
    setTwoFAError('')
    if (!disablePassword) {
      setTwoFAError('Enter your current password')
      return
    }
    setTwoFABusy(true)
    try {
      const r = await fetch('/api/auth/2fa/disable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: disablePassword }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to disable 2FA')
      setTwoFAMsg(r.message || '2FA disabled successfully')
      setTwoFAEnabled(false)
      setDisableOpen(false)
      setDisablePassword('')
      setMe((prev) => (prev?.user ? { ...prev, user: { ...prev.user, twoFactorEnabled: 'N' } } : prev))
    } catch (e) {
      setTwoFAError(e instanceof Error ? e.message : 'Failed to disable 2FA')
    } finally {
      setTwoFABusy(false)
    }
  }

  const handleIpSave = async (acknowledge = false) => {
    setIpMsg('')
    setIpError('')
    if (!ipPassword) {
      setIpError('Enter your current password to change the IP lists')
      return
    }
    setIpSaving(true)
    try {
      const r = await fetch('/api/auth/profile/allowed-ip', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allowedIP: ipList, blockedIP: blockList, currentPassword: ipPassword, acknowledgeLockout: acknowledge }),
      }).then((x) => x.json())
      if (!r.success) {
        if (r.needsAcknowledge) {
          setIpAck(true)
          throw new Error(r.error || 'Confirm the lockout warning to save')
        }
        throw new Error(r.error || r.message || 'Failed to update IP lists')
      }
      setIpMsg(r.message || 'IP lists updated')
      setIpList(r.allowedIP ?? '')
      setBlockList(r.blockedIP ?? '')
      if (r.currentIp) setIpCurrent(r.currentIp)
      setIpPassword('')
      setIpAck(false)
      setMe((prev) =>
        prev?.user
          ? { ...prev, user: { ...prev.user, allowedIP: r.allowedIP ?? null, blockedIP: r.blockedIP ?? null } }
          : prev
      )
    } catch (e) {
      setIpError(e instanceof Error ? e.message : 'Failed to update IP lists')
    } finally {
      setIpSaving(false)
    }
  }

  /** Appends an address to a comma-separated list input (click-to-add chips). */
  const appendIp = (list: string, set: (v: string) => void, ip: string) => {
    const parts = list
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
    if (!parts.includes(ip)) set([...parts, ip].join(', '))
  }
  const stats = detail?.stats

  const statCards = stats
    ? [
        { label: 'Total Actions', value: stats.totalActions, icon: Activity, hint: `${stats.totalCreates} creates · ${stats.totalUpdates} updates` },
        { label: 'Total Logins', value: stats.totalLogins, icon: KeyRound, hint: detail?.sessions?.[0]?.createdAt ? `Last ${timeAgo(detail.sessions[0].createdAt)}` : 'No sessions yet' },
        { label: 'Active Days', value: stats.activeDays, icon: CalendarDays, hint: `${stats.uniquePages} pages touched` },
      ]
    : []

  return (
    <div className="space-y-5">
      {/* Hidden picker shared by every "change picture" button on the page */}
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-label="Choose profile picture"
        onChange={(e) => void handleAvatarChange(e.target.files?.[0] ?? null)}
      />

      {/* ── Hero (matches user-management / hospital-settings) ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-sky-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-indigo-600/50" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <span className="relative shrink-0">
              <Avatar name={name} hasPhoto={u.hasAvatar} photoKey={photoKey} size="h-14 w-14" text="text-lg" />
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                title="Change profile picture"
                className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-cyan-300 text-cyan-950 shadow-md ring-4 ring-[#070a16] transition hover:brightness-110 disabled:opacity-60"
              >
                <Camera className="h-3 w-3" />
              </button>
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.28em] text-cyan-300">View Profile</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">
                {name}{' '}
                <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-indigo-300 bg-clip-text text-transparent">
                  · {role}
                </span>
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-cyan-300" />
                  {me.hospital?.name ?? 'Hospital'}
                </span>
                <span className="text-slate-500">•</span>
                <span className="inline-flex items-center gap-1.5">
                  <Fingerprint className="h-3.5 w-3.5 text-slate-400" /> ID {u.userId}
                </span>
                <span className="text-slate-500">•</span>
                <span className={`inline-flex items-center gap-1.5 font-semibold ${u.active === 'Y' ? 'text-emerald-300' : 'text-amber-300'}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${u.active === 'Y' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                  {u.active === 'Y' ? 'Active' : 'Inactive'}
                </span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['overview', 'edit', 'password'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-xl px-4 py-2.5 text-[13px] font-bold transition-all ${
                  tab === t
                    ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow-lg shadow-sky-500/30'
                    : 'border border-white/10 bg-white/[0.06] text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {t === 'overview' ? 'Overview' : t === 'edit' ? 'Edit Profile' : 'Change Password'}
              </button>
            ))}
          </div>
        </div>
        {(photoMsg || photoError || uploading) && (
          <p className={`relative mt-4 rounded-2xl px-4 py-2.5 text-[13px] font-semibold ${
            photoError ? 'bg-red-500/15 text-red-200' : 'bg-emerald-400/10 text-emerald-200'
          }`}>
            {uploading ? 'Uploading picture…' : photoError || photoMsg}
          </p>
        )}
      </div>

      {tab === 'password' ? (
        <div className="mx-auto w-full max-w-xl">
          <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
            <div className="border-b border-slate-100 bg-gradient-to-br from-sky-50/70 via-white to-cyan-50/50 px-6 py-4">
              <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-[0.16em] text-slate-500">
                <KeyRound className="h-4 w-4 text-sky-500" /> Change Password
              </h2>
              <p className="mt-1 text-[13px] text-slate-500">Self-service — your current password proves it&apos;s you.</p>
            </div>
            <form onSubmit={handleChangePassword} className="space-y-4 p-6">
              {pwError && (
                <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{pwError}</p>
              )}
              {pwMsg && (
                <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{pwMsg}</p>
              )}
              {[
                { label: 'Current Password', value: currentPassword, set: setCurrentPassword },
                { label: 'New Password (min 6 chars)', value: newPassword, set: setNewPassword },
                { label: 'Confirm New Password', value: confirmPassword, set: setConfirmPassword },
              ].map((f) => (
                <label key={f.label} className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">{f.label}</span>
                  <input
                    type="password"
                    value={f.value}
                    onChange={(e) => f.set(e.target.value)}
                    required
                    autoComplete={f.label.startsWith('Current') ? 'current-password' : 'new-password'}
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium shadow-sm outline-none placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                  />
                </label>
              ))}
              <button
                type="submit"
                disabled={pwSaving}
                className="w-full rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-500 py-3 text-sm font-black text-white shadow-lg shadow-sky-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
              >
                {pwSaving ? 'Updating…' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      ) : tab === 'edit' ? (
        <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
          <div className="border-b border-slate-100 bg-gradient-to-br from-sky-50/70 via-white to-cyan-50/50 px-6 py-4">
            <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-[0.16em] text-slate-500">
              <PencilLine className="h-4 w-4 text-sky-500" /> Public & Private Information
            </h2>
            <p className="mt-1 text-[13px] text-slate-500">
              Username, role and status are managed by your hospital administrator in{' '}
              <Link href="/user-management" className="font-bold text-sky-600 underline">User Management</Link>.
            </p>
          </div>
          <div className="grid gap-6 p-6 md:grid-cols-[240px_1fr]">
            {/* Picture + identity */}
            <div className="flex flex-col items-center rounded-2xl bg-slate-50/70 px-4 py-6 text-center">
              <span className="relative">
                <Avatar name={name} hasPhoto={u.hasAvatar} photoKey={photoKey} size="h-20 w-20" text="text-2xl" />
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  title="Change profile picture"
                  className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow-md ring-4 ring-white transition hover:brightness-110 disabled:opacity-60"
                >
                  <Camera className="h-3.5 w-3.5" />
                </button>
              </span>
              <p className="mt-3 font-bold text-slate-900">{name}</p>
              <p className="text-xs font-semibold text-slate-500">{role}</p>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-60"
                >
                  {uploading ? 'Uploading…' : u.hasAvatar ? 'Change' : 'Upload'}
                </button>
                {u.hasAvatar && (
                  <button
                    onClick={handleAvatarRemove}
                    disabled={uploading}
                    title="Remove profile picture"
                    className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                )}
              </div>
              <p className="mt-2 text-[11px] text-slate-400">JPEG, PNG or WebP · under 2 MB</p>
            </div>
            {/* Editable standard fields */}
            <form onSubmit={handleInfoSave} className="space-y-4">
              {infoError && (
                <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{infoError}</p>
              )}
              {infoMsg && (
                <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{infoMsg}</p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Display Name</span>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    maxLength={120}
                    placeholder={displayNameOf({ ...u, displayName: null })}
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium shadow-sm outline-none placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={255}
                    placeholder="you@hospital.com"
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium shadow-sm outline-none placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Phone</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    maxLength={30}
                    placeholder="+91 98765 43210"
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium shadow-sm outline-none placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Username (managed)</span>
                  <input
                    value={u.userName ?? '-'}
                    disabled
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-100 px-4 py-2.5 font-mono text-sm font-medium text-slate-500 outline-none"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Bio</span>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={1000}
                  rows={3}
                  placeholder="Short introduction shown on your profile…"
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium shadow-sm outline-none placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                />
              </label>
              <button
                type="submit"
                disabled={infoSaving}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-500 px-6 py-3 text-sm font-black text-white shadow-lg shadow-sky-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
              >
                <BadgeCheck className="h-4 w-4" /> {infoSaving ? 'Saving…' : 'Save Changes'}
              </button>

              {/* Login IP restriction - self-service, password-gated */}
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-4">
                <h3 className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.14em] text-slate-500">
                  <Network className="h-4 w-4 text-sky-500" /> Login IP Restriction
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Blank allow means <strong>Any</strong> - sign in from anywhere. Add addresses to
                  lock this account to them; block addresses to refuse them even when allowed.
                  Block always wins. Separate multiples with commas.
                </p>
                {ipError && (
                  <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{ipError}</p>
                )}
                {ipMsg && (
                  <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">{ipMsg}</p>
                )}
                {/* Detected addresses - click to add to either list */}
                {(ipCurrent || publicIp) && (
                  <div className="mt-3 space-y-2">
                    {[
                      { label: 'This connection', ip: ipCurrent },
                      { label: 'Public IP', ip: publicIp },
                    ]
                      .filter((c) => c.ip)
                      .filter((c, i, all) => all.findIndex((o) => o.ip === c.ip) === i)
                      .map((c) => (
                        <div key={c.label} className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2">
                          <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">{c.label}:</span>
                          <span className="font-mono text-[13px] font-bold text-slate-800">{c.ip}</span>
                          <span className="ml-auto flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => appendIp(ipList, setIpList, c.ip as string)}
                              className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[11px] font-black text-emerald-700 hover:bg-emerald-200"
                            >
                              + Allow
                            </button>
                            <button
                              type="button"
                              onClick={() => appendIp(blockList, setBlockList, c.ip as string)}
                              className="rounded-lg bg-red-100 px-2.5 py-1 text-[11px] font-black text-red-700 hover:bg-red-200"
                            >
                              + Block
                            </button>
                          </span>
                        </div>
                      ))}
                  </div>
                )}
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                      Allowed IPs (blank = Any)
                    </span>
                    <input
                      value={ipList}
                      onChange={(e) => setIpList(e.target.value)}
                      placeholder="e.g. 192.168.1.10, 203.0.113.7"
                      className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 font-mono text-[13px] shadow-sm outline-none placeholder:font-sans placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                      Blocked IPs (blank = none)
                    </span>
                    <input
                      value={blockList}
                      onChange={(e) => setBlockList(e.target.value)}
                      placeholder="e.g. 198.51.100.9"
                      className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 font-mono text-[13px] shadow-sm outline-none placeholder:font-sans placeholder:text-slate-400 focus:border-red-300 focus:ring-4 focus:ring-red-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                      Current password (to confirm)
                    </span>
                    <input
                      type="password"
                      value={ipPassword}
                      onChange={(e) => setIpPassword(e.target.value)}
                      autoComplete="current-password"
                      placeholder="Required to save"
                      className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm shadow-sm outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
                    />
                  </label>
                  <div className="flex items-end gap-2">
                    {(ipList.trim() !== '' || blockList.trim() !== '') && (
                      <button
                        type="button"
                        title="Clear both lists (Any address, no blocks)"
                        onClick={() => {
                          setIpList('')
                          setBlockList('')
                        }}
                        className="inline-flex items-center gap-1 rounded-2xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-bold text-red-600 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Clear all
                      </button>
                    )}
                  </div>
                </div>
                {ipAck && (
                  <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-800">
                    <input
                      type="checkbox"
                      checked={ipAck}
                      onChange={(e) => setIpAck(e.target.checked)}
                      className="mt-0.5 h-4 w-4 cursor-pointer"
                    />
                    My current address is not in this list - I understand saving will sign me out here immediately.
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => void handleIpSave(ipAck)}
                  disabled={ipSaving}
                  className="mt-3 inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-6 py-2.5 text-sm font-black text-white shadow-md transition-all hover:bg-slate-700 disabled:opacity-60"
                >
                  <Network className="h-4 w-4" /> {ipSaving ? 'Saving…' : 'Save IP Restriction'}
                </button>
              </div>
              {/* Read-only managed identity */}
              <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
                {[
                  { icon: Fingerprint, label: 'Unique ID', value: String(u.userId) },
                  { icon: Crown, label: 'Role', value: role },
                  { icon: UserCheck, label: 'Status', value: u.active === 'Y' ? 'Active' : 'Inactive' },
                  { icon: Building2, label: 'Hospital', value: me.hospital?.name ?? '-' },
                  { icon: Globe, label: 'Hospital Slug', value: me.hospital ? `/${me.hospital.slug}` : '-' },
                ].map((f) => (
                  <span key={f.label} className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-500">
                    <f.icon className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="text-[11px] font-black uppercase tracking-wider">{f.label}:</span>
                    <span className="truncate font-bold text-slate-600">{f.value}</span>
                  </span>
                ))}
              </div>
            </form>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          {/* ── Left: user info + security (Vite /profile left column) ── */}
          <div className="space-y-5">
            <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <h2 className="text-sm font-black uppercase tracking-[0.16em] text-slate-500">User Information</h2>
                <button
                  onClick={() => setTab('edit')}
                  title="Edit Information"
                  className="rounded-xl bg-indigo-50 p-2 text-indigo-500 transition-all hover:bg-indigo-600 hover:text-white"
                >
                  <PencilLine className="h-4 w-4" />
                </button>
              </div>
              <div className="p-5">
                <div className="flex items-center gap-3">
                  <span className="relative shrink-0">
                    <Avatar name={name} hasPhoto={u.hasAvatar} photoKey={photoKey} size="h-14 w-14" text="text-lg" />
                    <button
                      onClick={() => fileRef.current?.click()}
                      disabled={uploading}
                      title="Change profile picture"
                      className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow-md ring-2 ring-white transition hover:brightness-110 disabled:opacity-60"
                    >
                      <Camera className="h-3 w-3" />
                    </button>
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-900">{name}</p>
                    <p className="text-xs font-semibold text-slate-500">{role}</p>
                  </div>
                </div>
                {u.bio?.trim() ? (
                  <p className="mt-3 rounded-2xl bg-slate-50 px-3 py-2.5 text-[13px] leading-relaxed text-slate-600">{u.bio.trim()}</p>
                ) : null}
                <h3 className="mt-5 text-[11px] font-black uppercase tracking-[0.16em] text-slate-400">Communication Info</h3>
                <ul className="mt-2 space-y-2 text-[13px]">
                  {[
                    ['Username', u.userName ?? '-'],
                    ['User ID', String(u.userId)],
                    ['Admin Level', String(u.adminLevel ?? 0)],
                    ['Role', role],
                    ['Email', u.email || '—'],
                    ['Phone', u.phone || '—'],
                    ['Hospital', me.hospital?.name ?? '-'],
                    ['Allowed IP', u.allowedIP?.trim() ? u.allowedIP.trim() : 'Any'],
                    ['Blocked IPs', u.blockedIP?.trim() ? u.blockedIP.trim() : 'None'],
                  ].map(([k, v]) => (
                    <li key={k} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2">
                      <span className="flex shrink-0 items-center gap-1.5 font-semibold text-slate-500">
                        {k === 'Email' ? <Mail className="h-3.5 w-3.5" /> : k === 'Phone' ? <Phone className="h-3.5 w-3.5" /> : null}{k}:
                      </span>
                      <span className="truncate font-bold text-slate-800">{v}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 flex items-start gap-2 rounded-2xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-500">
                  <Network className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  {u.allowedIP?.trim()
                    ? 'Sign-in is restricted to these addresses (comma-separated for multiple). Requests from any other IP are refused, including existing sessions.'
                    : 'No IP restriction: this account can sign in from anywhere. Pin it to office addresses (comma-separated for multiple) in Edit Profile below.'}
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="text-sm font-black uppercase tracking-[0.16em] text-slate-500">Account Security</h2>
              </div>
              <div className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-slate-800">Google Authenticator (2FA)</p>
                    <p className="text-xs text-slate-500">Protects logins with a dynamic code</p>
                  </div>
                  <span className={`rounded-full px-3 py-1.5 text-xs font-black text-white shadow-md ${twoOn ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-slate-400'}`}>
                    {twoOn ? 'Active' : 'Inactive'}
                  </span>
                </div>

                {twoFAError && (
                  <p className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{twoFAError}</p>
                )}
                {twoFAMsg && (
                  <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">{twoFAMsg}</p>
                )}

                {/* Setup flow: scan QR, then confirm the 6-digit code */}
                {setupQr ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
                    <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-600">
                      <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                      <span><strong>Step 1:</strong> scan this with Google Authenticator, or enter the key manually.</span>
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={setupQr} alt="2FA setup QR code" className="mx-auto my-3 h-36 w-36 rounded-lg border border-slate-200 bg-white p-1" />
                    <div className="mb-3 flex items-center gap-2">
                      <input
                        value={setupSecret}
                        readOnly
                        aria-label="Manual setup key"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-[11px] font-bold"
                      />
                      <button
                        type="button"
                        title="Copy key"
                        onClick={() => {
                          void navigator.clipboard?.writeText(setupSecret)
                          setTwoFAMsg('Setup key copied')
                        }}
                        className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:text-sky-600"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <form onSubmit={handleVerify2FA}>
                      <label className="mb-2 block text-xs font-bold text-slate-600">
                        <strong>Step 2:</strong> enter the 6-digit code from the app
                      </label>
                      <input
                        value={setupCode}
                        onChange={(e) => setSetupCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        inputMode="numeric"
                        placeholder="000 000"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-center text-lg font-black tracking-[0.3em] outline-none focus:border-sky-400"
                      />
                      <div className="mt-3 flex gap-2">
                        <button
                          type="submit"
                          disabled={twoFABusy}
                          className="flex-1 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 py-2.5 text-[13px] font-black text-white shadow-md hover:brightness-110 disabled:opacity-60"
                        >
                          {twoFABusy ? 'Verifying…' : 'Enable 2FA'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSetupQr('')
                            setSetupSecret('')
                            setSetupCode('')
                            setTwoFAError('')
                          }}
                          className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[13px] font-bold text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  </div>
                ) : disableOpen ? (
                  <form onSubmit={handleDisable2FA} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                    <p className="mb-3 text-xs leading-relaxed text-slate-600">
                      Turn off two-factor sign-in? Enter your current password to confirm.
                    </p>
                    <input
                      type="password"
                      value={disablePassword}
                      onChange={(e) => setDisablePassword(e.target.value)}
                      placeholder="Current password"
                      autoComplete="current-password"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-400"
                    />
                    <div className="mt-3 flex gap-2">
                      <button
                        type="submit"
                        disabled={twoFABusy}
                        className="flex-1 rounded-xl bg-red-500 py-2.5 text-[13px] font-black text-white hover:bg-red-600 disabled:opacity-60"
                      >
                        {twoFABusy ? 'Processing…' : 'Disable 2FA'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDisableOpen(false)
                          setDisablePassword('')
                          setTwoFAError('')
                        }}
                        className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[13px] font-bold text-slate-600 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div>
                    <p className="flex items-start gap-2 rounded-2xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-500">
                      {twoOn ? <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> : <ShieldOff className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />}
                      {twoOn
                        ? 'Two-factor sign-in is on for your account. If you lose your authenticator, an administrator can reset it from User Management.'
                        : 'Turn on authenticator codes for your own sign-ins - no administrator needed.'}
                    </p>
                    <div className="mt-3">
                      {twoOn ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDisableOpen(true)
                            setTwoFAMsg('')
                            setTwoFAError('')
                          }}
                          className="w-full rounded-2xl border border-red-200 bg-red-50 py-2.5 text-[13px] font-black text-red-600 hover:bg-red-100"
                        >
                          Disable 2FA
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleStart2FA}
                          disabled={twoFABusy}
                          className="w-full rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-500 py-2.5 text-[13px] font-black text-white shadow-md hover:brightness-110 disabled:opacity-60"
                        >
                          {twoFABusy ? 'Starting…' : 'Enable Google 2FA'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={() => setTab('password')}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-500 py-2.5 text-[13px] font-black text-white shadow-md shadow-sky-500/25 hover:brightness-110"
                  >
                    <KeyRound className="h-4 w-4" /> Change Password
                  </button>
                  <Link
                    href="/user-management"
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-2.5 text-[13px] font-bold text-slate-600 hover:bg-slate-50"
                  >
                    <Users className="h-4 w-4" /> Users
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* ── Right: stat cards + activity (Vite /profile right column) ── */}
          <div className="space-y-5 lg:col-span-2">
            {statCards.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-3">
                {statCards.map((c) => (
                  <div key={c.label} className="rounded-3xl border border-white bg-white p-5 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-cyan-500 text-white shadow-md">
                      <c.icon className="h-5 w-5" />
                    </span>
                    <p className="mt-3 text-2xl font-black tabular-nums text-slate-900">{c.value.toLocaleString()}</p>
                    <p className="text-[13px] font-bold text-slate-600">{c.label}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-400">{c.hint}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-[0.16em] text-slate-500">
                  <History className="h-4 w-4 text-sky-500" /> User Activities
                </h2>
                <Link href="/activity-log" className="rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700">
                  View All
                </Link>
              </div>
              <div className="p-5">
                {!detail ? (
                  <p className="rounded-2xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                    Activity history is visible to accounts with the Activity Log permission.{' '}
                    <Link href="/activity-log" className="font-bold text-sky-600 underline">Open Activity Log</Link>
                  </p>
                ) : detail.activities.length === 0 ? (
                  <p className="rounded-2xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">No activities recorded yet.</p>
                ) : (
                  <ul className="space-y-3">
                    {detail.activities.slice(0, 8).map((a) => (
                      <li key={a.id} className="flex items-start justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 px-4 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-800">
                            {a.action || 'activity'}
                            {a.page ? <span className="ml-1.5 font-mono text-xs font-medium text-slate-400">{a.page}</span> : null}
                          </p>
                          {a.details ? <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{a.details}</p> : null}
                          <p className="mt-1 text-[11px] font-semibold text-slate-400">
                            {a.createdAt ? new Date(a.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-black text-sky-700">
                          {timeAgo(a.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {detail && detail.sessions.length > 0 && (
              <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
                <div className="border-b border-slate-100 px-5 py-4">
                  <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-[0.16em] text-slate-500">
                    <MonitorSmartphone className="h-4 w-4 text-sky-500" /> Recent Login Sessions
                  </h2>
                </div>
                <ul className="divide-y divide-slate-100">
                  {detail.sessions.slice(0, 5).map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-[13px]">
                      <span className="font-bold text-slate-800">
                        {s.createdAt ? new Date(s.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '-'}
                      </span>
                      {s.ipAddress ? (
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500">
                          <Network className="h-3.5 w-3.5" /> {s.ipAddress}
                        </span>
                      ) : null}
                      {s.location ? (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="h-3.5 w-3.5" /> {s.location}
                        </span>
                      ) : null}
                      <span className="ml-auto text-[11px] font-bold text-slate-400">{timeAgo(s.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
