'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, History, KeyRound, LayoutGrid, Power, ShieldAlert, ShieldOff, User } from 'lucide-react'
import { inputClass, labelClass, buttonClass, ghostButtonClass, dangerButtonClass, Card } from '@/components/saas-admin/ui'
import { OPERATOR_ACCESS_SECTIONS, parseOperatorPermissions } from '@/lib/operator-access'

export type OperatorView = {
  id: number
  username: string
  email: string | null
  fullName: string | null
  role: string
  status: string
  allowedIp: string | null
  twoFactorEnabled: string
  permissions: string | null
  lastLoginAt: string | null
  lastLoginIp: string | null
  createdAt: string
}

export type OperatorLogView = { id: number; action: string | null; page: string | null; details: string | null; ipAddress: string | null; createdAt: string }

const FALLBACK_ROLES = [
  { value: 'superadmin', label: 'Super admin' },
  { value: 'support', label: 'Support' },
  { value: 'readonly', label: 'Read only' },
]

export default function OperatorDetail({ operator, recentLogs }: { operator: OperatorView; recentLogs: OperatorLogView[] }) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Card title="Account" icon={<User size={14} aria-hidden />}>
          <EditOperator operator={operator} />
        </Card>

        <Card title="Sidebar access" icon={<LayoutGrid size={14} aria-hidden />} badge={operator.role === 'superadmin' ? 'Full access' : 'Custom'}>
          <OperatorAccess operator={operator} />
        </Card>

        <Card title="Recent activity" icon={<History size={14} aria-hidden />} badge={`${recentLogs.length}`}>
          {recentLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No recorded activity for this operator.</p>
          ) : (
            <ul className="space-y-2">
              {recentLogs.map((l) => (
                <li key={l.id} className="flex items-start justify-between gap-3 text-xs">
                  <div>
                    <p className="font-medium text-slate-700">{l.action}</p>
                    <p className="text-[11px] text-slate-500">
                      {l.details ?? l.page ?? '—'}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-500">
                    {new Date(l.createdAt).toLocaleString('en-IN')}
                    {l.ipAddress ? ` · ${l.ipAddress}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="space-y-5">
        <Card title="Sensitive actions" icon={<ShieldAlert size={14} aria-hidden />}>
          <div className="space-y-3">
            <ResetPassword operator={operator} />
            <ResetTwoFactor operator={operator} />
            <ToggleStatus operator={operator} />
          </div>
        </Card>

        <Card title="Sign-in" icon={<KeyRound size={14} aria-hidden />}>
          <dl className="space-y-2 text-xs">
            {[
              ['Two-factor', operator.twoFactorEnabled === 'Y' ? 'enabled' : 'off'],
              ['Last login', operator.lastLoginAt ? new Date(operator.lastLoginAt).toLocaleString('en-IN') : 'never'],
              ['Last IP', operator.lastLoginIp ?? '—'],
              ['Allowed IP', operator.allowedIp ?? 'any'],
              ['Created', new Date(operator.createdAt).toLocaleDateString('en-IN')],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">{k}</dt>
                <dd className="text-right text-slate-700">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </div>
  )
}

function OperatorAccess({ operator }: { operator: OperatorView }) {
  const router = useRouter()
  const initial = parseOperatorPermissions(operator.permissions)
  const [selected, setSelected] = useState<string[]>(initial ?? OPERATOR_ACCESS_SECTIONS.map((section) => section.key))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const fullAccess = operator.role === 'superadmin'

  function toggle(key: string) {
    setSaved(false)
    setSelected((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key])
  }

  async function save() {
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      const res = await fetch(`/api/saas-admin/operators/${operator.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions: selected }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message ?? 'Request failed')
      setSaved(true)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      {fullAccess ? (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          A super admin always sees every section. These checkboxes apply to support and read-only operators.
        </div>
      ) : (
        <p className="text-[11px] leading-relaxed text-slate-500">
          Choose which sidebar sections this operator can open. Overview is always available as the safe landing page.
        </p>
      )}

      <div className="grid gap-1.5 sm:grid-cols-2">
        {OPERATOR_ACCESS_SECTIONS.map((section) => {
          const checked = selected.includes(section.key)
          return (
            <button
              key={section.key}
              type="button"
              onClick={() => toggle(section.key)}
              className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                checked
                  ? 'border-red-200 bg-gradient-to-r from-red-50 to-white text-red-700'
                  : 'border-slate-200 bg-white text-slate-500 hover:border-red-200'
              } ${fullAccess ? 'opacity-60' : ''}`}
            >
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${checked ? 'bg-red-500 text-white' : 'bg-slate-100 text-slate-400'}`}>
                {checked ? <Check className="h-3 w-3" /> : null}
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-black">{section.label}</span>
                <span className="block truncate text-[9px] font-semibold text-slate-400">{section.description}</span>
              </span>
            </button>
          )
        })}
      </div>

      {error ? <p className="text-xs font-semibold text-red-600">{error}</p> : null}
      {saved ? <p className="text-xs font-semibold text-emerald-600">Access saved.</p> : null}
      <div className="flex justify-end border-t border-slate-100 pt-3">
        <button type="button" onClick={() => void save()} disabled={busy || fullAccess} className={buttonClass}>
          {busy ? 'Saving…' : 'Save access'}
        </button>
      </div>
    </div>
  )
}

