'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Building2, LogIn, Mail, Stethoscope } from 'lucide-react'
import AuthShell, {
  authButtonClass,
  authFieldClass,
  authLabelClass,
} from '@/components/auth/auth-shell'
import PasswordInput from '@/components/auth/password-input'

export const DOCTOR_TOKEN_KEY = 'appstromed_doctor_token'
export const DOCTOR_INFO_KEY = 'appstromed_doctor_profile'

type HospitalChoice = {
  hospitalId: number
  hospitalCode: string | null
  hospitalName: string
}

/**
 * Public Doctor Web Portal Sign-In (`/doctor-login` and `/doctor-signin`).
 * Authenticates via `POST /api/v1/doctor-auth/signin` using the same Email &
 * Password configured by the hospital admin on `/doctor`.
 */
export default function DoctorLoginPage() {
  const router = useRouter()
  const [hospitalCode, setHospitalCode] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [hospitals, setHospitals] = useState<HospitalChoice[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    let cancelled = false
    const token = typeof window !== 'undefined' ? window.localStorage.getItem(DOCTOR_TOKEN_KEY) : null
    if (!token) {
      setChecking(false)
      return
    }
    fetch('/api/v1/doctor/me', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.success) router.replace('/doctor-portal')
        else if (!cancelled) {
          window.localStorage.removeItem(DOCTOR_TOKEN_KEY)
          setChecking(false)
        }
      })
      .catch(() => {
        if (!cancelled) setChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [router])

  const submit = async (e: React.FormEvent, overrideCode?: string) => {
    e.preventDefault()
    if (loading) return
    setLoading(true)
    setError(null)
    try {
      const code = (overrideCode ?? hospitalCode).trim().toUpperCase()
      const res = await fetch('/api/v1/doctor-auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          ...(code ? { hospital_code: code } : {}),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.success) {
        if (Array.isArray(data?.hospitals) && data.hospitals.length > 0) {
          setHospitals(data.hospitals)
        }
        throw new Error(data?.message || 'Doctor sign-in failed')
      }
      const token = data.token || data.access_token
      if (!token) throw new Error('Authentication token missing in response')
      window.localStorage.setItem(DOCTOR_TOKEN_KEY, token)
      window.localStorage.setItem(
        DOCTOR_INFO_KEY,
        JSON.stringify({ doctor: data.doctor, hospital: data.hospital })
      )
      router.replace('/doctor-portal')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell>
      <div className="mb-5 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-indigo-300">
          <Stethoscope className="h-3 w-3" /> Doctor Portal
        </span>
        <h1 className="mt-2 text-xl font-black text-white">Doctor Sign In</h1>
        <p className="mt-1 text-xs text-slate-400">
          Access your OPD schedule, video consultations and digital prescriptions.
        </p>
      </div>
      {checking ? (
        <div className="py-8 text-center text-sm text-slate-400">Checking existing doctor session…</div>
      ) : (
        <form onSubmit={(e) => submit(e)} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              {error}
            </div>
          )}

          {hospitals && hospitals.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3">
              <p className="text-[11px] font-bold text-amber-200">
                Select your hospital to continue:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {hospitals.map((h) => (
                  <button
                    key={h.hospitalId}
                    type="button"
                    onClick={(e) => {
                      const code = h.hospitalCode || ''
                      setHospitalCode(code)
                      submit(e, code)
                    }}
                    className="rounded-lg border border-amber-300/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-500/30"
                  >
                    {h.hospitalName} {h.hospitalCode ? `(${h.hospitalCode})` : ''}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="hospitalCode" className={authLabelClass}>
              Hospital Code <span className="text-slate-500">(optional if email is unique)</span>
            </label>
            <div className="relative">
              <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="hospitalCode"
                type="text"
                value={hospitalCode}
                onChange={(e) => setHospitalCode(e.target.value.toUpperCase())}
                placeholder="e.g. LORDS"
                className={`${authFieldClass} pl-9 uppercase`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="doctorEmail" className={authLabelClass}>
              Doctor Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="doctorEmail"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="doctor@hospital.com"
                className={`${authFieldClass} pl-9`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="doctorPassword" className={authLabelClass}>
              Password
            </label>
            <PasswordInput
              id="doctorPassword"
              value={password}
              onChange={(v) => setPassword(v)}
              placeholder="Enter password"
              className={authFieldClass}
            />
          </div>

          <button type="submit" disabled={loading} className={authButtonClass}>
            {loading ? (
              'Signing in…'
            ) : (
              <span className="inline-flex items-center justify-center gap-2">
                <LogIn className="h-4 w-4" /> Sign In as Doctor
              </span>
            )}
          </button>

          <p className="pt-2 text-center text-[11px] text-slate-400">
            <Stethoscope className="mr-1 inline h-3.5 w-3.5 text-indigo-400" />
            Credentials are managed by your Hospital Admin under <span className="text-slate-200">/doctor</span>.
          </p>
        </form>
      )}
    </AuthShell>
  )
}
