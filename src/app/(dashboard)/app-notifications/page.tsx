'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import Swal from 'sweetalert2'
import { toast } from 'react-toastify'
import {
  BellRing,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Image as ImageIcon,
  Loader2,
  MailOpen,
  Megaphone,
  Radio,
  RefreshCw,
  Send,
  Settings,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { getSocket, playNotificationChime } from '@/lib/socketService'

type NotificationItem = {
  id: number
  title: string
  description: string
  category: string | null
  target_type: string | null
  redirect_link: string | null
  image_url: string | null
  is_read: boolean
  created_at: string
}

type Stats = {
  totalCount: number
  unreadCount: number
  patientsWithFcm: number
  doctorsWithFcm: number
  totalPatients: number
  totalDoctors: number
  totalActiveTokens: number
  firebase: {
    configured: boolean
    projectId: string
    fileName: string
    activeApp: string
  }
}

type PatientOption = { id: number; name: string; phone: string; has_fcm: boolean }
type DoctorOption = { id: number; name: string; qualification: string | null; phone: string | null; has_fcm: boolean }

const EMPTY_STATS: Stats = {
  totalCount: 0,
  unreadCount: 0,
  patientsWithFcm: 0,
  doctorsWithFcm: 0,
  totalPatients: 0,
  totalDoctors: 0,
  totalActiveTokens: 0,
  firebase: { configured: false, projectId: 'not-configured', fileName: 'firebase-service-account.json', activeApp: '[DEFAULT]' },
}

const TARGET_OPTIONS = [
  ['all', '📢 All Users (Patients & Doctors)'],
  ['patients', '👥 Registered Patients Only'],
  ['doctors', '👨‍⚕️ Doctors Only'],
  ['individual_patient', '🎯 Specific Individual Patient'],
  ['individual_doctor', '🩺 Specific Individual Doctor'],
]

const CATEGORY_OPTIONS = [
  ['marketing', '📢 Marketing & Special Offers'],
  ['diagnostic', '🔬 Diagnostic & Lab Services'],
  ['ambulance', '🚑 Ambulance & Emergency Alert'],
  ['nursing', '🩺 Home Nursing Care'],
  ['doctor_booking', '👨‍⚕️ Doctor Appointment Booking'],
  ['package', '📦 Health Package Promotion'],
  ['general', '🏥 General Hospital Notice'],
]

const REDIRECT_OPTIONS = [
  ['/home', '🏠 App Home Screen'],
  ['/diagnostic', '🔬 Diagnostic Booking Screen'],
  ['/ambulance', '🚑 Ambulance Booking Screen'],
  ['/nursing', '🩺 Home Nursing Screen'],
  ['/packages', '📦 Health Checkup Packages'],
  ['/prescriptions', '💊 Upload Prescription Screen'],
  ['/my-bookings', '📋 Patient My Bookings'],
  ['/profile', '👤 User Profile'],
]

const FILTER_CATEGORIES = ['all', 'ambulance', 'nursing', 'diagnostic', 'doctor_booking', 'package', 'marketing']

function categoryBadge(cat: string | null) {
  const c = (cat || '').toLowerCase()
  const map: Record<string, { label: string; className: string }> = {
    ambulance: { label: 'Ambulance', className: 'border-red-200 bg-red-50 text-red-700' },
    nursing: { label: 'Nursing', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
    diagnostic: { label: 'Diagnostic', className: 'border-sky-200 bg-sky-50 text-sky-700' },
    doctor_booking: { label: 'Doctor', className: 'border-cyan-200 bg-cyan-50 text-cyan-700' },
    package: { label: 'Package', className: 'border-amber-200 bg-amber-50 text-amber-700' },
    patient_signup: { label: 'New Patient', className: 'border-violet-200 bg-violet-50 text-violet-700' },
  }
  return map[c] || { label: 'Broadcast', className: 'border-slate-200 bg-slate-100 text-slate-600' }
}

export default function AppNotificationsPage() {
  const [stats, setStats] = useState<Stats>(EMPTY_STATS)
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [socketStatus, setSocketStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting')

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [targetType, setTargetType] = useState('all')
  const [category, setCategory] = useState('marketing')
  const [redirectLink, setRedirectLink] = useState('/home')
  const [imageUrl, setImageUrl] = useState('')

  const [patients, setPatients] = useState<PatientOption[]>([])
  const [selectedPatientId, setSelectedPatientId] = useState('')
  const [patientSearch, setPatientSearch] = useState('')
  const [loadingPatients, setLoadingPatients] = useState(false)

  const [doctors, setDoctors] = useState<DoctorOption[]>([])
  const [selectedDoctorId, setSelectedDoctorId] = useState('')
  const [doctorSearch, setDoctorSearch] = useState('')
  const [loadingDoctors, setLoadingDoctors] = useState(false)

  const [isMuted, setIsMuted] = useState(false)
  const mutedRef = useRef(false)

  useEffect(() => {
    const stored = localStorage.getItem('hospital_notification_sound_muted') === 'true'
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMuted(stored)
    mutedRef.current = stored
  }, [])

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/notifications/stats', { cache: 'no-store' })
      const json = await res.json()
      if (json.success) setStats({ ...EMPTY_STATS, ...json.data })
    } catch (e) {
      console.warn('Stats load warning:', e)
    }
  }, [])

  const loadNotifications = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/v1/notifications?limit=100', { cache: 'no-store' })
      const json = await res.json()
      if (json.success) {
        setNotifications((json.data ?? []) as NotificationItem[])
        setStats((prev) => ({
          ...prev,
          totalCount: json.count ?? json.data?.length ?? 0,
          unreadCount: json.unreadCount ?? json.unread_count ?? 0,
        }))
      }
    } catch (e) {
      console.error('Failed to load notifications history:', e)
    } finally {
      setLoading(false)
    }
  }, [])

  const loadPatients = useCallback(async (query = '') => {
    try {
      setLoadingPatients(true)
      const res = await fetch(`/api/v1/notifications/patients?limit=100&search=${encodeURIComponent(query)}`, { cache: 'no-store' })
      const json = await res.json()
      if (json.success) setPatients((json.data ?? []) as PatientOption[])
    } catch (e) {
      console.error('Failed to load patients:', e)
    } finally {
      setLoadingPatients(false)
    }
  }, [])

  const loadDoctors = useCallback(async (query = '') => {
    try {
      setLoadingDoctors(true)
      const res = await fetch(`/api/v1/notifications/doctors?limit=100&search=${encodeURIComponent(query)}`, { cache: 'no-store' })
      const json = await res.json()
      if (json.success) setDoctors((json.data ?? []) as DoctorOption[])
    } catch (e) {
      console.error('Failed to load doctors:', e)
    } finally {
      setLoadingDoctors(false)
    }
  }, [])

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    void loadStats()
    void loadNotifications()
    void loadPatients()
    void loadDoctors()
    /* eslint-enable react-hooks/set-state-in-effect */

    const socket = getSocket()
    if (!socket) return

    setSocketStatus(socket.connected ? 'connected' : 'connecting')
    const onConnect = () => setSocketStatus('connected')
    const onDisconnect = () => setSocketStatus('disconnected')
    const onIncoming = (notif: Partial<NotificationItem> | null) => {
      if (!notif) return
      if (!mutedRef.current) playNotificationChime()
      setNotifications((prev) => [
        {
          id: notif.id ?? Date.now(),
          title: notif.title ?? 'Hospital Notification',
          description: notif.description ?? '',
          category: notif.category ?? 'general',
          target_type: notif.target_type ?? 'all',
          redirect_link: notif.redirect_link ?? null,
          image_url: null,
          is_read: false,
          created_at: notif.created_at ?? new Date().toISOString(),
        },
        ...prev,
      ])
      setStats((prev) => ({ ...prev, totalCount: prev.totalCount + 1, unreadCount: prev.unreadCount + 1 }))
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('hospital_notification', onIncoming)
    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('hospital_notification', onIncoming)
    }
  }, [loadStats, loadNotifications, loadPatients, loadDoctors])

  const toggleSound = () => {
    const next = !isMuted
    setIsMuted(next)
    mutedRef.current = next
    localStorage.setItem('hospital_notification_sound_muted', String(next))
    if (next) toast.info('Notification chime muted 🔕')
    else {
      playNotificationChime()
      toast.success('Notification chime enabled 🔔')
    }
  }

  const testChime = () => {
    playNotificationChime()
    toast.info('Testing hospital chime 🎶')
  }

  const sendNotification = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !description.trim()) {
      void Swal.fire({ icon: 'warning', title: 'Missing Fields', text: 'Please enter both Title and Message.' })
      return
    }
    if (targetType === 'individual_patient' && !selectedPatientId) {
      void Swal.fire({ icon: 'warning', title: 'Select a Patient', text: 'Please choose an individual patient.' })
      return
    }
    if (targetType === 'individual_doctor' && !selectedDoctorId) {
      void Swal.fire({ icon: 'warning', title: 'Select a Doctor', text: 'Please choose an individual doctor.' })
      return
    }

    setSending(true)
    try {
      const targetIds =
        targetType === 'individual_patient' && selectedPatientId
          ? [Number(selectedPatientId)]
          : targetType === 'individual_doctor' && selectedDoctorId
            ? [Number(selectedDoctorId)]
            : null

      const res = await fetch('/api/v1/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          target_type: targetType,
          target_ids: targetIds,
          category,
          redirect_link: redirectLink,
          image_url: imageUrl.trim() || null,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to dispatch notification')

      void Swal.fire({
        icon: 'success',
        title: 'Push Broadcast Sent 🚀',
        html: `<div style="text-align:left;font-size:13px"><p><strong>Audience:</strong> ${targetType}</p><p><strong>Category:</strong> ${category}</p><p><strong>Title:</strong> ${title}</p><p style="color:#16a34a">Devices reached: ${json.data?.successCount ?? 0} / ${json.data?.tokens ?? 0}</p></div>`,
        confirmButtonColor: '#2563eb',
      })

      setTitle('')
      setDescription('')
      setImageUrl('')
      setSelectedPatientId('')
      setSelectedDoctorId('')
      await Promise.all([loadNotifications(), loadStats()])
    } catch (err) {
      void Swal.fire({
        icon: 'error',
        title: 'Broadcast Error',
        text: err instanceof Error ? err.message : 'Server error while sending push notification.',
      })
    } finally {
      setSending(false)
    }
  }

  const deleteNotification = async (id: number) => {
    const result = await Swal.fire({
      title: 'Delete Notification?',
      text: 'This will remove this alert from the history log.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, delete it',
    })
    if (!result.isConfirmed) return
    try {
      const res = await fetch(`/api/v1/notifications/${id}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error('Failed')
      setNotifications((prev) => prev.filter((n) => n.id !== id))
      setStats((prev) => ({ ...prev, totalCount: Math.max(0, prev.totalCount - 1) }))
      toast.success('Notification removed')
    } catch {
      toast.error('Failed to delete notification')
    }
  }

  const clearAll = async () => {
    const result = await Swal.fire({
      title: 'Clear All Notification History?',
      text: 'All stored notifications will be permanently deleted.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, clear all',
    })
    if (!result.isConfirmed) return
    try {
      const res = await fetch('/api/v1/notifications/clear-all', { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error('Failed')
      setNotifications([])
      setStats((prev) => ({ ...prev, totalCount: 0, unreadCount: 0 }))
      toast.success('All notification records cleared')
    } catch {
      toast.error('Failed to clear notifications')
    }
  }

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return notifications.filter((n) => {
      if (categoryFilter !== 'all' && (n.category || '').toLowerCase() !== categoryFilter) return false
      if (!q) return true
      return (n.title || '').toLowerCase().includes(q) || (n.description || '').toLowerCase().includes(q)
    })
  }, [notifications, categoryFilter, searchTerm])

  const statsCards = [
    { label: 'Total Broadcasts', value: stats.totalCount, sub: 'Logged in system', icon: Megaphone, color: '#2563eb', bg: '#eff6ff' },
    { label: 'Registered App Patients', value: stats.totalPatients, sub: `${stats.patientsWithFcm} with push tokens`, icon: Smartphone, color: '#16a34a', bg: '#f0fdf4' },
    { label: 'Active Push Tokens', value: stats.totalActiveTokens || stats.patientsWithFcm + stats.doctorsWithFcm, sub: `${stats.patientsWithFcm} patients · ${stats.doctorsWithFcm} doctors`, icon: BellRing, color: '#d97706', bg: '#fefce8' },
    { label: 'Unread Notifications', value: stats.unreadCount, sub: 'Pending admin review', icon: MailOpen, color: '#9333ea', bg: '#faf5ff' },
  ]

  return (
    <div className="flex flex-col gap-3" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}>
      {/* ---------------------------------------------------------------- hero */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-[#070b1a] px-5 py-4 text-white shadow-xl shadow-indigo-950/30">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:34px_34px]"
          aria-hidden
        />
        <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-sky-500/35" aria-hidden />
        <div className="orb left-[-3rem] bottom-[-8rem] h-64 w-64 bg-fuchsia-500/25" aria-hidden />

        <div className="relative flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 via-blue-500 to-indigo-600 shadow-lg shadow-sky-500/40">
              <Megaphone className="h-6 w-6" />
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-400 ring-2 ring-[#070b1a]">
                <Radio className="h-2.5 w-2.5 text-emerald-950" />
              </span>
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.28em] text-sky-300">
                <Sparkles className="h-3 w-3" /> App Push Broadcast
              </p>
              <h1 className="mt-1 truncate text-xl font-black tracking-tight">
                Mobile App Push Notifications{' '}
                <span className="bg-gradient-to-r from-sky-300 to-fuchsia-300 bg-clip-text text-transparent">
                  &amp; Broadcast Center
                </span>
              </h1>
              <p className="mt-1 truncate text-[11.5px] font-semibold text-slate-300">
                Firebase push alerts to patients &amp; doctors, deep links and delivery logs
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 backdrop-blur ${
                socketStatus === 'connected'
                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                  : 'border-amber-400/30 bg-amber-400/10 text-amber-200'
              }`}
            >
              {socketStatus === 'connected' ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <Loader2 className="h-3 w-3 animate-spin" />
              )}
              {socketStatus === 'connected' ? 'Live connected' : 'Reconnecting…'}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 backdrop-blur ${
                stats.firebase.configured
                  ? 'border-sky-400/30 bg-sky-400/10 text-sky-200'
                  : 'border-amber-400/30 bg-amber-400/10 text-amber-200'
              }`}
            >
              <Flame className="h-3 w-3" />
              FCM {stats.firebase.configured ? 'ready' : 'not configured'}
            </span>
          </div>

          <div className="ml-auto flex shrink-0 flex-wrap items-center gap-1.5">
            <Link
              href="/app-settings"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.07] px-3 py-2 text-[10.5px] font-black text-white backdrop-blur transition hover:bg-white/15"
            >
              <Settings className="h-3.5 w-3.5" /> Firebase Settings
            </Link>
            <button
              type="button"
              onClick={testChime}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.07] px-3 py-2 text-[10.5px] font-black text-white backdrop-blur transition hover:bg-white/15"
            >
              <Volume2 className="h-3.5 w-3.5" /> Test Chime
            </button>
            <button
              type="button"
              onClick={toggleSound}
              title={isMuted ? 'Unmute notification sound' : 'Mute notification sound'}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[10.5px] font-black transition ${
                isMuted
                  ? 'bg-red-500/85 text-white hover:bg-red-500'
                  : 'bg-emerald-500/85 text-white hover:bg-emerald-500'
              }`}
            >
              {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {isMuted ? 'Muted' : 'Audio on'}
            </button>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- KPI tiles */}
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {statsCards.map((s) => {
          const Icon = s.icon
          return (
            <div
              key={s.label}
              className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <span
                className="absolute inset-x-0 top-0 h-1"
                style={{ background: `linear-gradient(90deg, ${s.color}, ${s.color}66)` }}
                aria-hidden
              />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">
                    {s.label}
                  </p>
                  <p className="mt-1 text-2xl font-black tabular-nums" style={{ color: s.color }}>
                    {s.value}
                  </p>
                  <p className="truncate text-[10px] font-semibold text-slate-400">{s.sub}</p>
                </div>
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: s.bg, color: s.color }}
                >
                  <Icon className="h-5 w-5" />
                </span>
              </div>
            </div>
          )
        })}
      </div>

      <div className="grid gap-3 xl:grid-cols-[6fr_6fr]">
        {/* compose */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-sky-50 via-white to-indigo-50 px-4 py-3">
            <h2 className="flex items-center gap-2 text-[12px] font-black text-slate-800">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-600 text-white shadow-sm">
                <Send className="h-3.5 w-3.5" />
              </span>
              Compose Push Notification
            </h2>
            <span className="rounded-full border border-sky-200 bg-white px-2 py-0.5 text-[9px] font-black text-sky-700">
              FCM HTTP v1
            </span>
          </div>
          <div className="grid gap-4 p-4 lg:grid-cols-[1fr_248px]">
          <form onSubmit={sendNotification} className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Target Audience</span>
              <select value={targetType} onChange={(e) => setTargetType(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-700 outline-none focus:border-sky-400 focus:bg-white">
                {TARGET_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>

            {targetType === 'individual_patient' ? (
              <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
                <p className="mb-2 text-[9.5px] font-black uppercase tracking-wider text-sky-700">Select Patient</p>
                <input value={patientSearch} onChange={(e) => { setPatientSearch(e.target.value); void loadPatients(e.target.value) }} placeholder="Search by name or phone…" className="mb-2 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-sky-400" />
                <select value={selectedPatientId} onChange={(e) => setSelectedPatientId(e.target.value)} className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] text-slate-700 outline-none">
                  <option value="">— Choose Patient —</option>
                  {patients.map((p) => <option key={p.id} value={p.id}>{p.name || 'Unnamed'} ({p.phone || 'No phone'}) {p.has_fcm ? '✅ App installed' : '⚠️ No token'}</option>)}
                </select>
                {loadingPatients ? <p className="mt-1 text-[9.5px] text-slate-500">Searching…</p> : null}
              </div>
            ) : null}

            {targetType === 'individual_doctor' ? (
              <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
                <p className="mb-2 text-[9.5px] font-black uppercase tracking-wider text-sky-700">Select Doctor</p>
                <input value={doctorSearch} onChange={(e) => { setDoctorSearch(e.target.value); void loadDoctors(e.target.value) }} placeholder="Search by name, qualification or phone…" className="mb-2 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-sky-400" />
                <select value={selectedDoctorId} onChange={(e) => setSelectedDoctorId(e.target.value)} className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] text-slate-700 outline-none">
                  <option value="">— Choose Doctor —</option>
                  {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.name || 'Unnamed'} ({d.qualification || d.phone || 'Doctor'}) {d.has_fcm ? '✅ App installed' : '⚠️ No token'}</option>)}
                </select>
                {loadingDoctors ? <p className="mt-1 text-[9.5px] text-slate-500">Searching…</p> : null}
              </div>
            ) : null}

            <label className="block">
              <span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Notification Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-700 outline-none focus:border-sky-400 focus:bg-white">
                {CATEGORY_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Notification Title *</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required placeholder="e.g. 50% Off Full Body Health Checkup!" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-700 outline-none focus:border-sky-400 focus:bg-white" />
              <span className="float-right text-[9px] text-slate-400">{title.length}/100</span>
            </label>

            <label className="block">
              <span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Message Body *</span>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} maxLength={500} required placeholder="Enter the detailed message patients & doctors will see in their push notification tray…" className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11.5px] font-semibold text-slate-700 outline-none focus:border-sky-400 focus:bg-white" />
              <span className="float-right text-[9px] text-slate-400">{description.length}/500</span>
            </label>

            <label className="block">
              <span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Tap Action: App Screen To Open</span>
              <select value={redirectLink} onChange={(e) => setRedirectLink(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-700 outline-none focus:border-sky-400 focus:bg-white">
                {REDIRECT_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-slate-500">Banner Image URL (Optional)</span>
              <input type="url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://example.com/banner.jpg" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-700 outline-none focus:border-sky-400 focus:bg-white" />
              {imageUrl ? (
                <span className="mt-2 flex justify-center rounded-lg border border-slate-200 bg-slate-50 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageUrl} alt="Preview" className="max-h-24 max-w-full rounded-md object-contain" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                </span>
              ) : null}
            </label>

            <button type="submit" disabled={sending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 px-4 py-2.5 text-[12px] font-black text-white shadow-lg shadow-sky-500/25 transition hover:brightness-110 disabled:opacity-50">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {sending ? 'Broadcasting Push Notification…' : 'Send Push Broadcast Now'}
            </button>
          </form>

          {/* live phone preview */}
          <aside className="hidden lg:block">
            <div className="sticky top-2">
              <p className="mb-2 flex items-center gap-1.5 text-[9px] font-black uppercase tracking-wider text-slate-400">
                <Smartphone className="h-3 w-3" /> Lock-screen preview
              </p>
              <div className="overflow-hidden rounded-[22px] border-[6px] border-slate-900 bg-slate-900 shadow-xl">
                <div className="flex items-center justify-between px-3 py-1 text-[8px] font-bold text-white/80">
                  <span>9:41</span>
                  <span className="flex items-center gap-1">
                    <span className="h-1 w-1 rounded-full bg-white/70" />
                    <span className="h-1 w-1 rounded-full bg-white/70" />
                    <span className="h-1.5 w-3 rounded-sm bg-white/70" />
                  </span>
                </div>
                <div className="min-h-[300px] bg-gradient-to-b from-slate-800 to-slate-900 px-3 py-3">
                  <p className="mb-2 text-center text-[8px] font-bold text-white/50">
                    {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' })}
                  </p>
                  <div className="overflow-hidden rounded-xl bg-white/95 shadow-lg backdrop-blur">
                    <div className="flex items-center gap-1.5 border-b border-slate-100 px-2 py-1.5">
                      <span className="flex h-4 w-4 items-center justify-center rounded-[5px] bg-gradient-to-br from-sky-500 to-indigo-600 text-white">
                        <Megaphone className="h-2.5 w-2.5" />
                      </span>
                      <span className="text-[8px] font-black uppercase tracking-wide text-slate-500">
                        Lords App · now
                      </span>
                    </div>
                    {imageUrl ? (
                      <div className="bg-slate-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imageUrl}
                          alt=""
                          className="h-20 w-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none'
                          }}
                        />
                      </div>
                    ) : (
                      <div className="flex h-12 items-center justify-center gap-1 bg-gradient-to-r from-sky-50 to-indigo-50 text-sky-400">
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span className="text-[8px] font-bold">Banner image</span>
                      </div>
                    )}
                    <div className="px-2 py-1.5">
                      <p className="line-clamp-2 text-[9.5px] font-black leading-tight text-slate-900">
                        {title || 'Notification title'}
                      </p>
                      <p className="mt-0.5 line-clamp-3 text-[8.5px] leading-snug text-slate-600">
                        {description || 'Your message body appears here on the patient’s lock screen and notification tray.'}
                      </p>
                      {redirectLink && redirectLink !== '/home' ? (
                        <span className="mt-1 inline-flex items-center gap-0.5 rounded bg-sky-50 px-1 py-px text-[8px] font-black text-sky-700">
                          <ExternalLink className="h-2 w-2" /> {redirectLink}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-2 rounded-lg bg-white/10 px-2 py-1.5 text-[8px] font-bold text-white/70">
                    <span className="text-white/50">Audience · </span>
                    {targetType === 'individual_patient'
                      ? '1 patient'
                      : targetType === 'individual_doctor'
                        ? '1 doctor'
                        : 'All app users'}
                    <span className="mx-1 text-white/30">|</span>
                    <span className="capitalize">{category.replace('_', ' ')}</span>
                  </div>
                </div>
              </div>
              <p className="mt-2 rounded-lg bg-slate-50 px-2 py-1.5 text-[9px] font-semibold leading-relaxed text-slate-500">
                Preview only — the device renders the real push from Firebase with this title, body, image and tap link.
              </p>
            </div>
          </aside>
          </div>
        </section>

        {/* right: firebase + history */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 border-l-4 border-l-amber-400 bg-white p-3 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><Flame className="h-5 w-5" /></span>
              <div>
                <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">Firebase Cloud Messaging</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-black ${stats.firebase.configured ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${stats.firebase.configured ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    {stats.firebase.configured ? 'Configured' : 'Not configured'}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-slate-500">{stats.firebase.projectId}</span>
                  <span className="text-[9.5px] text-slate-400">{stats.firebase.fileName}</span>
                </div>
              </div>
            </div>
            <Link href="/app-settings" className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-[10px] font-black text-amber-700 transition hover:bg-amber-100">
              <Settings className="h-3.5 w-3.5" /> Configure
            </Link>
          </div>

          <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-indigo-50 via-white to-sky-50 px-4 py-3">
              <h2 className="flex items-center gap-2 text-[12px] font-black text-slate-800">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
                  <Clock className="h-3.5 w-3.5" />
                </span>
                Notification History
                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-black text-indigo-700 tabular-nums">
                  {filtered.length}
                </span>
              </h2>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => void loadNotifications()} title="Refresh" className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50">
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                {notifications.length > 0 ? (
                  <button type="button" onClick={() => void clearAll()} className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[10px] font-black text-red-600 transition hover:bg-red-100">
                    <Trash2 className="h-3 w-3" /> Clear log
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-2">
              <div className="relative min-w-[170px] flex-1">
                <BellRing className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                <input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search title or body…" className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-7 pr-7 text-[11px] font-semibold text-slate-700 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100" />
                {searchTerm ? (
                  <button type="button" onClick={() => setSearchTerm('')} title="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    <X className="h-3 w-3" />
                  </button>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1">
                {FILTER_CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategoryFilter(c)}
                    className={`rounded-full px-2.5 py-1 text-[9.5px] font-black capitalize transition ${
                      categoryFilter === c
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700'
                    }`}
                  >
                    {c.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div className="theme-scroll max-h-[520px] min-h-0 flex-1 overflow-auto">
              <table className="w-full min-w-[620px] border-collapse text-left">
                <thead className="sticky top-0 z-10 bg-slate-100/95 text-[9px] font-black uppercase tracking-wider text-slate-500 backdrop-blur">
                  <tr>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Target</th>
                    <th className="px-3 py-2">Content</th>
                    <th className="px-3 py-2">Timestamp</th>
                    <th className="px-3 py-2 text-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && notifications.length === 0 ? (
                    <tr><td colSpan={5} className="px-3 py-12 text-center text-[11px] font-bold text-slate-400"><Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />Loading notifications…</td></tr>
                  ) : filtered.length === 0 ? (
                    <tr><td colSpan={5} className="px-3 py-14 text-center">
                      <span className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-300"><BellRing className="h-5 w-5" /></span>
                      <p className="text-[11.5px] font-black text-slate-500">No notifications found</p>
                      <p className="text-[10px] font-semibold text-slate-400">Send your first broadcast or change the filters.</p>
                    </td></tr>
                  ) : filtered.map((n) => {
                    const badge = categoryBadge(n.category)
                    return (
                      <tr key={n.id} className="border-t border-slate-100 align-top transition hover:bg-sky-50/40">
                        <td className="px-3 py-2.5">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-[9px] font-black ${badge.className}`}>{badge.label}</span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[9px] font-bold capitalize text-slate-600">
                            <Users className="h-2.5 w-2.5" />
                            {(n.target_type || 'all').replace('individual_', '')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="text-[11.5px] font-black leading-snug text-slate-800">{n.title}</p>
                          <p className="mt-0.5 line-clamp-2 max-w-[320px] text-[10.5px] leading-snug text-slate-500">{n.description}</p>
                          {n.redirect_link ? <p className="mt-1 inline-flex items-center gap-1 rounded bg-sky-50 px-1 py-px text-[9px] font-bold text-sky-700"><ExternalLink className="h-2.5 w-2.5" />{n.redirect_link}</p> : null}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <p className="text-[10px] font-bold text-slate-600">{n.created_at ? new Date(n.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '-'}</p>
                          <p className="text-[9.5px] font-semibold text-slate-400">{n.created_at ? new Date(n.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '-'}</p>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <button type="button" onClick={() => void deleteNotification(n.id)} title="Delete notification" className="rounded-lg border border-red-200 p-1.5 text-red-500 transition hover:bg-red-50 hover:text-red-600"><Trash2 className="h-3 w-3" /></button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