function EditOperator({ operator }: { operator: OperatorView }) {
  const router = useRouter()
  const [values, setValues] = useState<Record<string, string>>({
    fullName: operator.fullName ?? '',
    email: operator.email ?? '',
    role: operator.role,
    allowedIp: operator.allowedIp ?? '',
  })
  const [roleOptions, setRoleOptions] = useState(FALLBACK_ROLES)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Platform roles are DB-driven; the operator's current role is always kept
  // as an option so a renamed/deactivated role never blanks the picker.
  useEffect(() => {
    let cancelled = false
    fetch('/api/saas-admin/roles')
      .then((r) => r.json())
      .then((data) => {
        if (cancelled || !data.success || !Array.isArray(data.data)) return
        const names = data.data.map((r: { name: string }) => r.name).filter(Boolean)
        if (operator.role && !names.includes(operator.role)) names.unshift(operator.role)
        if (names.length > 0) {
          setRoleOptions(names.map((n: string) => ({ value: n, label: n })))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [operator.role])

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/saas-admin/operators/${operator.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: values.fullName || null,
          email: values.email || null,
          role: values.role,
          allowedIp: values.allowedIp || null,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message ?? 'Request failed')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="grid grid-cols-2 gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <div>
        <label className={labelClass} htmlFor="o-username">
          Username
        </label>
        <input id="o-username" disabled value={operator.username} className={`${inputClass} mt-1.5 opacity-50`} />
      </div>
      <div>
        <label className={labelClass} htmlFor="o-role">
          Role
        </label>
        <select id="o-role" value={values.role} onChange={(e) => setValues((v) => ({ ...v, role: e.target.value }))} className={`${inputClass} mt-1.5`}>
          {roleOptions.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className={labelClass} htmlFor="o-name">
          Full name
        </label>
        <input id="o-name" value={values.fullName} onChange={(e) => setValues((v) => ({ ...v, fullName: e.target.value }))} className={`${inputClass} mt-1.5`} />
      </div>
      <div>
        <label className={labelClass} htmlFor="o-email">
          Email
        </label>
        <input id="o-email" type="email" value={values.email} onChange={(e) => setValues((v) => ({ ...v, email: e.target.value }))} className={`${inputClass} mt-1.5`} />
      </div>
      <div className="col-span-2">
        <label className={labelClass} htmlFor="o-ip">
          Allowed IP
        </label>
        <input id="o-ip" placeholder="* for any" value={values.allowedIp} onChange={(e) => setValues((v) => ({ ...v, allowedIp: e.target.value }))} className={`${inputClass} mt-1.5`} />
      </div>
      {error ? <p className="col-span-2 text-xs text-red-600">{error}</p> : null}
      <div className="col-span-2 flex justify-end border-t border-slate-200 pt-4">
        <button type="submit" className={buttonClass} disabled={busy}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  )
}

async function post(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) throw new Error(data.message ?? 'Request failed')
}

function useRefresh() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      await fn()
      setInfo('Done.')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, info, run }
}

function ToggleStatus({ operator }: { operator: OperatorView }) {
  const { busy, error, run } = useRefresh()
  const disabled = operator.status === 'disabled'
  return (
    <div>
      {error ? <p className="text-[11px] text-red-600">{error}</p> : null}
      <button
        type="button"
        className={disabled ? buttonClass : dangerButtonClass}
        disabled={busy}
        onClick={() => run(() => post(`/api/saas-admin/operators/${operator.id}/status`, { status: disabled ? 'active' : 'disabled' }))}
      >
        <Power size={13} aria-hidden />
        {disabled ? 'Enable operator' : 'Disable operator'}
      </button>
      <p className="mt-1.5 text-[11px] text-slate-500">You cannot disable your own session.</p>
    </div>
  )
}

function ResetPassword({ operator }: { operator: OperatorView }) {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const { busy, error, run } = useRefresh()

  return (
    <div>
      <button type="button" className={ghostButtonClass} onClick={() => setOpen(true)}>
        <KeyRound size={13} aria-hidden />
        Reset password
      </button>
      {open ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (password.length < 8) {
              void run(() => Promise.reject(new Error('Password must be at least 8 characters')))
              return
            }
            void run(async () => {
              await post(`/api/saas-admin/operators/${operator.id}/password`, { password })
            })
            setPassword('')
            setOpen(false)
          }}
        >
          <input type="password" placeholder="New password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
          {error ? <p className="text-[11px] text-red-600">{error}</p> : null}
          <div className="flex gap-2">
            <button type="button" className={ghostButtonClass} onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className={buttonClass} disabled={busy}>
              {busy ? 'Resetting…' : 'Set new password'}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  )
}

function ResetTwoFactor({ operator }: { operator: OperatorView }) {
  const router = useRouter()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    setBusy(true)
    setError(null)
    try {
      await post(`/api/saas-admin/operators/${operator.id}/reset-2fa`)
      setConfirm(false)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }

  const disabled = operator.twoFactorEnabled !== 'Y'

  return (
    <div>
      {error ? <p className="text-[11px] text-red-600">{error}</p> : null}
      {confirm ? (
        <button type="button" className={dangerButtonClass} disabled={busy} onClick={() => void run()}>
          {busy ? 'Resetting…' : 'Confirm reset — operator signs in with password only'}
        </button>
      ) : (
        <button
          type="button"
          className={ghostButtonClass}
          disabled={disabled || busy}
          title={disabled ? '2FA is not enabled for this operator' : 'Clear the authenticator binding'}
          onClick={() => setConfirm(true)}
        >
          <ShieldOff size={13} aria-hidden />
          Reset 2FA
        </button>
      )}
    </div>
  )
}