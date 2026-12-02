'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Crown,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react'
import SuperAdminShell, {
  adminButtonClass,
  adminFieldClass,
  adminLabelClass,
} from '@/components/auth/super-admin-shell'
import PasswordInput from '@/components/auth/password-input'

/**
 * `POST /api/saas/auth/login` and `/api/saas/auth/2fa`.
 *
 * Deliberately a separate screen from `/login` so this one has no dependency on
 * the hospital auth shell's branding, its self-registration view, or its
 * localStorage "remember me" key. A platform operator's remembered username
 * must not sit in the same browser storage as a hospital account's.
 */

type ApiResponse = {
  message?: string
  mfaRequired?: boolean
  tempToken?: string
}

function Message({ text }: { text: string }) {
  if (!text) return null
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 auth-dark:border-red-500/25 auth-dark:bg-red-500/10 auth-dark:text-red-300"
    >
      <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
      <span>{text}</span>
    </p>
  )
}

export default function SaasAdminLoginPage() {
  const router = useRouter()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [mfaCode, setMfaCode] = useState('')
  const [tempToken, setTempToken] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/saas/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, rememberMe }),
      })
      const data: ApiResponse = await res.json()
      if (!res.ok) {
        setError(data.message ?? 'Login failed')
        setLoading(false)
        return
      }
      if (data.mfaRequired && data.tempToken) {
        setTempToken(data.tempToken)
        setLoading(false)
        return
      }
      // Always a fixed destination, never a `from` parameter. Honouring a
      // caller-supplied path here would be an open redirect on the most
      // privileged entry point in the system.
      router.push('/saas-admin')
      router.refresh()
    } catch {
      setError('Network error. Please try again.')
      setLoading(false)
    }
  }

  async function handleMfa(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/saas/auth/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tempToken, code: mfaCode }),
      })
      const data: ApiResponse = await res.json()
      if (!res.ok) {
        setError(data.message ?? 'Invalid code')
        setLoading(false)
        return
      }
      router.push('/saas-admin')
      router.refresh()
    } catch {
      setError('Network error. Please try again.')
      setLoading(false)
    }
  }

  return (
    <SuperAdminShell
      footer={
        tempToken ? null : (
          <>
            <p className="text-xs text-slate-400 auth-dark:text-slate-500">
              Unauthorized access attempts are logged and monitored
            </p>
            <p className="mt-2">
              Hospital staff?{' '}
              <Link
                href="/login"
                className="font-medium text-[var(--saas-primary,#ef4444)] transition-colors hover:brightness-110 auth-dark:text-[var(--saas-primary,#ef4444)] auth-dark:hover:brightness-110"
              >
                Sign in here
              </Link>
            </p>
          </>
        )
      }
    >
      {tempToken ? (
        <form onSubmit={handleMfa} className="space-y-6">
          <div className="mb-6">
            <div className="mb-3 flex items-center gap-2">
              <ShieldCheck className="h-6 w-6 text-[var(--saas-primary,#ef4444)] auth-dark:text-[var(--saas-primary,#ef4444)]" aria-hidden />
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 auth-dark:text-white">
                Two-factor verification
              </h2>
            </div>
            <p className="text-sm text-slate-500 auth-dark:text-slate-400">
              Enter the 6-digit code from your authenticator app.
            </p>
          </div>

          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            autoFocus
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            placeholder="6-digit code"
            className={`${adminFieldClass} px-4 text-center text-lg tracking-widest`}
            required
          />

          <Message text={error} />

          <button type="submit" disabled={loading} className={adminButtonClass}>
            <span className="inline-flex items-center justify-center gap-2">
              {loading ? 'Verifying...' : 'Verify'}
              {!loading && (
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTempToken(null)
              setMfaCode('')
              setError('')
            }}
            className="flex w-full items-center justify-center gap-1.5 text-xs text-slate-500 transition-colors hover:text-[var(--saas-primary,#ef4444)] auth-dark:text-slate-400 auth-dark:hover:text-red-400"
          >
            <ArrowLeft size={14} aria-hidden />
            Use a different account
          </button>
        </form>
      ) : (
        <form onSubmit={handleLogin} className="space-y-6">
          <div className="mb-7">
            <div className="mb-2 flex items-center gap-2">
              <Crown className="h-6 w-6 text-[var(--saas-primary,#ef4444)] auth-dark:text-[var(--saas-primary,#ef4444)]" aria-hidden />
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 auth-dark:text-white">
                Super Admin
              </h2>
            </div>
            <p className="text-sm text-slate-500 auth-dark:text-slate-400">
              Enter your credentials to access the admin panel
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="username" className={adminLabelClass}>
              Username
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute start-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 auth-dark:text-slate-500" />
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Super-admin username"
                autoComplete="username"
                required
                autoFocus
                className={adminFieldClass}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="password" className={adminLabelClass}>
              Password
            </label>
            <PasswordInput
              id="password"
              value={password}
              onChange={setPassword}
              placeholder="••••••••"
              autoComplete="current-password"
              fieldClassName={adminFieldClass}
              icon={<Lock className="h-5 w-5" />}
              toggleClassName="text-slate-400 transition-colors hover:text-slate-600 auth-dark:hover:text-slate-200"
            />
          </div>

          <label
            htmlFor="remember"
            className="flex w-fit cursor-pointer items-center gap-2.5 select-none"
          >
            <span className="relative flex h-5 w-5 items-center justify-center">
              <input
                type="checkbox"
                id="remember"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="auth-checkbox peer h-5 w-5 cursor-pointer appearance-none rounded-md border border-slate-300 transition-colors checked:border-[var(--saas-primary,#ef4444)] checked:bg-[var(--saas-primary,#ef4444)] auth-dark:border-white/20 auth-dark:bg-white/5 auth-dark:checked:border-[var(--saas-primary,#ef4444)] auth-dark:checked:bg-[var(--saas-primary,#ef4444)]"
              />
              <Check
                className="pointer-events-none absolute h-3.5 w-3.5 text-white opacity-0 transition-opacity peer-checked:opacity-100"
                aria-hidden
              />
            </span>
            <span className="text-sm font-medium text-slate-700 auth-dark:text-slate-300">
              Remember me on this device
            </span>
          </label>

          <Message text={error} />

          <button type="submit" disabled={loading} className={adminButtonClass}>
            <span className="inline-flex items-center justify-center gap-2">
              {loading ? 'Signing in...' : 'Access Admin Panel'}
              {!loading && (
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              )}
            </span>
          </button>

          <p className="text-center text-xs text-slate-500 auth-dark:text-slate-400">
            Need a password reset?{' '}
            <Link
              href="/login"
              className="font-medium text-[var(--saas-primary,#ef4444)] underline-offset-4 transition-colors hover:brightness-110 hover:underline auth-dark:text-[var(--saas-primary,#ef4444)] auth-dark:hover:brightness-110"
            >
              Use the reset link on the sign-in page
            </Link>
          </p>
        </form>
      )}
    </SuperAdminShell>
  )
}
