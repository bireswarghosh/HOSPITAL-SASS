'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { HeartPulse, Lock, LogIn, Phone } from 'lucide-react'
import AuthShell, {
  authButtonClass,
  authFieldClass,
  authLabelClass,
} from '@/components/auth/auth-shell'
import PasswordInput from '@/components/auth/password-input'

/**
 * Public patient portal sign-in (`/patient-login`). Booking App patients sign
 * in with their mobile number (or email) plus app password - the same
 * credentials as the mobile app. A successful sign-in mints the
 * `patient_session` cookie and lands on the `/patient` panel.
 */
export default function PatientLoginPage() {
  const router = useRouter()
  const [mobileNo, setMobileNo] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    let cancelled = false
    fetch('/api/v1/patient/session', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.success) router.replace('/patient')
        else if (!cancelled) setChecking(false)
      })
      .catch(() => {
        if (!cancelled) setChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [router])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    setLoading(true)
    setError(null)
    try {
      const r = await fetch('/api/v1/patient/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobileNo: mobileNo.trim(), password }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Sign in failed')
      router.replace('/patient')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      footer={
        <p>
          Hospital staff?{' '}
          <a href="/login" className="font-semibold text-sky-600 hover:underline">
            Staff sign-in
          </a>
        </p>
      }
    >
      <div className="mb-6 flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 via-blue-500 to-cyan-400 text-white shadow-lg shadow-sky-500/30">
          <HeartPulse className="h-6 w-6" />
        </span>
        <div>
          <h2 className="text-xl font-black text-slate-900 auth-dark:text-white">Patient Portal</h2>
          <p className="text-xs font-medium text-slate-500">
            Appointments, reports, cards &amp; more — in your browser.
          </p>
        </div>
      </div>

      {checking ? (
        <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm font-medium text-slate-500">
          Checking your session…
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}
          <label className="block">
            <span className={authLabelClass}>Mobile number or email</span>
            <span className="relative mt-1.5 block">
              <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={mobileNo}
                onChange={(e) => setMobileNo(e.target.value)}
                placeholder="9876543210"
                autoComplete="username"
                maxLength={100}
                className={`${authFieldClass} pr-3 pl-10`}
              />
            </span>
          </label>
          <label className="block">
            <span className={authLabelClass}>Password</span>
            <span className="mt-1.5 block">
              <PasswordInput
                value={password}
                onChange={setPassword}
                placeholder="Your app password"
                autoComplete="current-password"
                icon={<Lock className="h-4 w-4" />}
              />
            </span>
          </label>
          <button type="submit" disabled={loading} className={authButtonClass}>
            <LogIn className="h-4 w-4" />
            {loading ? 'Signing in…' : 'Sign in as patient'}
          </button>
          <p className="text-center text-xs text-slate-400">
            Use the same login as the hospital mobile app.
          </p>
        </form>
      )}
    </AuthShell>
  )
}
