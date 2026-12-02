'use client'

import { Suspense, useCallback, useState, useSyncExternalStore } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react'
import AuthShell, {
  authButtonClass,
  authFieldClass,
  authLabelClass,
  type AuthView,
} from '@/components/auth/auth-shell'
import PasswordInput from '@/components/auth/password-input'

type ApiResponse = {
  success?: boolean
  message?: string
  mfaRequired?: boolean
  tempToken?: string
  userId?: number
}

const USERNAME_KEY = 'login:remembered-username'

/**
 * "Remember me" is backed by `localStorage`, read through `useSyncExternalStore`
 * rather than a mount effect.
 *
 * `getServerSnapshot` returns `''`, so the server-rendered and first hydration
 * pass both see an empty field and the markup matches. React then re-renders
 * with the real client snapshot, which is what makes the saved username appear
 * in the box. A `useEffect` + `setState` would do the same job but trips
 * `react-hooks/set-state-in-effect` and costs an extra render pass.
 */
function subscribeToStorage(onChange: () => void) {
  window.addEventListener('storage', onChange)
  return () => window.removeEventListener('storage', onChange)
}

function readRememberedUsername(): string {
  try {
    return window.localStorage.getItem(USERNAME_KEY) ?? ''
  } catch {
    // Storage disabled (private mode, blocked cookies) - behave as if nothing saved.
    return ''
  }
}

function serverUsernameSnapshot(): string {
  return ''
}

function Message({ kind, text }: { kind: 'error' | 'success'; text: string }) {
  if (!text) return null
  return (
    <p
      role={kind === 'error' ? 'alert' : 'status'}
      className={
        kind === 'error'
          ? 'flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 auth-dark:border-red-500/25 auth-dark:bg-red-500/10 auth-dark:text-red-300'
          : 'flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 auth-dark:border-emerald-500/25 auth-dark:bg-emerald-500/10 auth-dark:text-emerald-300'
      }
    >
      {kind === 'error' ? (
        <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
      ) : (
        <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden />
      )}
      <span>{text}</span>
    </p>
  )
}

function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-7">
      <h2 className="mb-1.5 text-[1.7rem] leading-tight font-bold tracking-tight text-slate-900 auth-dark:text-white">
        {title}
      </h2>
      <p className="text-sm text-slate-500 auth-dark:text-slate-400">{subtitle}</p>
    </div>
  )
}

