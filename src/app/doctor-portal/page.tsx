'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Ban,
  Calendar,
  Check,
  FileText,
  LogOut,
  PhoneOff,
  Play,
  Plus,
  RefreshCw,
  Search,
  Stethoscope,
  Trash2,
  Video,
  X,
} from 'lucide-react'
import { DOCTOR_INFO_KEY, DOCTOR_TOKEN_KEY } from '@/app/doctor-login/page'

type Appointment = {
  id: number
  patient_id: number
  patient_name: string
  patient_phone: string | null
  date: string
  time: string | null
  appointment_type: string | null
  booking_type: 'online' | 'offline'
  status: string
  problem: string | null
  video_enabled: boolean
  video_provider: string | null
  video_session_id: string | null
  video_status: string | null
  video_call_link: string | null
  room_id: string | null
  canJoinVideo: boolean
  doctor_joined: boolean
  patient_joined: boolean
  prescription_available: boolean
  prescription_id: number | null
}

type MedicineInput = {
  name: string
  dosage: string
  frequency: string
  duration: string
  instructions: string
}

type FilterTab = 'all' | 'today' | 'online' | 'offline' | 'pending' | 'completed'

export default function DoctorPortalPage() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)
  const [profile, setProfile] = useState<{
    doctor?: { name?: string; qualification?: string; speciality?: string }
    hospital?: { name?: string; code?: string }
  } | null>(null)
  const [videoSettings, setVideoSettings] = useState<{
    enabled?: boolean
    default_provider?: string
    max_call_duration_minutes?: number
  } | null>(null)
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null)
  const [filterTab, setFilterTab] = useState<FilterTab>('all')
  const [search, setSearch] = useState('')

  const [sessionModal, setSessionModal] = useState<Record<string, unknown> | null>(null)
  const [rxAppt, setRxAppt] = useState<Appointment | null>(null)
  const [diagnosis, setDiagnosis] = useState('')
  const [notes, setNotes] = useState('')
  const [advice, setAdvice] = useState('')
  const [followUpDate, setFollowUpDate] = useState('')
  const [medicines, setMedicines] = useState<MedicineInput[]>([
    { name: '', dosage: '', frequency: '', duration: '', instructions: '' },
  ])
  const [savingRx, setSavingRx] = useState(false)

  const loadData = useCallback(
    async (tok: string) => {
      setLoading(true)
      try {
        const headers = { Authorization: `Bearer ${tok}` }
        const [apptRes, vsRes] = await Promise.all([
          fetch('/api/v1/doctor/appointments?scope=all&type=all&status=all&limit=200', {
            headers,
            cache: 'no-store',
          }),
          fetch('/api/v1/doctor/video-settings', { headers, cache: 'no-store' }),
        ])
        if (apptRes.status === 401) {
          window.localStorage.removeItem(DOCTOR_TOKEN_KEY)
          router.replace('/doctor-login')
          return
        }
        const apptJson = await apptRes.json()
        const vsJson = await vsRes.json()
        setAppointments(apptJson.appointments || [])
        if (vsJson?.data) setVideoSettings(vsJson.data)
      } catch (e) {
        setBanner({ ok: false, text: e instanceof Error ? e.message : 'Failed to load appointments' })
      } finally {
        setLoading(false)
      }
    },
    [router]
  )

  useEffect(() => {
    const tok = window.localStorage.getItem(DOCTOR_TOKEN_KEY)
    if (!tok) {
      router.replace('/doctor-login')
      return
    }
    setToken(tok)
    try {
      const saved = window.localStorage.getItem(DOCTOR_INFO_KEY)
      if (saved) setProfile(JSON.parse(saved))
    } catch {
      // ignore
    }
    loadData(tok)
  }, [loadData, router])

  const todayStr = new Date().toISOString().slice(0, 10)
  const stats = useMemo(() => {
    const todayCount = appointments.filter((a) => a.date === todayStr).length
    const pendingCount = appointments.filter((a) => !a.status || a.status === 'pending').length
    const onlineCount = appointments.filter((a) => a.booking_type === 'online').length
    const completedCount = appointments.filter((a) => a.status === 'completed' || a.status === 'complete').length
    return { todayCount, pendingCount, onlineCount, completedCount }
  }, [appointments, todayStr])

  const filteredAppointments = useMemo(() => {
    const q = search.trim().toLowerCase()
    return appointments.filter((a) => {
      if (filterTab === 'today' && a.date !== todayStr) return false
      if (filterTab === 'online' && a.booking_type !== 'online') return false
      if (filterTab === 'offline' && a.booking_type !== 'offline') return false
      if (filterTab === 'pending' && a.status !== 'pending') return false
      if (filterTab === 'completed' && a.status !== 'completed' && a.status !== 'complete') return false
      if (q) {
        const hay = `${a.patient_name} ${a.patient_phone ?? ''} ${a.problem ?? ''} ${a.id}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [appointments, filterTab, search, todayStr])

  const updateAppointmentStatus = async (apptId: number, status: 'accepted' | 'completed' | 'cancelled') => {
    if (!token) return
    setBusyId(apptId)
    setBanner(null)
    try {
      const res = await fetch(`/api/v1/doctor/appointments/${apptId}/status`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Status update failed')
      setBanner({ ok: true, text: `Appointment #${apptId} marked ${status}.` })
      await loadData(token)
    } catch (e) {
      setBanner({ ok: false, text: e instanceof Error ? e.message : 'Status update failed' })
    } finally {
      setBusyId(null)
    }
  }

  const callVideoAction = async (apptId: number, action: 'start' | 'join' | 'end') => {
    if (!token) return
    setBusyId(apptId)
    setBanner(null)
    try {
      const res = await fetch(`/api/v1/doctor/appointments/${apptId}/video/${action}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(action === 'end' ? { end_reason: 'ended_by_doctor' } : {}),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || `Video ${action} failed`)

      if (action === 'end') {
        setBanner({
          ok: true,
          text: `Consultation #${apptId} ended (${json.data?.duration_seconds ?? 0}s).`,
        })
      } else {
        const d = json.data || {}
        const conn = (d.connection || {}) as Record<string, unknown>
        if (d.provider === 'jitsi' && typeof conn.url === 'string') {
          window.open(conn.url, '_blank', 'noopener,noreferrer')
        } else if (d.provider === 'agora' && conn.app_id && conn.channel_name && conn.token) {
          const qs = new URLSearchParams({
            appId: String(conn.app_id),
            channel: String(conn.channel_name),
            token: String(conn.token),
            uid: String(conn.uid ?? ''),
          })
          window.open(`/video/agora?${qs.toString()}`, '_blank', 'noopener,noreferrer')
        }
        setSessionModal(d)
      }
      await loadData(token)
    } catch (e) {
      setBanner({ ok: false, text: e instanceof Error ? e.message : 'Action failed' })
    } finally {
      setBusyId(null)
    }
  }

  const openPrescriptionEditor = async (a: Appointment) => {
    setRxAppt(a)
    setDiagnosis('')
    setNotes('')
    setAdvice('')
    setFollowUpDate('')
    setMedicines([{ name: '', dosage: '', frequency: '', duration: '', instructions: '' }])
    if (!token || !a.prescription_available) return
    try {
      const res = await fetch(`/api/v1/doctor/appointments/${a.id}/prescription`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const json = await res.json()
      const rx = json?.prescription
      if (rx) {
        setDiagnosis(rx.diagnosis || '')
        setNotes(rx.consultation_notes || '')
        setAdvice(rx.advice || '')
        setFollowUpDate(rx.follow_up_date || '')
        if (Array.isArray(rx.medicines) && rx.medicines.length > 0) {
          setMedicines(
            rx.medicines.map((m: Partial<MedicineInput>) => ({
              name: m.name || '',
              dosage: m.dosage || '',
              frequency: m.frequency || '',
              duration: m.duration || '',
              instructions: m.instructions || '',
            }))
          )
        }
      }
    } catch {
      // ignore
    }
  }

  const submitPrescription = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token || !rxAppt) return
    setSavingRx(true)
    setBanner(null)
    try {
      const cleanMeds = medicines.filter((m) => m.name.trim() !== '')
      const res = await fetch(`/api/v1/doctor/appointments/${rxAppt.id}/prescription`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          diagnosis,
          consultation_notes: notes,
          advice,
          follow_up_date: followUpDate || null,
          medicines: cleanMeds,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Could not save prescription')
      setBanner({ ok: true, text: `Prescription saved for Appointment #${rxAppt.id} & patient notified.` })
      setRxAppt(null)
      await loadData(token)
    } catch (err) {
      setBanner({ ok: false, text: err instanceof Error ? err.message : 'Could not save prescription' })
    } finally {
      setSavingRx(false)
    }
  }

  const signOut = () => {
    window.localStorage.removeItem(DOCTOR_TOKEN_KEY)
    window.localStorage.removeItem(DOCTOR_INFO_KEY)
    router.replace('/doctor-login')
  }

  return (
    <div className="min-h-screen bg-slate-950 p-4 text-slate-100 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/90 px-5 py-4 shadow-xl">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow">
              <Stethoscope className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-base font-black text-white">
                {profile?.doctor?.name ?? 'Telemedicine Doctor Portal'}
              </h1>
              <p className="text-xs text-slate-400">
                {profile?.hospital?.name ?? 'Hospital'}{' '}
                {profile?.hospital?.code ? `(${profile.hospital.code})` : ''} · Active Video Provider:{' '}
                <span className="font-bold uppercase text-indigo-300">
                  {videoSettings?.default_provider ?? 'jitsi'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => token && loadData(token)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          </div>
        </header>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
            <p className="text-[11px] font-bold text-slate-400">Today&apos;s Visits</p>
            <p className="mt-1 text-2xl font-black text-white">{stats.todayCount}</p>
          </div>
          <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4">
            <p className="text-[11px] font-bold text-amber-300">Pending Review</p>
            <p className="mt-1 text-2xl font-black text-amber-200">{stats.pendingCount}</p>
          </div>
          <div className="rounded-2xl border border-violet-500/20 bg-violet-500/10 p-4">
            <p className="text-[11px] font-bold text-violet-300">Online Video</p>
            <p className="mt-1 text-2xl font-black text-violet-200">{stats.onlineCount}</p>
          </div>
          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4">
            <p className="text-[11px] font-bold text-emerald-300">Completed</p>
            <p className="mt-1 text-2xl font-black text-emerald-200">{stats.completedCount}</p>
          </div>
        </div>

        {banner && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
              banner.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
            }`}
          >
            {banner.text}
          </div>
        )}

        <section className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 shadow-xl">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', `All (${appointments.length})`],
                  ['today', `Today (${stats.todayCount})`],
                  ['online', 'Video Calls'],
                  ['offline', 'OPD Visits'],
                  ['pending', `Pending (${stats.pendingCount})`],
                  ['completed', `Completed (${stats.completedCount})`],
                ] as Array<[FilterTab, string]>
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilterTab(k)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    filterTab === k
                      ? 'bg-indigo-600 text-white'
                      : 'border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search patient, phone, ID…"
                className="w-full rounded-xl border border-white/10 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading appointments…</div>
          ) : filteredAppointments.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              <Calendar className="mx-auto mb-2 h-6 w-6 text-slate-500" />
              No matching appointments found.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAppointments.map((a) => {
                const isDone = a.status === 'completed' || a.status === 'complete' || a.status === 'cancelled'
                return (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/60 p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white">{a.patient_name}</span>
                        <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-200">
                          #{a.id} · {a.appointment_type ?? a.booking_type}
                        </span>
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-200">
                          {a.status}
                        </span>
                        {a.video_status && (
                          <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-violet-200">
                            Video: {a.video_status} ({a.video_provider})
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">
                        {a.date} {a.time ? `at ${a.time}` : ''} · {a.patient_phone || 'No phone'}
                        {a.problem ? ` · "${a.problem}"` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {a.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busyId === a.id}
                          onClick={() => updateAppointmentStatus(a.id, 'accepted')}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" /> Accept
                        </button>
                      )}

                      {a.booking_type === 'online' && !isDone && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === a.id}
                            onClick={() => callVideoAction(a.id, a.video_session_id ? 'join' : 'start')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                          >
                            {a.video_session_id ? (
                              <>
                                <Video className="h-3.5 w-3.5" /> Join Video
                              </>
                            ) : (
                              <>
                                <Play className="h-3.5 w-3.5" /> Start Video
                              </>
                            )}
                          </button>
                          {a.video_session_id && (
                            <button
                              type="button"
                              disabled={busyId === a.id}
                              onClick={() => callVideoAction(a.id, 'end')}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                            >
                              <PhoneOff className="h-3.5 w-3.5" /> End Call
                            </button>
                          )}
                        </>
                      )}

                      {!isDone && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === a.id}
                            onClick={() => updateAppointmentStatus(a.id, 'completed')}
                            className="inline-flex items-center gap-1 rounded-xl border border-sky-500/30 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" /> Complete
                          </button>
                          <button
                            type="button"
                            disabled={busyId === a.id}
                            onClick={() => updateAppointmentStatus(a.id, 'cancelled')}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                          >
                            <Ban className="h-3.5 w-3.5" /> Cancel
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => void openPrescriptionEditor(a)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                      >
                        <FileText className="h-3.5 w-3.5" />{' '}
                        {a.prescription_available ? 'Edit Rx' : 'Write Rx'}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {sessionModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-black text-white">Active Video Session Credentials</h3>
                <button
                  type="button"
                  onClick={() => setSessionModal(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <pre className="max-h-80 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] text-emerald-300">
                {JSON.stringify(sessionModal, null, 2)}
              </pre>
            </div>
          </div>
        )}

        {rxAppt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <form
              onSubmit={submitPrescription}
              className="max-h-[90vh] w-full max-w-2xl space-y-3 overflow-y-auto rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-white">
                  Prescription — {rxAppt.patient_name} (Appt #{rxAppt.id})
                </h3>
                <button
                  type="button"
                  onClick={() => setRxAppt(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <input
                type="text"
                placeholder="Diagnosis"
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white"
              />

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300">Medicines</span>
                  <button
                    type="button"
                    onClick={() =>
                      setMedicines((m) => [
                        ...m,
                        { name: '', dosage: '', frequency: '', duration: '', instructions: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2 py-1 text-[11px] font-bold text-white"
                  >
                    <Plus className="h-3 w-3" /> Add Medicine
                  </button>
                </div>
                {medicines.map((med, i) => (
                  <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-slate-950 p-2.5 sm:grid-cols-5">
                    <input
                      placeholder="Medicine"
                      value={med.name}
                      onChange={(e) =>
                        setMedicines((arr) =>
                          arr.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x))
                        )
                      }
                      className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white"
                    />
                    <input
                      placeholder="Dosage"
                      value={med.dosage}
                      onChange={(e) =>
                        setMedicines((arr) =>
                          arr.map((x, idx) => (idx === i ? { ...x, dosage: e.target.value } : x))
                        )
                      }
                      className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white"
                    />
                    <input
                      placeholder="Frequency"
                      value={med.frequency}
                      onChange={(e) =>
                        setMedicines((arr) =>
                          arr.map((x, idx) => (idx === i ? { ...x, frequency: e.target.value } : x))
                        )
                      }
                      className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white"
                    />
                    <input
                      placeholder="Duration"
                      value={med.duration}
                      onChange={(e) =>
                        setMedicines((arr) =>
                          arr.map((x, idx) => (idx === i ? { ...x, duration: e.target.value } : x))
                        )
                      }
                      className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white"
                    />
                    <div className="flex gap-1">
                      <input
                        placeholder="Notes"
                        value={med.instructions}
                        onChange={(e) =>
                          setMedicines((arr) =>
                            arr.map((x, idx) => (idx === i ? { ...x, instructions: e.target.value } : x))
                          )
                        }
                        className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white"
                      />
                      {medicines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setMedicines((arr) => arr.filter((_, idx) => idx !== i))}
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <textarea
                rows={2}
                placeholder="Consultation notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white"
              />

              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Advice"
                  value={advice}
                  onChange={(e) => setAdvice(e.target.value)}
                  className="rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white"
                />
                <input
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRxAppt(null)}
                  className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRx}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {savingRx ? 'Saving…' : 'Save & Notify Patient'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
