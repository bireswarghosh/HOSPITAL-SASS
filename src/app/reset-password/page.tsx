'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, CheckCircle2, Lock } from 'lucide-react'
import AuthShell, {
  authButtonClass,
  authFieldClass,
  authLabelClass,
} from '@/components/auth/auth-shell'
import PasswordInput from '@/components/auth/password-input'

type ApiResponse = { success?: boolean; message?: string }

function ResetForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token') ?? ''

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
      const data: ApiResponse = await res.json()
      if (!res.ok) {
        setError(data.message ?? 'Could not update the password')
        setLoading(false)
        return
      }
      setDone(true)
      setLoading(false)
    } catch {
      setError('Network error. Please try again.')
      setLoading(false)
    }
  }

  return (
    <AuthShell>
      {done ? (
        <div className="flex w-full flex-col items-center gap-4 text-center">
          <CheckCircle2 size={40} className="text-emerald-500 auth-dark:text-emerald-400" aria-hidden />
          <div>
            <h2 className="text-2xl font-bold text-slate-900 auth-dark:text-white">Password updated</h2>
            <p className="mt-1 text-sm text-slate-500 auth-dark:text-slate-400">
              Your new password is active. You can sign in now.
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push('/login')}
            className={authButtonClass}
          >
            Go to sign in
          </button>
        </div>
      ) : !token ? (
        <div className="flex w-full flex-col items-center gap-4 text-center">
          <h2 className="text-2xl font-bold text-slate-900 auth-dark:text-white">Link not valid</h2>
          <p className="text-sm leading-relaxed text-slate-500 auth-dark:text-slate-400">
            This reset link is missing its token. Request a new one from the
            Forgot Password screen.
          </p>
          <button
            type="button"
            onClick={() => router.push('/login')}
            className={authButtonClass}
          >
            Back to sign in
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="mb-2">
            <h2 className="mb-2 text-2xl font-bold text-slate-900 auth-dark:text-white">
              Choose a new password
            </h2>
            <p className="text-slate-500 auth-dark:text-slate-400">
              This link works once and expires 30 minutes after it was emailed.
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="new-password" className={authLabelClass}>
              New password
            </label>
            <PasswordInput
              id="new-password"
              value={password}
              onChange={setPassword}
              placeholder="Enter new password"
              autoComplete="new-password"
              fieldClassName={authFieldClass}
              icon={<Lock className="h-5 w-5" />}
              toggleClassName="text-slate-400 transition-colors hover:text-slate-600 auth-dark:hover:text-slate-200"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="confirm-password" className={authLabelClass}>
              Confirm password
            </label>
            <PasswordInput
              id="confirm-password"
              value={confirm}
              onChange={setConfirm}
              placeholder="Confirm new password"
              autoComplete="new-password"
              fieldClassName={authFieldClass}
              icon={<Lock className="h-5 w-5" />}
              toggleClassName="text-slate-400 transition-colors hover:text-slate-600 auth-dark:hover:text-slate-200"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 auth-dark:border-red-500/25 auth-dark:bg-red-500/10 auth-dark:text-red-300"
            >
              {error}
            </p>
          )}

          <button type="submit" disabled={loading} className={authButtonClass}>
            {loading ? 'Saving...' : 'Update password'}
          </button>

          <button
            type="button"
            onClick={() => router.push('/login')}
            className="flex w-full items-center justify-center gap-1.5 text-xs text-slate-500 transition-colors hover:text-emerald-600 auth-dark:text-slate-400 auth-dark:hover:text-emerald-400"
          >
            <ArrowLeft size={14} aria-hidden />
            Back to sign in
          </button>
        </form>
      )}
    </AuthShell>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-sky-50 via-cyan-50 to-teal-50 text-slate-500 auth-dark:text-slate-400">
          Loading...
        </div>
      }
    >
      <ResetForm />
    </Suspense>
  )
}