function AuthForms() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const from = searchParams.get('from') ?? '/'

  const rememberedUsername = useSyncExternalStore(
    subscribeToStorage,
    readRememberedUsername,
    serverUsernameSnapshot
  )

  // `null` means "the user has not touched this yet", so the field keeps tracking
  // the stored value. Once they type or toggle, their choice wins from then on.
  const [typedUsername, setTypedUsername] = useState<string | null>(null)
  const [rememberOverride, setRememberOverride] = useState<boolean | null>(null)

  const username = typedUsername ?? rememberedUsername
  const rememberMe = rememberOverride ?? rememberedUsername !== ''

  const [view, setView] = useState<AuthView>('signin')
  const [password, setPassword] = useState('')
  const [mfaCode, setMfaCode] = useState('')
  const [tempToken, setTempToken] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)

  // Register view
  const [fullName, setFullName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regUsername, setRegUsername] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [agreed, setAgreed] = useState(false)

  // Forgot view
  const [forgotEmail, setForgotEmail] = useState('')

  const switchView = useCallback((next: AuthView) => {
    setView(next)
    setError('')
    setNotice('')
    setTempToken(null)
  }, [])

  function persistUsername(next: string, remember: boolean) {
    try {
      if (remember) window.localStorage.setItem(USERNAME_KEY, next)
      else window.localStorage.removeItem(USERNAME_KEY)
    } catch {
      // A failed write must never block signing in.
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    persistUsername(username, rememberMe)
    try {
      const res = await fetch('/api/auth/login', {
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
      router.push(from)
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
      const res = await fetch('/api/auth/2fa', {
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
      router.push(from)
      router.refresh()
    } catch {
      setError('Network error. Please try again.')
      setLoading(false)
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    if (!agreed) {
      setError('Please accept the acceptable use policy to continue.')
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email: regEmail,
          username: regUsername,
          password: regPassword,
        }),
      })
      const data: ApiResponse = await res.json()
      if (!res.ok) {
        setError(data.message ?? 'Could not create the account')
        setLoading(false)
        return
      }
      setNotice(
        data.message ??
          'Account request received. An administrator must approve it before you can sign in.'
      )
      setFullName('')
      setRegEmail('')
      setRegUsername('')
      setRegPassword('')
      setAgreed(false)
      setLoading(false)
    } catch {
      setError('Network error. Please try again.')
      setLoading(false)
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    setLoading(true)
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail }),
      })
      const data: ApiResponse = await res.json()
      if (!res.ok) {
        setError(data.message ?? 'Could not start the reset')
        setLoading(false)
        return
      }
      setNotice(
        data.message ?? 'If that email is registered, a reset link is on its way.'
      )
      setLoading(false)
    } catch {
      setError('Network error. Please try again.')
      setLoading(false)
    }
  }

  return (
    <AuthShell
      footer={
        tempToken ? null : view === 'signin' ? (
          <>
            <p className="text-xs text-slate-500 auth-dark:text-slate-400">
              Need help? Contact your hospital administrator
            </p>
            <p className="mt-3">
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => switchView('register')}
                className="font-medium text-emerald-600 transition-colors hover:text-emerald-700 auth-dark:text-emerald-400 auth-dark:hover:text-emerald-300"
              >
                Create one
              </button>
            </p>
            <p className="mt-2 text-xs text-slate-500 auth-dark:text-slate-400">
              Are you a patient?{' '}
              <a
                href="/patient-login"
                className="font-medium text-emerald-600 transition-colors hover:text-emerald-700 auth-dark:text-emerald-400 auth-dark:hover:text-emerald-300"
              >
                Patient sign-in
              </a>
            </p>
          </>
        ) : view === 'register' ? (
          <p>
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => switchView('signin')}
              className="font-medium text-emerald-600 transition-colors hover:text-emerald-700 auth-dark:text-emerald-400 auth-dark:hover:text-emerald-300"
            >
              Sign In
            </button>
          </p>
        ) : null
      }
    >
      {tempToken ? (
        <form onSubmit={handleMfa} className="space-y-6">
          <Heading
            title="Two-factor verification"
            subtitle="Enter the code from your authenticator app"
          />
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 auth-dark:border-emerald-500/25 auth-dark:bg-emerald-500/10 auth-dark:text-emerald-300">
            <ShieldCheck size={16} className="shrink-0" aria-hidden />
            Enter the 6-digit code from your authenticator app.
          </div>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            autoFocus
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            placeholder="6-digit code"
            className={`${authFieldClass} px-4 text-center text-lg tracking-widest`}
            required
          />
          <Message kind="error" text={error} />
          <button type="submit" disabled={loading} className={authButtonClass}>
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
            className="flex w-full items-center justify-center gap-1.5 text-xs text-slate-500 transition-colors hover:text-emerald-600 auth-dark:text-slate-400 auth-dark:hover:text-emerald-400"
          >
            <ArrowLeft size={14} aria-hidden />
            Use a different account
          </button>
        </form>
      ) : view === 'signin' ? (
        <form onSubmit={handleLogin} className="space-y-6">
          <Heading
            title="Welcome back"
            subtitle="Sign in to access your hospital dashboard"
          />

          <div className="space-y-2">
            <label htmlFor="username" className={authLabelClass}>
              Username
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute start-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 auth-dark:text-slate-500" />
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setTypedUsername(e.target.value)}
                placeholder="Enter your username"
                autoComplete="username"
                required
                className={authFieldClass}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="password" className={authLabelClass}>
                Password
              </label>
              <button
                type="button"
                onClick={() => switchView('forgot')}
                className="text-sm font-medium text-emerald-600 transition-colors hover:text-emerald-700 auth-dark:text-emerald-400 auth-dark:hover:text-emerald-300"
              >
                Forgot password?
              </button>
            </div>
            <PasswordInput
              id="password"
              value={password}
              onChange={setPassword}
              placeholder="••••••••"
              autoComplete="current-password"
              fieldClassName={authFieldClass}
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
                onChange={(e) => setRememberOverride(e.target.checked)}
                className="auth-checkbox peer h-5 w-5 cursor-pointer appearance-none rounded-md border border-slate-300 transition-colors checked:border-emerald-500 checked:bg-emerald-500 auth-dark:border-white/20 auth-dark:bg-white/5 auth-dark:checked:border-emerald-400 auth-dark:checked:bg-emerald-500"
              />
              <Check
                className="pointer-events-none absolute h-3.5 w-3.5 text-white opacity-0 transition-opacity peer-checked:opacity-100"
                aria-hidden
              />
            </span>
            <span className="text-sm font-medium text-slate-700 auth-dark:text-slate-300">
              Remember me
            </span>
          </label>

          <Message kind="error" text={error} />
          <button type="submit" disabled={loading} className={authButtonClass}>
            <span className="inline-flex items-center justify-center gap-2">
              {loading ? 'Signing in...' : 'Sign in'}
              {!loading && (
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              )}
            </span>
          </button>
        </form>
      ) : view === 'register' ? (
        <form onSubmit={handleRegister} className="space-y-5">
          <Heading
            title="Create new account"
            subtitle="Request access to the system"
          />

          <div className="space-y-2">
            <label htmlFor="fullName" className={authLabelClass}>
              Full name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute start-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 auth-dark:text-slate-500" />
              <input
                id="fullName"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter full name"
                autoComplete="name"
                required
                className={authFieldClass}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="regEmail" className={authLabelClass}>
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute start-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 auth-dark:text-slate-500" />
              <input
                id="regEmail"
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="name@example.com"
                autoComplete="email"
                required
                className={authFieldClass}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="regUsername" className={authLabelClass}>
              Username
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute start-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 auth-dark:text-slate-500" />
              <input
                id="regUsername"
                type="text"
                value={regUsername}
                onChange={(e) => setRegUsername(e.target.value)}
                placeholder="Create a username"
                autoComplete="username"
                maxLength={20}
                required
                className={authFieldClass}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="regPassword" className={authLabelClass}>
              Password
            </label>
            <PasswordInput
              id="regPassword"
              value={regPassword}
              onChange={setRegPassword}
              placeholder="Enter password"
              autoComplete="new-password"
              fieldClassName={authFieldClass}
              icon={<Lock className="h-5 w-5" />}
              toggleClassName="text-slate-400 transition-colors hover:text-slate-600 auth-dark:hover:text-slate-200"
            />
          </div>

          <label
            htmlFor="terms"
            className="flex w-fit cursor-pointer items-center gap-2.5 select-none"
          >
            <span className="relative flex h-5 w-5 items-center justify-center">
              <input
                type="checkbox"
                id="terms"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="auth-checkbox peer h-5 w-5 cursor-pointer appearance-none rounded-md border border-slate-300 transition-colors checked:border-emerald-500 checked:bg-emerald-500 auth-dark:border-white/20 auth-dark:bg-white/5 auth-dark:checked:border-emerald-400 auth-dark:checked:bg-emerald-500"
              />
              <Check
                className="pointer-events-none absolute h-3.5 w-3.5 text-white opacity-0 transition-opacity peer-checked:opacity-100"
                aria-hidden
              />
            </span>
            <span className="text-sm font-medium text-slate-700 auth-dark:text-slate-300">
              I agree to the acceptable use policy
            </span>
          </label>

          <Message kind="error" text={error} />
          <Message kind="success" text={notice} />
          <button type="submit" disabled={loading} className={authButtonClass}>
            <span className="inline-flex items-center justify-center gap-2">
              {loading ? 'Submitting...' : 'Sign Up'}
              {!loading && (
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              )}
            </span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleForgot} className="space-y-6">
          <Heading
            title="Reset password"
            subtitle="We will email you a secure link"
          />

          <p className="text-sm leading-relaxed text-slate-500 auth-dark:text-slate-400">
            Enter the email address on your account. The link expires in 30
            minutes and can only be used once.
          </p>

          <div className="space-y-2">
            <label htmlFor="forgotEmail" className={authLabelClass}>
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute start-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 auth-dark:text-slate-500" />
              <input
                id="forgotEmail"
                type="email"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="name@example.com"
                autoComplete="email"
                required
                className={authFieldClass}
              />
            </div>
          </div>

          <Message kind="error" text={error} />
          <Message kind="success" text={notice} />
          <button type="submit" disabled={loading} className={authButtonClass}>
            <span className="inline-flex items-center justify-center gap-2">
              {loading ? 'Sending...' : 'Send reset link'}
              {!loading && (
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchView('signin')}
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

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-sky-50 via-cyan-50 to-teal-50 text-slate-500">
          Loading...
        </div>
      }
    >
      <AuthForms />
    </Suspense>
  )
}
